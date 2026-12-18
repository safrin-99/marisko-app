-- 13: Label MKT / CS di Antrean Cetak (seperti GAS).
-- Akun Marketing & CS dipakai bersama, jadi pengirim memilih bagiannya sendiri saat Kirim Berkas.
-- Kolom boleh kosong (antrean lama). Aman diulang.
alter table public.antrean_cetak
  add column if not exists bagian_pengirim text;

alter table public.antrean_cetak
  drop constraint if exists antrean_cetak_bagian_pengirim_check;
alter table public.antrean_cetak
  add constraint antrean_cetak_bagian_pengirim_check
  check (bagian_pengirim is null or bagian_pengirim in ('MARKETING', 'CS'));
