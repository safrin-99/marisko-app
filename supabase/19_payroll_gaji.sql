-- =====================================================================
-- 19 — Payroll tahap 2: Lembur, Rekap Cuti, Gaji Bulanan, Slip Gaji
-- =====================================================================
--   * payroll_lembur : jam lembur; `bulan` = dibayar di gaji bulan apa (bisa beda dari tanggalnya)
--   * payroll_cuti   : jatah cuti setahun & cuti yang dipakai di luar catatan aplikasi
--   * payroll_gaji   : isian admin per bulan; kolom kosong = ikut angka otomatis
--   * payroll_kunci  : gaji final satu bulan (salinan angka), dasar slip gaji
-- Syarat: SQL 18 sudah dipasang. SEMUA tabel hanya untuk ADMIN.
-- Tabel dan data lama tidak berubah. Aman dijalankan ulang.
-- =====================================================================

create table if not exists public.payroll_lembur (
  id           uuid primary key default gen_random_uuid(),
  bulan        date not null check (extract(day from bulan) = 1),
  karyawan_id  uuid not null references public.karyawan (id) on delete restrict,
  tanggal      date not null,
  mulai        time not null,
  selesai      time not null check (selesai <> mulai), -- lebih awal dari mulai = lewat tengah malam
  tarif        bigint not null check (tarif between 0 and 10000000), -- rupiah per jam
  keterangan   text not null default '',
  -- satu lembur per orang per tanggal, supaya tidak terbayar dua kali di dua bulan
  unique (karyawan_id, tanggal)
);
create index if not exists payroll_lembur_bulan on public.payroll_lembur (bulan);

create table if not exists public.payroll_cuti (
  tahun         smallint not null check (tahun between 2000 and 2100),
  karyawan_id   uuid not null references public.karyawan (id) on delete restrict,
  jatah         smallint not null check (jatah between 0 and 366),
  dipakai_lain  smallint not null default 0 check (dipakai_lain between 0 and 366),
  keterangan    text not null default '',
  primary key (tahun, karyawan_id)
);
create index if not exists payroll_cuti_karyawan on public.payroll_cuti (karyawan_id);

create table if not exists public.payroll_gaji (
  bulan               date not null check (extract(day from bulan) = 1),
  karyawan_id         uuid not null references public.karyawan (id) on delete restrict,
  gaji_pokok          bigint check (gaji_pokok between 0 and 1000000000),
  insentif_stnk       bigint check (insentif_stnk between 0 and 1000000000),
  insentif_penjualan  bigint check (insentif_penjualan between 0 and 1000000000),
  uang_canvasing      bigint check (uang_canvasing between 0 and 1000000000),
  bonus_makeup        bigint check (bonus_makeup between 0 and 1000000000),
  reward_kehadiran    bigint check (reward_kehadiran between 0 and 1000000000),
  bonus_bbm           bigint check (bonus_bbm between 0 and 1000000000),
  terima_lain         bigint check (terima_lain between 0 and 1000000000),
  cashbon             bigint check (cashbon between 0 and 1000000000),
  pot_bpjs            bigint check (pot_bpjs between 0 and 1000000000),
  pot_pph21           bigint check (pot_pph21 between 0 and 1000000000),
  pot_lain            bigint check (pot_lain between 0 and 1000000000),
  pot_izin            bigint check (pot_izin between 0 and 1000000000),
  pot_alpa            bigint check (pot_alpa between 0 and 1000000000),
  pot_telat           bigint check (pot_telat between 0 and 1000000000),
  catatan             text not null default '',
  diubah_pada         timestamptz not null default now(),
  primary key (bulan, karyawan_id)
);
create index if not exists payroll_gaji_karyawan on public.payroll_gaji (karyawan_id);

create table if not exists public.payroll_kunci (
  id            uuid primary key default gen_random_uuid(),
  bulan         date not null check (extract(day from bulan) = 1),
  rincian       jsonb not null check (jsonb_typeof(rincian) = 'array' and jsonb_array_length(rincian) > 0),
  dikunci_pada  timestamptz not null default now(),
  dikunci_oleh  uuid default auth.uid(),
  dibuka_pada   timestamptz, -- kosong = masih terkunci. Riwayat kunci lama tidak dihapus
  dibuka_oleh   uuid
);
create unique index if not exists payroll_kunci_satu on public.payroll_kunci (bulan) where dibuka_pada is null;

do $$
declare t text;
begin
  foreach t in array array['payroll_lembur', 'payroll_cuti', 'payroll_gaji', 'payroll_kunci'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists "%s: admin" on public.%I', t, t);
    execute format('create policy "%s: admin" on public.%I for all to authenticated
                      using ((select private.app_role()) = ''ADMIN'')
                      with check ((select private.app_role()) = ''ADMIN'')', t, t);
  end loop;
end $$;
grant select, insert, update, delete on public.payroll_lembur, public.payroll_cuti, public.payroll_gaji to authenticated;
-- Angka yang sudah dikunci tidak bisa diubah atau dihapus; yang bisa hanya membuka kuncinya
grant select on public.payroll_kunci to authenticated;
grant insert (bulan, rincian) on public.payroll_kunci to authenticated;
grant update (dibuka_pada) on public.payroll_kunci to authenticated;

create or replace function private.payroll_buka_kunci()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.dibuka_pada is not null or new.dibuka_pada is null then
    raise exception 'Kunci ini sudah pernah dibuka' using errcode = '22023';
  end if;
  new.dibuka_pada := now();
  new.dibuka_oleh := auth.uid();
  return new;
end;
$$;
drop trigger if exists payroll_buka_kunci on public.payroll_kunci;
create trigger payroll_buka_kunci before update on public.payroll_kunci
  for each row execute function private.payroll_buka_kunci();

-- Bulan yang terkunci menolak perubahan lembur dan isian gaji
create or replace function private.payroll_tolak_terkunci()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.payroll_kunci k
    where k.dibuka_pada is null
      and ((tg_op <> 'INSERT' and k.bulan = old.bulan) or (tg_op <> 'DELETE' and k.bulan = new.bulan))
  ) then
    raise exception 'TERKUNCI: gaji bulan ini sudah dikunci' using errcode = '55000';
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists payroll_lembur_terkunci on public.payroll_lembur;
create trigger payroll_lembur_terkunci before insert or update or delete on public.payroll_lembur
  for each row execute function private.payroll_tolak_terkunci();
drop trigger if exists payroll_gaji_terkunci on public.payroll_gaji;
create trigger payroll_gaji_terkunci before insert or update or delete on public.payroll_gaji
  for each row execute function private.payroll_tolak_terkunci();

revoke all on function private.payroll_buka_kunci(), private.payroll_tolak_terkunci() from public, anon, authenticated;

notify pgrst, 'reload schema';
