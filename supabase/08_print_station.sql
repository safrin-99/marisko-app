-- =====================================================================
-- TAHAP 08 — Print Station (antrean cetak berkas konsumen)
--
-- Alur: MARKETING & CS mengunggah berkas (KTP, KK, bukti transfer, dll) ke
-- antrean. ADMIN membuka antrean itu lalu mencetak. KARYAWAN & POS tidak
-- terlibat. Berkas disimpan di Cloudflare R2 (privat) — tabel di bawah hanya
-- menyimpan "alamat" berkas (storage_path), bukan isinya.
--
-- Retensi: berkas disimpan maksimal 4 TAHUN (tenor brosur sampai 36x + jeda),
-- dihitung dari tanggal unggah. Lihat bagian RETENSI di bawah.
--
-- PRASYARAT: jalankan SETELAH file 05_pengaturan_akun.sql (file ini menimpa
-- dua fungsi di sana untuk menambah peran MARKETING & CS).
-- Cara pakai: Supabase → SQL Editor → New query → tempel SEMUA isi file ini →
-- Run. Aman dijalankan ulang. Tidak menghapus data yang sudah ada.
-- =====================================================================


-- ---------------------------------------------------------------------
-- BAGIAN 0 — Izinkan peran MARKETING & CS di tabel profiles
-- Bila tabel profiles dulu dibuat dengan pembatas daftar peran (CHECK), akun
-- MARKETING/CS akan ditolak database. Pembatas lama dihapus lalu diganti yang
-- baru. "NOT VALID" = hanya berlaku untuk data baru/diubah, sehingga baris lama
-- tidak diperiksa ulang dan skrip ini tidak gagal karena data lama.
-- ---------------------------------------------------------------------
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%role%'
  loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('ADMIN', 'POS BUOL', 'KARYAWAN', 'MARKETING', 'CS')) not valid;


-- ---------------------------------------------------------------------
-- BAGIAN A — Tambah peran MARKETING & CS pada pengelolaan akun
-- (menimpa dua fungsi dari file 05 dengan daftar peran yang diperluas;
--  isinya sama persis, hanya daftar peran yang bertambah)
-- ---------------------------------------------------------------------

-- Atur nama & role (sekaligus membuat profil bila belum ada)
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
  if p_role is null or p_role not in ('ADMIN', 'POS BUOL', 'KARYAWAN', 'MARKETING', 'CS') then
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

-- Buat akun baru lengkap dengan profil (langsung bisa login)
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
  if p_role is null or p_role not in ('ADMIN', 'POS BUOL', 'KARYAWAN', 'MARKETING', 'CS') then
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

revoke all on function public.admin_atur_akun(uuid, text, text) from public, anon;
revoke all on function public.admin_buat_akun(text, text, text, text) from public, anon;
grant execute on function public.admin_atur_akun(uuid, text, text) to authenticated;
grant execute on function public.admin_buat_akun(text, text, text, text) to authenticated;


-- ---------------------------------------------------------------------
-- BAGIAN B — Master kategori cetak (jenis dokumen & kunci tata letak)
-- Dibaca semua staf yang login (untuk pilihan saat unggah); hanya ADMIN
-- yang boleh menamb/mengubah.
-- ---------------------------------------------------------------------
create table if not exists public.kategori_cetak (
  id            serial primary key,
  nama_kategori text    not null unique,
  kode_layout   text    not null,
  ukuran_kertas text    not null default 'F4',   -- 'A4' | 'F4'
  orientasi     text    not null default 'portrait',
  skala_cetak   numeric(4,2) not null default 1.00,
  is_brosur     boolean not null default false,
  urutan_tampil int     not null default 0,
  is_active     boolean not null default true
);

