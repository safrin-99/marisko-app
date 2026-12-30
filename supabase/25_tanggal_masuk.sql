-- =====================================================================
-- 25 — Tanggal mulai kerja karyawan
-- =====================================================================
-- Hari sebelum tanggal ini tidak dihitung kosong atau alpa di Rekap Absen.
-- Boleh kosong: karyawan tanpa tanggal dihitung seperti biasa.
-- Hanya menambah kolom, data yang ada tidak berubah. Aman dijalankan ulang.
-- =====================================================================

alter table public.karyawan add column if not exists tanggal_masuk date;
