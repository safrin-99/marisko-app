-- =====================================================================
-- 34 — Jejak perubahan dokumen, hapus khusus ADMIN, akun karyawan keluar
-- =====================================================================
--   * jejak_dokumen : siapa membuat, mengubah, atau menghapus BASTK, nota, dan ketiga kuitansi, beserta isi lamanya.
--                     Diisi database, bukan aplikasi. Hanya ADMIN yang bisa membaca; lewat aplikasi tidak ada yang bisa mengubah atau menghapusnya.
--   * Hapus dokumen : hanya ADMIN. POS dan KEUANGAN tetap bisa melihat, membuat, dan mengubah.
--   * Akun karyawan : tertutup sehari setelah Tanggal Keluar di Data Karyawan (waktu Buol). Mengosongkan tanggalnya membuka lagi.
--                     Hanya untuk akun yang terhubung ke Data Karyawan. ADMIN dikecualikan supaya tidak ada yang bisa terkunci di luar.
-- Yang terjadi sebelum SQL ini dipasang tidak tercatat. Tidak mengubah atau menghapus data. Aman dijalankan ulang.
-- =====================================================================
begin;

-- 1) Jejak dokumen
create table if not exists public.jejak_dokumen (
  id         bigint generated always as identity primary key,
  waktu      timestamptz not null default now(),
  tabel      text not null,
  nomor      text,
  aksi       text not null check (aksi in ('BUAT', 'UBAH', 'HAPUS')),
  oleh       uuid, -- sengaja tanpa foreign key: jejak tetap ada walau akunnya dihapus
  nama_oleh  text not null,
  lama       jsonb, -- UBAH: hanya kolom yang berubah. HAPUS: seluruh isi dokumen
  baru       jsonb
);
create index if not exists jejak_dokumen_waktu on public.jejak_dokumen (waktu desc);
create index if not exists jejak_dokumen_nomor on public.jejak_dokumen (tabel, nomor);

alter table public.jejak_dokumen enable row level security;
revoke all on public.jejak_dokumen from anon, authenticated;
grant select on public.jejak_dokumen to authenticated;
drop policy if exists "jejak_dokumen: baca admin" on public.jejak_dokumen;
create policy "jejak_dokumen: baca admin" on public.jejak_dokumen for select to authenticated
  using ((select private.app_role()) = 'ADMIN');

create or replace function private.catat_jejak()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_lama jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_baru jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_isi jsonb := coalesce(v_lama, v_baru);
  v_nomor text := coalesce(v_isi ->> 'noInvoice', v_isi ->> 'no_invoice', v_isi ->> 'noSurat');
begin
  if tg_op = 'INSERT' then
    v_baru := null; -- isinya masih ada di dokumennya sendiri
  elsif tg_op = 'UPDATE' then
    select jsonb_object_agg(l.key, l.value), jsonb_object_agg(l.key, v_baru -> l.key) into v_lama, v_baru
    from jsonb_each(v_lama) l where l.value is distinct from v_baru -> l.key;
    if v_lama is null then return null; end if; -- disimpan ulang tanpa perubahan
  end if;
  insert into public.jejak_dokumen (tabel, nomor, aksi, oleh, nama_oleh, lama, baru)
  values (tg_table_name, v_nomor, case tg_op when 'INSERT' then 'BUAT' when 'UPDATE' then 'UBAH' else 'HAPUS' end, auth.uid(),
    coalesce((select p.nama from public.profiles p where p.id = auth.uid()), 'SISTEM'), v_lama, v_baru);
  return null;
end;
$$;
revoke all on function private.catat_jejak() from public, anon, authenticated;

-- 2) Pasang pencatat, dan pecah aturan "akses penuh" supaya hapus hanya untuk ADMIN
do $$
declare t text;
begin
  foreach t in array array['bastk_history', 'nota_history', 'kwitansi_history', 'kwitansi_cash_history', 'kwitansi_indent_history'] loop
    execute format('drop trigger if exists catat_jejak on public.%I', t);
    execute format('create trigger catat_jejak after insert or update or delete on public.%I for each row execute function private.catat_jejak()', t);

    execute format('drop policy if exists "staf: akses penuh" on public.%I', t);
    execute format('drop policy if exists "staf: baca" on public.%I', t);
    execute format('drop policy if exists "staf: tambah" on public.%I', t);
    execute format('drop policy if exists "staf: ubah" on public.%I', t);
    execute format('drop policy if exists "admin: hapus" on public.%I', t);
    execute format('create policy "staf: baca" on public.%I for select to authenticated using ((select private.app_role()) in (''ADMIN'', ''POS BUOL'', ''KEUANGAN''))', t);
    execute format('create policy "staf: tambah" on public.%I for insert to authenticated with check ((select private.app_role()) in (''ADMIN'', ''POS BUOL'', ''KEUANGAN''))', t);
    execute format('create policy "staf: ubah" on public.%I for update to authenticated using ((select private.app_role()) in (''ADMIN'', ''POS BUOL'', ''KEUANGAN'')) with check ((select private.app_role()) in (''ADMIN'', ''POS BUOL'', ''KEUANGAN''))', t);
    execute format('create policy "admin: hapus" on public.%I for delete to authenticated using ((select private.app_role()) = ''ADMIN'')', t);
    -- TRUNCATE tidak dijaga aturan baris dan tidak memicu pencatat; aplikasi tidak pernah memakainya
    execute format('revoke truncate, trigger, references on public.%I from authenticated', t);
  end loop;
end $$;

-- 3) Akun yang sedang login, atau kosong bila pemiliknya sudah keluar
create or replace function private.akun_saya()
returns uuid language sql stable security definer set search_path = ''
as $$
  select p.id from public.profiles p
  where p.id = (select auth.uid())
    and (p.role = 'ADMIN' or not exists (
      select 1 from public.karyawan k where k.user_id = p.id and k.tanggal_keluar < (now() at time zone 'Asia/Makassar')::date));
$$;
revoke all on function private.akun_saya() from public, anon;
grant execute on function private.akun_saya() to authenticated;

-- Semua aturan akses bertumpu pada peran ini: tanpa peran, tidak ada tabel maupun berkas yang terbuka
create or replace function private.app_role()
returns text language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select private.akun_saya());
$$;

-- Tanpa profil, aplikasi langsung mengeluarkan akunnya ke halaman masuk
drop policy if exists "profil: baca milik sendiri" on public.profiles;
create policy "profil: baca milik sendiri" on public.profiles for select to authenticated
  using (id = (select private.akun_saya()));

-- Fungsi "milik saya" tidak memakai peran, jadi diganti sumber akunnya; isi lainnya dibiarkan persis sama
do $$
declare f regprocedure; d text;
begin
  foreach f in array array['public.slip_saya()'::regprocedure, 'public.penjualan_saya(date)'::regprocedure, 'public.notifikasi_saya()'::regprocedure, 'public.pantauan_saya()'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position('private.akun_saya()' in d) > 0 then continue; end if;
    if position('(select auth.uid())' in d) = 0 then raise exception 'Isi % tidak dikenali', f; end if;
    execute replace(d, '(select auth.uid())', '(select private.akun_saya())');
  end loop;
end $$;
commit;

notify pgrst, 'reload schema';