-- Seed kategori (sesuai blueprint). Aman diulang: hanya menambah yang belum ada.
insert into public.kategori_cetak (nama_kategori, kode_layout, ukuran_kertas, orientasi, skala_cetak, is_brosur, urutan_tampil) values
  ('KTP Susunan 4',               'layout_ktp_4',      'F4', 'portrait', 1.00, false, 1),
  ('KTP Susunan 3',               'layout_ktp_3',      'F4', 'portrait', 1.00, false, 2),
  ('Kartu Keluarga',              'layout_kk',         'A4', 'portrait', 0.85, false, 3),
  ('Pemohon dan STNK (ADIRA)',    'layout_leasing',    'F4', 'portrait', 1.00, false, 4),
  ('Bukti TF (Brimo / Bank Lain)','layout_leasing',    'F4', 'portrait', 1.00, false, 5),
  ('Suami Istri',                 'layout_suami_istri','F4', 'portrait', 1.00, false, 6),
  ('Cetak Brosur',                'layout_brosur',     'A4', 'portrait', 1.00, true,  7)
on conflict (nama_kategori) do nothing;

alter table public.kategori_cetak enable row level security;

drop policy if exists "kategori: baca staf" on public.kategori_cetak;
create policy "kategori: baca staf" on public.kategori_cetak for select to authenticated
  using ((select private.app_role()) in ('ADMIN', 'MARKETING', 'CS'));

drop policy if exists "kategori: kelola admin" on public.kategori_cetak;
create policy "kategori: kelola admin" on public.kategori_cetak for all to authenticated
  using ((select private.app_role()) = 'ADMIN')
  with check ((select private.app_role()) = 'ADMIN');


-- ---------------------------------------------------------------------
-- BAGIAN C — Antrean cetak (satu baris = satu pengajuan cetak)
-- MARKETING/CS membuat & melihat miliknya sendiri; ADMIN melihat & mengelola
-- semua. Nama & kategori disalin (snapshot) agar tetap terbaca walau master
-- berubah.
-- ---------------------------------------------------------------------
create table if not exists public.antrean_cetak (
  id                     uuid primary key default gen_random_uuid(),
  nomor_antrean          bigserial,
  user_id                uuid references public.profiles (id) on delete set null,
  kategori_id            int  references public.kategori_cetak (id) on delete set null,
  nama_pengirim_snapshot text not null,
  nama_kategori_snapshot text not null,
  kode_layout_snapshot   text not null,
  jumlah_lembar          int  not null default 1,
  jenis_kertas           text,
  catatan                text,
  status                 text not null default 'ANTRI'
                           check (status in ('ANTRI', 'PROSES', 'SELESAI', 'BATAL')),
  dicetak_oleh           uuid references public.profiles (id) on delete set null,
  waktu_masuk            timestamptz not null default now(),
  waktu_selesai          timestamptz
);

create index if not exists antrean_cetak_status on public.antrean_cetak (status, waktu_masuk);
create index if not exists antrean_cetak_user on public.antrean_cetak (user_id, waktu_masuk desc);
create index if not exists antrean_cetak_masuk on public.antrean_cetak (waktu_masuk);

alter table public.antrean_cetak enable row level security;

-- Boleh membuat antrean untuk DIRI SENDIRI (ADMIN, MARKETING, CS)
drop policy if exists "antrean: buat sendiri" on public.antrean_cetak;
create policy "antrean: buat sendiri" on public.antrean_cetak for insert to authenticated
  with check (
    (select private.app_role()) in ('ADMIN', 'MARKETING', 'CS')
    and user_id = (select auth.uid())
  );

-- ADMIN melihat semua; MARKETING/CS hanya miliknya
drop policy if exists "antrean: baca" on public.antrean_cetak;
create policy "antrean: baca" on public.antrean_cetak for select to authenticated
  using (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()))
  );

-- ADMIN mengubah apa saja (set PROSES/SELESAI); pengaju boleh mengubah miliknya
-- hanya selama masih ANTRI (mis. menambah berkas / membatalkan)
drop policy if exists "antrean: ubah" on public.antrean_cetak;
create policy "antrean: ubah" on public.antrean_cetak for update to authenticated
  using (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()) and status = 'ANTRI')
  )
  with check (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()))
  );

