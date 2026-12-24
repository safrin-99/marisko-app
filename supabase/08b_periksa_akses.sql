-- =====================================================================
-- 08b — PERIKSA AKSES (hanya MEMBACA, tidak mengubah apa pun)
--
-- Tujuan: memastikan akun MARKETING & CS TIDAK bisa membaca/menulis data
-- penjualan, BASTK, kwitansi, nota, cuti, dll. Aturan akses tabel-tabel lama
-- dibuat di tahap sebelumnya dan tidak ada di repo, jadi perlu dilihat sekali.
--
-- Cara pakai: Supabase → SQL Editor → New query → tempel → Run. Hasilnya berupa
-- daftar aturan (bukan data konsumen, tidak ada rahasia); salin atau screenshot
-- hasilnya ke Claude untuk diperiksa SEBELUM membuat akun MARKETING/CS sungguhan.
-- =====================================================================

-- 1) Semua aturan akses di skema public
select tablename, policyname, cmd as aksi, roles, qual as syarat_baca, with_check as syarat_tulis
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 2) Tabel di skema public yang aturan aksesnya (RLS) BELUM aktif — harus kosong
select c.relname as tabel_tanpa_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
order by 1;
