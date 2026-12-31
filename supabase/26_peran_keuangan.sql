-- =====================================================================
-- 26 — Peran KEUANGAN
-- =====================================================================
-- Akun KEUANGAN hanya bisa: Dashboard, BASTK, Buku Servis (cetak stiker), Modul Keuangan (Kwitansi Kredit, Cash,
-- Indent, Nota & Laporan), semuanya sama dengan akun POS, dan Print Station (kirim berkas, lihat dan cetak antrean INDUK).
-- Tetap ditolak database: Cuti, Karyawan, Penjualan, Payroll, Pengaturan, serta membatalkan,
-- mengedit, atau menghapus antrean. Hak akses peran lain tidak berubah.
-- Syarat: SQL 05 s/d 25 sudah dipasang. Aman dijalankan ulang. Tidak mengubah atau menghapus data.
-- =====================================================================

-- 1) Daftar peran
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('ADMIN', 'POS BUOL', 'KEUANGAN', 'KARYAWAN', 'MARKETING', 'CS'));

-- 2) Pengaturan Akun menerima peran baru (isi lain sama dengan file 08)
create or replace function public.admin_atur_akun(p_user uuid, p_nama text, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  perform private.wajib_admin();
  if p_role is null or p_role not in ('ADMIN', 'POS BUOL', 'KEUANGAN', 'KARYAWAN', 'MARKETING', 'CS') then
    raise exception 'Role tidak dikenal' using errcode = '22023';
  end if;
  if coalesce(btrim(p_nama), '') = '' then
    raise exception 'Nama wajib diisi' using errcode = '22023';
  end if;
  if p_user = auth.uid() and p_role <> 'ADMIN' then
    raise exception 'Role akun sendiri tidak bisa diturunkan (agar selalu ada ADMIN)' using errcode = '22023';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = p_user;
  if v_email is null then
    raise exception 'Akun tidak ditemukan' using errcode = 'P0002';
  end if;

  insert into public.profiles (id, email, nama, role)
  values (p_user, v_email, btrim(p_nama), p_role)
  on conflict (id) do update set nama = excluded.nama, role = excluded.role;
end $$;

create or replace function public.admin_buat_akun(p_email text, p_password text, p_nama text, p_role text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform private.wajib_admin();
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Format email tidak valid' using errcode = '22023';
  end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'Email sudah terdaftar' using errcode = '23505';
  end if;
  perform private.cek_password(p_password);
  if p_role is null or p_role not in ('ADMIN', 'POS BUOL', 'KEUANGAN', 'KARYAWAN', 'MARKETING', 'CS') then
    raise exception 'Role tidak dikenal' using errcode = '22023';
  end if;
  if coalesce(btrim(p_nama), '') = '' then
    raise exception 'Nama wajib diisi' using errcode = '22023';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token,
    is_sso_user, is_anonymous
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nama', btrim(p_nama)),
    now(), now(),
    '', '', '', '', '', '', '', '',
    false, false
  );

  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
  values (v_id::text, v_id,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
          'email', now(), now());

  insert into public.profiles (id, email, nama, role)
  values (v_id, v_email, btrim(p_nama), p_role);

  return v_id;
end $$;

-- 3) BASTK, Buku Servis (membaca data BASTK), dan Modul Keuangan
drop policy if exists "staf: akses penuh" on public.bastk_history;
create policy "staf: akses penuh" on public.bastk_history for all to authenticated
  using ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'))
  with check ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'));

drop policy if exists "staf: akses penuh" on public.kwitansi_history;
create policy "staf: akses penuh" on public.kwitansi_history for all to authenticated
  using ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'))
  with check ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'));

drop policy if exists "staf: akses penuh" on public.kwitansi_cash_history;
create policy "staf: akses penuh" on public.kwitansi_cash_history for all to authenticated
  using ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'))
  with check ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'));

drop policy if exists "staf: akses penuh" on public.kwitansi_indent_history;
create policy "staf: akses penuh" on public.kwitansi_indent_history for all to authenticated
  using ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'))
  with check ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'));

drop policy if exists "staf: akses penuh" on public.nota_history;
create policy "staf: akses penuh" on public.nota_history for all to authenticated
  using ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'))
  with check ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'));

