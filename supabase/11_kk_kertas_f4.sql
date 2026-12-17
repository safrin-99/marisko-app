-- 11: Kartu Keluarga dicetak di kertas F4 (folio/SIDU), sesuai praktik dealer.
-- Sebelumnya A4 (dari blueprint). Skala 0,85 & putar otomatis tetap.
-- Aman diulang.
update public.kategori_cetak
   set ukuran_kertas = 'F4'
 where kode_layout = 'layout_kk'
   and ukuran_kertas <> 'F4';