-- Hanya ADMIN yang menghapus antrean
drop policy if exists "antrean: hapus admin" on public.antrean_cetak;
create policy "antrean: hapus admin" on public.antrean_cetak for delete to authenticated
  using ((select private.app_role()) = 'ADMIN');


-- ---------------------------------------------------------------------
-- BAGIAN D — Daftar berkas (foto) per pengajuan
-- storage_path = kunci objek di Cloudflare R2 (privat). Akses berkas mengikuti
-- akses antrean induknya.
-- ---------------------------------------------------------------------
create table if not exists public.antrean_files (
  id           uuid primary key default gen_random_uuid(),
  antrean_id   uuid not null references public.antrean_cetak (id) on delete cascade,
  storage_path text not null,
  urutan       int  not null default 1,
  ukuran_kb    int,
  created_at   timestamptz not null default now()
);

create index if not exists antrean_files_antrean on public.antrean_files (antrean_id, urutan);

alter table public.antrean_files enable row level security;

-- Boleh mengakses berkas hanya bila boleh mengakses antrean induknya
drop policy if exists "berkas: baca" on public.antrean_files;
create policy "berkas: baca" on public.antrean_files for select to authenticated
  using (exists (
    select 1 from public.antrean_cetak a
    where a.id = antrean_id
      and ((select private.app_role()) = 'ADMIN'
           or ((select private.app_role()) in ('MARKETING', 'CS') and a.user_id = (select auth.uid())))
  ));

drop policy if exists "berkas: tambah" on public.antrean_files;
create policy "berkas: tambah" on public.antrean_files for insert to authenticated
  with check (exists (
    select 1 from public.antrean_cetak a
    where a.id = antrean_id
      and ((select private.app_role()) = 'ADMIN'
           or ((select private.app_role()) in ('MARKETING', 'CS') and a.user_id = (select auth.uid()) and a.status = 'ANTRI'))
  ));

drop policy if exists "berkas: hapus" on public.antrean_files;
create policy "berkas: hapus" on public.antrean_files for delete to authenticated
  using (exists (
    select 1 from public.antrean_cetak a
    where a.id = antrean_id
      and ((select private.app_role()) = 'ADMIN'
           or ((select private.app_role()) in ('MARKETING', 'CS') and a.user_id = (select auth.uid()) and a.status = 'ANTRI'))
  ));


-- ---------------------------------------------------------------------
-- BAGIAN E — RETENSI 4 TAHUN
--
-- Berkas disimpan maksimal 4 tahun sejak diunggah. Dua lapis:
--   1) Objek R2 dihapus otomatis oleh "Object lifecycle rule" di dashboard
--      Cloudflare R2 (set: hapus objek setelah 1461 hari). DB tidak bisa
--      menghapus objek R2 secara langsung.
--   2) Baris antrean & berkas yang sudah lewat 4 tahun dibersihkan oleh fungsi
--      di bawah. Jadwalkan harian dengan pg_cron (contoh di bawah, jalankan
--      sekali bila ekstensi pg_cron sudah aktif).
--
-- Menghapus antrean otomatis menghapus barisnya di antrean_files (ON DELETE
-- CASCADE). Objek R2-nya sudah lebih dulu hilang karena lifecycle rule.
-- ---------------------------------------------------------------------
create or replace function public.print_station_bersihkan()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jumlah integer;
begin
  perform private.wajib_admin();
  delete from public.antrean_cetak
  where waktu_masuk < now() - interval '4 years';
  get diagnostics v_jumlah = row_count;
  return v_jumlah;
end $$;

revoke all on function public.print_station_bersihkan() from public, anon;
grant execute on function public.print_station_bersihkan() to authenticated;

-- Contoh penjadwalan harian (jalankan TERPISAH setelah mengaktifkan pg_cron di
-- Database → Extensions). Memakai service role lewat cron, bukan ADMIN login:
--
--   select cron.schedule(
--     'print-station-bersihkan',
--     '0 3 * * *',
--     $$ delete from public.antrean_cetak where waktu_masuk < now() - interval '4 years' $$
--   );


-- Beri tahu API agar perubahan langsung terbaca aplikasi
notify pgrst, 'reload schema';
