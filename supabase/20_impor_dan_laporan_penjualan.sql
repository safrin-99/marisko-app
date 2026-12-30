-- =====================================================================
-- 20 — Penjualan tahap 1: Impor Excel dan Laporan Penjualan
-- =====================================================================
--   * spa_penjualan.nik       : kolom baru (kosong untuk data lama)
--   * spa_penjualan_nomor_unik: satu nomor BASTK per lokasi per tahun
--   * simpan_impor_spa()      : simpan hasil unggah, semua atau tidak sama sekali
--   * penjualan_sales         : nama panggilan di Excel → karyawan, bagian, target
--   * penjualan_target        : target unit per lokasi per bulan
-- SEMUA hanya bisa dibaca dan diubah ADMIN. Data lama tidak berubah.
-- Aman dijalankan ulang.
-- =====================================================================

alter table public.spa_penjualan add column if not exists nik text;

-- Sama dengan kunciSpa di src/lib/penjualan.js: "0009" dan "0009/MP/LK/XII/2026" adalah nomor yang sama
create unique index if not exists spa_penjualan_nomor_unik on public.spa_penjualan
  (kategori, ltrim(upper(trim(split_part(no_bastk, '/', 1))), '0'), (extract(year from tanggal_bastk)));

-- p_data: daftar baris spa_penjualan. Tanpa id = baru; dengan id = memperbarui baris itu.
create or replace function public.simpan_impor_spa(p_data jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare v_baru integer; v_ubah integer; v_minta integer;
begin
  if (select private.app_role()) is distinct from 'ADMIN' then
    raise exception 'Hanya ADMIN yang boleh mengimpor penjualan' using errcode = '42501';
  end if;

  insert into public.spa_penjualan (bastk_id, kategori, no_bastk, tanggal_bastk, leasing, nik, pemohon, nama_stnk, no_hp1, no_hp2, pekerjaan, desa, kecamatan, unit,
    jenis_motor, no_rangka, no_mesin, type_motor, warna, otr, dp_stor, dp_gross, tenor, angsuran, subsidi, nama_sales, keterangan)
  select r.bastk_id, r.kategori, r.no_bastk, r.tanggal_bastk, r.leasing, r.nik, r.pemohon, r.nama_stnk, r.no_hp1, r.no_hp2, r.pekerjaan, r.desa, r.kecamatan, r.unit,
    r.jenis_motor, r.no_rangka, r.no_mesin, r.type_motor, r.warna, r.otr, r.dp_stor, r.dp_gross, r.tenor, r.angsuran, r.subsidi, r.nama_sales, r.keterangan
  from jsonb_populate_recordset(null::public.spa_penjualan, p_data) r
  where r.id is null;
  get diagnostics v_baru = row_count;

  update public.spa_penjualan s
  set bastk_id = r.bastk_id, no_bastk = r.no_bastk, tanggal_bastk = r.tanggal_bastk, leasing = r.leasing, nik = r.nik, pemohon = r.pemohon, nama_stnk = r.nama_stnk,
    no_hp1 = r.no_hp1, no_hp2 = r.no_hp2, pekerjaan = r.pekerjaan, desa = r.desa, kecamatan = r.kecamatan, unit = r.unit, jenis_motor = r.jenis_motor,
    no_rangka = r.no_rangka, no_mesin = r.no_mesin, type_motor = r.type_motor, warna = r.warna, otr = r.otr, dp_stor = r.dp_stor, dp_gross = r.dp_gross,
    tenor = r.tenor, angsuran = r.angsuran, subsidi = r.subsidi, nama_sales = r.nama_sales, keterangan = r.keterangan, updated_at = now()
  from jsonb_populate_recordset(null::public.spa_penjualan, p_data) r
  where r.id is not null and s.id = r.id;
  get diagnostics v_ubah = row_count;

  -- Baris yang akan diperbarui sudah dihapus orang lain: batalkan semuanya, jangan simpan sebagian
  select count(*) into v_minta from jsonb_array_elements(p_data) o where o ->> 'id' is not null;
  if v_ubah <> v_minta then
    raise exception 'DATA_BERUBAH' using errcode = '40001';
  end if;
  return jsonb_build_object('baru', v_baru, 'diperbarui', v_ubah);
end;
$$;
revoke all on function public.simpan_impor_spa(jsonb) from public, anon;
grant execute on function public.simpan_impor_spa(jsonb) to authenticated;

create table if not exists public.penjualan_sales (
  nama         text primary key check (nama = upper(trim(nama)) and nama <> ''),
  karyawan_id  uuid references public.karyawan (id) on delete set null,
  bagian       text not null check (bagian in ('CS', 'MARKETING', 'STAF', 'KANTOR')),
  target       integer not null default 0 check (target between 0 and 1000)
);
create index if not exists penjualan_sales_karyawan on public.penjualan_sales (karyawan_id);

create table if not exists public.penjualan_target (
  bulan        date not null check (extract(day from bulan) = 1),
  kategori     text not null check (kategori in ('BASTK INDUK', 'BASTK POS BUOL', 'BASTK POS LAKEA')),
  target       integer not null check (target between 0 and 10000),
  primary key (bulan, kategori)
);

do $$
declare t text;
begin
  foreach t in array array['penjualan_sales', 'penjualan_target'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "%s: admin" on public.%I', t, t);
    execute format('create policy "%s: admin" on public.%I for all to authenticated
                      using ((select private.app_role()) = ''ADMIN'')
                      with check ((select private.app_role()) = ''ADMIN'')', t, t);
  end loop;
end $$;

notify pgrst, 'reload schema';
