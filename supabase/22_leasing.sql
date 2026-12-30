-- =====================================================================
-- 22 — Daftar Leasing
-- =====================================================================
-- Nama leasing dipindah dari kode aplikasi ke tabel, supaya admin bisa menggantinya sendiri.
-- `kode` adalah nilai yang tersimpan di bastk_history."jenisPembiayaan" dan spa_penjualan.leasing.
-- MANDALA: di SPA dan laporan memakai "ADIRA DH MANDALA"; surat BASTK tetap memakai nama perusahaannya.
-- Semua akun yang login boleh membaca (akun Pos juga membuat BASTK), hanya ADMIN yang boleh mengubah.
-- Aman dijalankan ulang: nama yang sudah diubah tidak ditimpa.
-- =====================================================================

create table if not exists public.leasing (
  kode        text primary key check (kode = upper(trim(kode)) and kode <> ''),
  nama        text not null check (trim(nama) <> ''),
  singkat     text not null check (trim(singkat) <> ''),
  nama_bastk  text not null check (trim(nama_bastk) <> ''),
  aktif       boolean not null default true,
  urutan      smallint not null default 100
);

alter table public.leasing enable row level security;
revoke all on public.leasing from anon, authenticated;
grant select, insert, update on public.leasing to authenticated;

drop policy if exists "leasing: baca" on public.leasing;
create policy "leasing: baca" on public.leasing for select to authenticated using (true);
drop policy if exists "leasing: admin tambah" on public.leasing;
create policy "leasing: admin tambah" on public.leasing for insert to authenticated with check ((select private.app_role()) = 'ADMIN');
drop policy if exists "leasing: admin ubah" on public.leasing;
create policy "leasing: admin ubah" on public.leasing for update to authenticated
  using ((select private.app_role()) = 'ADMIN') with check ((select private.app_role()) = 'ADMIN');

insert into public.leasing (kode, nama, singkat, nama_bastk, urutan) values
  ('CASH', 'CASH (MARISKO PERKASA)', 'CASH', 'CASH (MARISKO PERKASA)', 1),
  ('ADIRA', 'PT. ADIRA MULTI FINANCE', 'ADMF', 'PT. ADIRA MULTI FINANCE', 2),
  ('FIF', 'PT. FEDERAL INTERNATIONAL FINANCE', 'FIF', 'PT. FEDERAL INTERNATIONAL FINANCE', 3),
  ('MANDALA', 'ADIRA DH MANDALA', 'ADIRA DH MANDALA', 'PT. 1204 ADIRA SYARIEF MANSYUR', 4)
on conflict do nothing;

notify pgrst, 'reload schema';
