-- =====================================================================
-- 21 — Penjualan tahap 2: Insentif Penjualan
-- =====================================================================
--   * penjualan_sales.masa_kerja : menentukan tabel gaji % marketing dan staf
--   * insentif_tarif             : rupiah per unit tiap jenis motor (counter sales, marketing)
--   * insentif_aturan            : bonus target counter sales dan gaji % menurut jumlah unit
-- Insentif dihitung aplikasi dari Data SPA dan masuk otomatis ke Gaji Bulanan (tidak disimpan di sini).
-- Tarif awal disalin dari Excel "Rekapan Insentif". Yang angkanya berbeda antar-sheet sengaja dikosongkan (null).
-- Syarat: SQL 20 sudah dipasang. SEMUA hanya untuk ADMIN. Aman dijalankan ulang: tarif yang sudah diubah tidak ditimpa.
-- =====================================================================

alter table public.penjualan_sales add column if not exists masa_kerja text check (masa_kerja in ('LAMA', 'BARU', 'TIDAK'));

create table if not exists public.insentif_tarif (
  jenis_motor      text primary key check (jenis_motor = upper(trim(jenis_motor)) and jenis_motor <> ''),
  tarif_cs         bigint check (tarif_cs between 0 and 100000000), -- kosong = belum diisi, 0 = memang tanpa insentif
  tarif_marketing  bigint check (tarif_marketing between 0 and 100000000)
);

create table if not exists public.insentif_aturan (
  kelompok  text primary key check (kelompok in ('CS', 'LAMA', 'BARU')),
  tingkat   jsonb not null check (jsonb_typeof(tingkat) = 'array') -- [[unit minimal, rupiah], ...]
);

do $$
declare t text;
begin
  foreach t in array array['insentif_tarif', 'insentif_aturan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "%s: admin" on public.%I', t, t);
    execute format('create policy "%s: admin" on public.%I for all to authenticated
                      using ((select private.app_role()) = ''ADMIN'')
                      with check ((select private.app_role()) = ''ADMIN'')', t, t);
  end loop;
end $$;

insert into public.insentif_aturan (kelompok, tingkat) values
  ('CS', '[[12, 1200000]]'),
  ('LAMA', '[[2, 450000], [4, 675000], [7, 1500000], [10, 2000000], [15, 3000000], [30, 4500000]]'),
  ('BARU', '[[2, 360000], [4, 540000], [5, 1200000]]')
on conflict do nothing;

insert into public.insentif_tarif (jenis_motor, tarif_cs, tarif_marketing) values
  ('ADV 160 ABS', 150000, 175000),
  ('ADV 160 ABS ROADSYNC', 150000, 175000),
  ('ADV 160 CBS', 150000, 175000),
  ('BEAT SPORTY CBS', 100000, 125000),
  ('BEAT SPORTY CBS ISS', 100000, 125000),
  ('BEAT SPORTY ISS DELUX SMART KEY', 100000, 125000),
  ('CB 150 VERZA CW', 125000, 150000),
  ('CB 150R SE', 150000, 175000),
  ('CB 150R STD', 150000, 175000),
  ('CB 150X SE', 300000, null),
  ('CBR 150R ABS', null, 300000),
  ('CBR 150R STD', 200000, null),
  ('CRF 150L', 150000, 175000),
  ('GENIO CBS', 100000, 125000),
  ('GENIO CBS ISS', 100000, 125000),
  ('ICON E:', null, null),
  ('NEW BEAT SPORTY ISS DELUX', 100000, 125000),
  ('NEW BEAT STREET', 100000, 125000),
  ('NEW SCOOPY ENERGETIC', 100000, 125000),
  ('NEW VARIO EVO 160 ABS', 125000, 150000),
  ('NEW VARIO EVO 160 CBS', 125000, 150000),
  ('NEW VARIO EVO 160 CBS SP NITRO', 125000, 150000),
  ('PCX 160 ABS', 150000, 175000),
  ('PCX 160 ABS ROADSYNC', 150000, 175000),
  ('PCX 160 CBS', 150000, 175000),
  ('REVO FIT', 100000, 125000),
  ('REVO X', 100000, 125000),
  ('SCOOPY FASHION', 100000, 125000),
  ('SCOOPY PRESTIGE', 100000, 125000),
  ('SCOOPY SPORTY', 100000, 125000),
  ('SCOOPY STYLISH', 100000, 125000),
  ('SONIC 150 R', 125000, 150000),
  ('SONIC 150 R HRR MATTE BLACK', 125000, 150000),
  ('SONIC 150R HRR', 125000, 150000),
  ('STYLO 160 ABS', 125000, 150000),
  ('STYLO 160 ABS ACC', null, 150000),
  ('STYLO 160 CBS', 125000, 150000),
  ('SUPRA GTR 150 EXCLUSIVE MMC', 150000, 175000),
  ('SUPRA GTR 150 SPORTY MMC', 150000, 175000),
  ('SUPRA X 125 CW FI', 100000, 125000),
  ('VARIO 125 CBS', 100000, 125000),
  ('VARIO 125 CBS ISS', 100000, 125000),
  ('VARIO 125 STREET', 100000, null),
  ('VARIO 160 ABS', 125000, 150000),
  ('VARIO 160 CBS', 125000, 150000)
on conflict do nothing;

notify pgrst, 'reload schema';
