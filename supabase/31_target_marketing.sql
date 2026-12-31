-- SQL 31: target Marketing Induk per bulan
-- Target dealer sudah disimpan per bulan di penjualan_target (Induk, Pos Buol, Pos Lakea). Baris 'MARKETING INDUK' adalah
-- bagian dari target Dealer Induk, bukan tambahan, jadi tidak ikut dijumlahkan ke total dealer.
-- Aman dijalankan berulang. Tidak mengubah data dan aturan akses (tetap hanya ADMIN).
begin;
alter table public.penjualan_target drop constraint if exists penjualan_target_kategori_check;
alter table public.penjualan_target add constraint penjualan_target_kategori_check
  check (kategori in ('BASTK INDUK', 'BASTK POS BUOL', 'BASTK POS LAKEA', 'MARKETING INDUK'));
commit;