-- Kop, logo, dan tanda tangan pada kwitansi (hanya membaca)
drop policy if exists "pengaturan: baca" on public.dealer_settings;
create policy "pengaturan: baca" on public.dealer_settings for select to authenticated
  using ((select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'));

drop policy if exists "logos: baca" on storage.objects;
create policy "logos: baca" on storage.objects for select to authenticated
  using (bucket_id = 'logos' and (select private.app_role()) in ('ADMIN', 'POS BUOL', 'KEUANGAN'));

-- 4) Print Station: sama dengan akun POS, tetapi untuk antrean INDUK (private.app_pos() sudah memberi INDUK)
create or replace function private.batasi_antrean_staf()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := coalesce((select private.app_role()), '');
begin
  if v_role not in ('MARKETING', 'CS', 'POS BUOL', 'KEUANGAN') then
    return new; -- ADMIN, peran lain, & proses server (tanpa login): aturan biasa
  end if;

  if tg_op = 'INSERT' then
    -- Kiriman baru selalu mulai bersih; jam masuk & pos dari server (tidak bisa dipalsukan)
    new.pos := private.app_pos();
    new.status := 'ANTRI';
    new.waktu_masuk := now();
    new.waktu_selesai := null;
    new.dicetak_oleh := null;
    return new;
  end if;

  -- Pembatalan otomatis oleh aplikasi untuk kiriman SENDIRI yang gagal terunggah
  if old.status = 'ANTRI' and new.status = 'BATAL' and old.user_id = (select auth.uid())
     and old.waktu_masuk > now() - interval '15 minutes' then
    new := old;
    new.status := 'BATAL';
    return new;
  end if;

  -- POS dan KEUANGAN mencetak antrean pos-nya: hanya menandai SELESAI, isi lain tidak berubah
  if v_role in ('POS BUOL', 'KEUANGAN') and old.pos = private.app_pos()
     and old.status in ('ANTRI', 'PROSES') and new.status = 'SELESAI' then
    new := old;
    new.status := 'SELESAI';
    new.waktu_selesai := now();
    new.dicetak_oleh := (select auth.uid());
    return new;
  end if;

  if v_role in ('POS BUOL', 'KEUANGAN') then
    raise exception 'Akun ini tidak boleh mengubah atau membatalkan antrean. Hubungi ADMIN Induk.' using errcode = '42501';
  end if;
  raise exception 'Akun Marketing/CS tidak boleh mengubah atau membatalkan antrean. Hubungi ADMIN.' using errcode = '42501';
end;
$$;
revoke all on function private.batasi_antrean_staf() from public, anon, authenticated;

drop policy if exists "kategori: baca staf" on public.kategori_cetak;
create policy "kategori: baca staf" on public.kategori_cetak for select to authenticated
  using ((select private.app_role()) in ('ADMIN', 'MARKETING', 'CS', 'POS BUOL', 'KEUANGAN'));

drop policy if exists "antrean: buat sendiri" on public.antrean_cetak;
create policy "antrean: buat sendiri" on public.antrean_cetak for insert to authenticated
  with check (
    (select private.app_role()) in ('ADMIN', 'MARKETING', 'CS', 'POS BUOL', 'KEUANGAN')
    and user_id = (select auth.uid())
  );

drop policy if exists "antrean: baca" on public.antrean_cetak;
create policy "antrean: baca" on public.antrean_cetak for select to authenticated
  using (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()))
    or ((select private.app_role()) in ('POS BUOL', 'KEUANGAN') and pos = (select private.app_pos()))
  );

drop policy if exists "antrean: ubah" on public.antrean_cetak;
create policy "antrean: ubah" on public.antrean_cetak for update to authenticated
  using (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()) and status = 'ANTRI')
    or ((select private.app_role()) in ('POS BUOL', 'KEUANGAN') and pos = (select private.app_pos()) and status in ('ANTRI', 'PROSES'))
  )
  with check (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()))
    or ((select private.app_role()) in ('POS BUOL', 'KEUANGAN') and pos = (select private.app_pos()))
  );

drop policy if exists "berkas: baca" on public.antrean_files;
create policy "berkas: baca" on public.antrean_files for select to authenticated
  using (exists (
    select 1 from public.antrean_cetak a
    where a.id = antrean_id
      and ((select private.app_role()) = 'ADMIN'
           or ((select private.app_role()) in ('MARKETING', 'CS') and a.user_id = (select auth.uid()))
           or ((select private.app_role()) in ('POS BUOL', 'KEUANGAN') and a.pos = (select private.app_pos())))
  ));

drop policy if exists "berkas: tambah" on public.antrean_files;
create policy "berkas: tambah" on public.antrean_files for insert to authenticated
  with check (exists (
    select 1 from public.antrean_cetak a
    where a.id = antrean_id
      and ((select private.app_role()) = 'ADMIN'
           or ((select private.app_role()) in ('MARKETING', 'CS', 'POS BUOL', 'KEUANGAN') and a.user_id = (select auth.uid()) and a.status = 'ANTRI'))
  ));

notify pgrst, 'reload schema';
