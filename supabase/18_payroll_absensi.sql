-- =====================================================================
-- 18 — Payroll tahap 1: Master Gaji, Absensi sidik jari, Rekap Absen
-- =====================================================================
--   * payroll_master   : gaji pokok, BPJS, status kerja per karyawan
--   * absensi_mesin    : nomor ID di mesin (Pos/Induk) milik karyawan siapa
--   * absensi_jam      : jam sidik jari mentah dari file mesin
--   * absensi_koreksi  : keputusan admin per orang per tanggal
--   * absensi_hari     : libur & toleransi per tanggal
--   * payroll_bulan    : dasar potongan khusus satu bulan (mis. CS tidak target)
-- SEMUA tabel hanya bisa dibaca dan diubah ADMIN. Karyawan, Pos, Marketing,
-- dan CS tidak mendapat baris apa pun, termasuk gajinya sendiri.
-- Tabel dan data lama tidak berubah. Aman dijalankan ulang.
-- =====================================================================

create table if not exists public.payroll_master (
  -- restrict: karyawan yang punya data gaji tidak bisa terhapus tanpa sengaja (nonaktifkan saja)
  karyawan_id  uuid primary key references public.karyawan (id) on delete restrict,
  status_kerja text not null default 'TETAP' check (status_kerja in ('TETAP', 'KONTRAK')),
  gaji_pokok   bigint not null default 0 check (gaji_pokok between 0 and 1000000000),
  pot_bpjs     bigint not null default 0 check (pot_bpjs between 0 and 1000000000),
  aktif        boolean not null default true,
  diubah_pada  timestamptz not null default now()
);

create table if not exists public.absensi_mesin (
  mesin        text not null check (mesin in ('INDUK', 'POS')),
  id_mesin     integer not null check (id_mesin >= 0),
  nama_mesin   text not null default '',
  -- kosong = sengaja dilewati (mis. karyawan lama yang masih terdaftar di mesin)
  karyawan_id  uuid references public.karyawan (id) on delete restrict,
  primary key (mesin, id_mesin)
);
create index if not exists absensi_mesin_karyawan on public.absensi_mesin (karyawan_id);

create table if not exists public.absensi_jam (
  mesin        text not null,
  id_mesin     integer not null,
  tanggal      date not null,
  jam          text[] not null check (cardinality(jam) between 1 and 60),
  primary key (mesin, id_mesin, tanggal),
  foreign key (mesin, id_mesin) references public.absensi_mesin (mesin, id_mesin) on delete restrict
);
create index if not exists absensi_jam_tanggal on public.absensi_jam (tanggal);

create table if not exists public.absensi_koreksi (
  karyawan_id  uuid not null references public.karyawan (id) on delete restrict,
  tanggal      date not null,
  kode_hari    text check (kode_hari in ('C', 'S', 'I', 'A', 'PD', 'CML')),
  pagi         text check (pagi  in ('.', 'L', 'IJK', 'IS', 'AS')),
  siang        text check (siang in ('.', 'L', 'IJK', 'IS', 'AS')),
  sore         text check (sore  in ('.', 'L', 'IJK', 'IS', 'AS')),
  catatan      text not null default '',
  diubah_pada  timestamptz not null default now(),
  primary key (karyawan_id, tanggal)
);
create index if not exists absensi_koreksi_tanggal on public.absensi_koreksi (tanggal);

create table if not exists public.absensi_hari (
  tanggal         date primary key,
  libur           boolean, -- kosong = otomatis (Minggu, atau tidak ada sidik jari sama sekali)
  toleransi_pagi  boolean not null default false,
  toleransi_siang boolean not null default false,
  toleransi_sore  boolean not null default false,
  keterangan      text not null default ''
);

create table if not exists public.payroll_bulan (
  bulan        date not null check (extract(day from bulan) = 1),
  karyawan_id  uuid not null references public.karyawan (id) on delete restrict,
  dasar        bigint not null check (dasar between 0 and 1000000000),
  keterangan   text not null default '',
  primary key (bulan, karyawan_id)
);
create index if not exists payroll_bulan_karyawan on public.payroll_bulan (karyawan_id);

