-- =====================================================================
-- 24 — Keterangan absen yang tidak dipotong
-- =====================================================================
--   * Sepanjang hari : tambah CM (cuti menikah) dan ID (izin kedukaan)
--   * Per sesi       : tambah PD (perjalanan dinas / kegiatan dealer), supaya
--     yang absen pagi lalu bertugas di luar tidak dianggap telat atau alpa
-- Hanya menambah pilihan. Koreksi yang sudah ada tidak berubah.
-- Aman dijalankan ulang.
-- =====================================================================

alter table public.absensi_koreksi
  drop constraint if exists absensi_koreksi_kode_hari_check,
  drop constraint if exists absensi_koreksi_pagi_check,
  drop constraint if exists absensi_koreksi_siang_check,
  drop constraint if exists absensi_koreksi_sore_check,
  add constraint absensi_koreksi_kode_hari_check check (kode_hari in ('C', 'S', 'I', 'A', 'PD', 'CM', 'CML', 'ID')),
  add constraint absensi_koreksi_pagi_check  check (pagi  in ('.', 'L', 'PD', 'IJK', 'IS', 'AS')),
  add constraint absensi_koreksi_siang_check check (siang in ('.', 'L', 'PD', 'IJK', 'IS', 'AS')),
  add constraint absensi_koreksi_sore_check  check (sore  in ('.', 'L', 'PD', 'IJK', 'IS', 'AS'));
