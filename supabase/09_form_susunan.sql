-- =====================================================================
-- 09 — PRINT STATION: Form data pengajuan yang ikut tercetak
--      (KTP Susunan 3, KTP Susunan 4, Pemohon dan STNK ADIRA)
-- =====================================================================
-- Aman dijalankan berulang kali (idempotent). Tidak menghapus data apa pun.
--
-- 1) Kolom data_form (jsonb, boleh kosong) di antrean_cetak: menyimpan isi form
--    (Leasing/CMO, Sales, Tipe Motor, OTR, STOR, GROOS, TENOR, ANGSURAN, NO HP)
--    yang dicetak di samping & di bawah susunan KTP. Aturan akses (RLS) yang ada
--    sudah berlaku per BARIS, jadi kolom baru ini otomatis ikut terlindungi.
-- 2) Batas ukuran 4 KB supaya kolom ini tidak bisa diisi data besar.
-- 3) Kategori "Pemohon dan STNK (ADIRA)" dipindah ke layout_pemohon_stnk
--    (susunan 1 kolom: STNK, STNK, PEMOHON, STNK). "Bukti TF" TETAP layout_leasing.
-- =====================================================================

alter table public.antrean_cetak add column if not exists data_form jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'antrean_cetak_data_form_kecil'
      and conrelid = 'public.antrean_cetak'::regclass
  ) then
    alter table public.antrean_cetak
      add constraint antrean_cetak_data_form_kecil
      check (data_form is null or (jsonb_typeof(data_form) = 'object' and pg_column_size(data_form) <= 4096));
  end if;
end
$$;

update public.kategori_cetak
set kode_layout = 'layout_pemohon_stnk'
where nama_kategori = 'Pemohon dan STNK (ADIRA)'
  and kode_layout = 'layout_leasing';

-- Pemeriksaan (hanya membaca)
select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'antrean_cetak' and column_name = 'data_form';
select nama_kategori, kode_layout from public.kategori_cetak order by urutan_tampil;