do $$
declare t text;
begin
  foreach t in array array['payroll_master', 'absensi_mesin', 'absensi_jam', 'absensi_koreksi', 'absensi_hari', 'payroll_bulan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "%s: admin" on public.%I', t, t);
    execute format('create policy "%s: admin" on public.%I for all to authenticated
                      using ((select private.app_role()) = ''ADMIN'')
                      with check ((select private.app_role()) = ''ADMIN'')', t, t);
  end loop;
end $$;

-- Simpan satu laporan mesin sekaligus (semua atau tidak sama sekali).
-- data: [{ "id": 1, "nama": "...", "karyawan_id": "uuid"|null, "hari": { "2026-01-03": ["08:03", ...] } }]
-- Jam lama milik ID yang ada di file, pada periode yang sama, diganti. Koreksi admin tidak disentuh.
create or replace function public.simpan_absensi(p_mesin text, p_mulai date, p_selesai date, p_data jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare jumlah integer;
begin
  if (select private.app_role()) is distinct from 'ADMIN' then
    raise exception 'Hanya ADMIN yang boleh menyimpan absensi' using errcode = '42501';
  end if;
  if p_selesai < p_mulai or p_selesai - p_mulai > 62 then
    raise exception 'Periode laporan tidak wajar' using errcode = '22023';
  end if;

  insert into public.absensi_mesin (mesin, id_mesin, nama_mesin, karyawan_id)
  select p_mesin, (o ->> 'id')::integer, coalesce(o ->> 'nama', ''), (o ->> 'karyawan_id')::uuid
  from jsonb_array_elements(p_data) o
  on conflict (mesin, id_mesin) do update
    set nama_mesin = excluded.nama_mesin, karyawan_id = excluded.karyawan_id;

  delete from public.absensi_jam j
  where j.mesin = p_mesin and j.tanggal between p_mulai and p_selesai
    and j.id_mesin in (select (o ->> 'id')::integer from jsonb_array_elements(p_data) o);

  insert into public.absensi_jam (mesin, id_mesin, tanggal, jam)
  select p_mesin, (o ->> 'id')::integer, h.key::date, array(select jsonb_array_elements_text(h.value))
  from jsonb_array_elements(p_data) o, jsonb_each(o -> 'hari') h
  where h.key::date between p_mulai and p_selesai;
  get diagnostics jumlah = row_count;
  return jumlah;
end;
$$;
revoke all on function public.simpan_absensi(text, date, date, jsonb) from public, anon;
grant execute on function public.simpan_absensi(text, date, date, jsonb) to authenticated;

-- Impor master gaji (semua atau tidak sama sekali). Baris tanpa karyawan_id membuat karyawan baru.
-- Jabatan karyawan yang sudah ada dan status aktifnya tidak diubah.
create or replace function public.impor_master_gaji(p_data jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare b jsonb; v_id uuid; jumlah integer := 0;
begin
  if (select private.app_role()) is distinct from 'ADMIN' then
    raise exception 'Hanya ADMIN yang boleh mengimpor gaji' using errcode = '42501';
  end if;
  for b in select * from jsonb_array_elements(p_data) loop
    v_id := (b ->> 'karyawan_id')::uuid;
    if v_id is null then
      insert into public.karyawan (nama, jabatan) values (b ->> 'nama', b ->> 'jabatan') returning id into v_id;
    end if;
    insert into public.payroll_master (karyawan_id, status_kerja, gaji_pokok, pot_bpjs)
    values (v_id, b ->> 'status_kerja', (b ->> 'gaji_pokok')::bigint, (b ->> 'pot_bpjs')::bigint)
    on conflict (karyawan_id) do update
      set status_kerja = excluded.status_kerja, gaji_pokok = excluded.gaji_pokok,
          pot_bpjs = excluded.pot_bpjs, diubah_pada = now();
    jumlah := jumlah + 1;
  end loop;
  return jumlah;
end;
$$;
revoke all on function public.impor_master_gaji(jsonb) from public, anon;
grant execute on function public.impor_master_gaji(jsonb) to authenticated;

notify pgrst, 'reload schema';
