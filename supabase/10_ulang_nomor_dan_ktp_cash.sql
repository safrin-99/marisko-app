-- =====================================================================
-- 10 — PRINT STATION: Mulai ulang nomor antrean dari #1 + kategori KTP Cash
-- =====================================================================
-- Dipakai tombol "Mulai Ulang Nomor" (khusus ADMIN) di halaman Antrean Cetak:
-- setelah masa uji coba, atau saat diluncurkan ke semua Marketing & CS.
--
-- Pengaman (di dalam database, bukan hanya di tampilan):
--   - Hanya peran ADMIN.
--   - Hanya bila tabel antrean_cetak KOSONG (semua antrean sudah dihapus lewat
--     tombol Del, yang juga menghapus fotonya di R2). Dengan begitu nomor
--     antrean tidak pernah kembar.
-- Fungsi ini TIDAK menghapus data apa pun. Aman dijalankan berulang kali.
-- =====================================================================

create or replace function public.print_station_ulang_nomor()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if coalesce((select private.app_role()), '') <> 'ADMIN' then
    raise exception 'Hanya ADMIN yang boleh memulai ulang nomor antrean.' using errcode = '42501';
  end if;
  if exists (select 1 from public.antrean_cetak) then
    raise exception 'Masih ada antrean. Hapus semua antrean dulu.' using errcode = 'P0001';
  end if;
  perform setval(pg_get_serial_sequence('public.antrean_cetak', 'nomor_antrean'), 1, false);
end;
$$;

revoke all on function public.print_station_ulang_nomor() from public, anon;
grant execute on function public.print_station_ulang_nomor() to authenticated;

-- =====================================================================
-- KTP Cash: susunan sama dengan KTP Susunan 3 (1 KTP ×3), label kiri "CASH",
-- data OTR / POTONGAN / TOTAL / NO HP. Ditampilkan tepat setelah KTP Susunan 3.
-- Aman dijalankan berulang (tidak menggeser urutan dua kali).
-- =====================================================================
do $$
begin
  if not exists (select 1 from public.kategori_cetak where nama_kategori = 'KTP Cash') then
    update public.kategori_cetak set urutan_tampil = urutan_tampil + 1 where urutan_tampil >= 3;
    insert into public.kategori_cetak (nama_kategori, kode_layout, ukuran_kertas, orientasi, skala_cetak, is_brosur, urutan_tampil)
    values ('KTP Cash', 'layout_ktp_cash', 'F4', 'portrait', 1.00, false, 3);
  end if;
end
$$;

-- Pemeriksaan (hanya membaca)
select nama_kategori, kode_layout, urutan_tampil from public.kategori_cetak order by urutan_tampil;
