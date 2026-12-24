-- =====================================================================
-- 16 — Modul Penjualan (SPA) hanya untuk ADMIN Induk
-- =====================================================================
-- Akun POS (Buol / Lakea) tidak bisa membaca, menambah, mengubah, maupun
-- menghapus data SPA. Data yang sudah ada tidak berubah. Aman diulang.
-- Cuti & Izin sudah tertutup untuk POS sejak file 06.
-- =====================================================================
drop policy if exists "staf: akses penuh" on public.spa_penjualan;
drop policy if exists "spa: hanya ADMIN" on public.spa_penjualan;
create policy "spa: hanya ADMIN" on public.spa_penjualan for all to authenticated
  using ((select private.app_role()) = 'ADMIN')
  with check ((select private.app_role()) = 'ADMIN');
