-- =====================================================================
-- 08c — PRINT STATION: Realtime untuk halaman "Antrean Cetak"
-- =====================================================================
-- Tujuan : membuat halaman Antrean Cetak (ADMIN) ter-refresh otomatis begitu
--          Marketing/CS mengirim berkas baru, tanpa harus tekan refresh.
--
-- Aman dijalankan berulang kali (idempotent) — kalau tabel sudah terdaftar,
-- tidak terjadi apa-apa.
--
-- CATATAN: file ini OPSIONAL. Kalau tidak dijalankan, halaman Antrean Cetak
-- tetap bekerja: ia memeriksa data baru sendiri setiap 45 detik.
-- Realtime tetap dibatasi RLS: pengguna hanya menerima perubahan pada baris
-- yang memang boleh ia baca (ADMIN = semua, MARKETING/CS = milik sendiri).
-- =====================================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1
      from pg_publication_tables
      where pubname    = 'supabase_realtime'
        and schemaname = 'public'
        and tablename  = 'antrean_cetak'
    ) then
      alter publication supabase_realtime add table public.antrean_cetak;
      raise notice 'antrean_cetak ditambahkan ke supabase_realtime';
    else
      raise notice 'antrean_cetak sudah terdaftar di supabase_realtime — tidak ada perubahan';
    end if;
  else
    raise notice 'publication supabase_realtime tidak ditemukan — lewati (halaman memakai polling 45 detik)';
  end if;
end
$$;

-- Pemeriksaan (hanya membaca): harus menampilkan 1 baris "antrean_cetak"
select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and tablename = 'antrean_cetak';
