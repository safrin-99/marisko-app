-- =====================================================================
-- 30 — Modul Marketing: canvasing, stay FIF, poin My Hero, dan reward kehadiran
-- =====================================================================
--   * marketing_aturan         : nominal reward dan potongan (satu baris, bisa diubah di aplikasi)
--   * marketing_jadwal         : jadwal canvasing pasar dan stay kantor FIF
--   * marketing_jadwal_peserta : siapa yang dijadwalkan, hasilnya, dan penggantinya
--   * marketing_poin           : poin My Hero per bulan
-- Reward, uang canvasing pengganti, dan potongan canvasing dihitung aplikasi lalu masuk otomatis ke Gaji Bulanan.
-- Syarat: SQL 19 sudah dipasang. SEMUA tabel hanya untuk ADMIN. Tabel dan data lama tidak berubah. Aman dijalankan ulang.
-- =====================================================================

create table if not exists public.marketing_aturan (
  id                boolean primary key default true check (id), -- hanya satu baris
  reward            bigint not null default 1000000 check (reward between 0 and 100000000),
  minimal_unit      smallint not null default 5 check (minimal_unit between 0 and 1000),
  pot_tanpa_ktp     bigint not null default 10000 check (pot_tanpa_ktp between 0 and 10000000),
  pot_tidak_ikut    bigint not null default 25000 check (pot_tidak_ikut between 0 and 10000000),
  tambah_pengganti  bigint not null default 25000 check (tambah_pengganti between 0 and 10000000),
  minimal_poin      integer not null default 700 check (minimal_poin between 0 and 1000000),
  diubah_pada       timestamptz not null default now()
);
insert into public.marketing_aturan (id) values (true) on conflict (id) do nothing;

create table if not exists public.marketing_jadwal (
  id       uuid primary key default gen_random_uuid(),
  jenis    text not null check (jenis in ('CANVASING', 'STAY')),
  tanggal  date not null,
  tempat   text not null check (btrim(tempat) <> ''),
  constraint marketing_jadwal_unik unique (jenis, tanggal, tempat)
);
create index if not exists marketing_jadwal_tanggal on public.marketing_jadwal (tanggal);

-- hasil: C dapat KTP, CX tidak dapat KTP, X tidak ikut, T tugas lain (tidak dipotong). Kosong = belum diisi.
-- pengganti_hasil: P dapat KTP, PX tidak dapat KTP. Pengganti hanya ada bila yang dijadwalkan tidak ikut.
create table if not exists public.marketing_jadwal_peserta (
  id               uuid primary key default gen_random_uuid(),
  jadwal_id        uuid not null references public.marketing_jadwal (id) on delete cascade,
  urut             smallint not null default 0,
  karyawan_id      uuid references public.karyawan (id) on delete restrict,
  nama_lain        text check (btrim(nama_lain) <> ''), -- orang yang tidak ada di Data Karyawan
  hasil            text check (hasil in ('C', 'CX', 'X', 'T')),
  pengganti_id     uuid references public.karyawan (id) on delete restrict,
  pengganti_hasil  text check (pengganti_hasil in ('P', 'PX')),
  keterangan       text not null default '',
  constraint marketing_peserta_satu_nama check (num_nonnulls(karyawan_id, nama_lain) = 1),
  constraint marketing_peserta_pengganti check (num_nonnulls(pengganti_id, pengganti_hasil) in (0, 2) and (pengganti_id is null or (hasil is not null and hasil = 'X'))),
  constraint marketing_peserta_bukan_diri check (pengganti_id <> karyawan_id),
  constraint marketing_peserta_unik unique (jadwal_id, karyawan_id)
);
create index if not exists marketing_peserta_karyawan on public.marketing_jadwal_peserta (karyawan_id);
create index if not exists marketing_peserta_pengganti_idx on public.marketing_jadwal_peserta (pengganti_id);

create table if not exists public.marketing_poin (
  bulan        date not null check (extract(day from bulan) = 1),
  karyawan_id  uuid not null references public.karyawan (id) on delete restrict,
  poin         integer not null check (poin between 0 and 10000000),
  primary key (bulan, karyawan_id)
);
create index if not exists marketing_poin_karyawan on public.marketing_poin (karyawan_id);

do $$
declare t text;
begin
  foreach t in array array['marketing_aturan', 'marketing_jadwal', 'marketing_jadwal_peserta', 'marketing_poin'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "%s: admin" on public.%I', t, t);
    execute format('create policy "%s: admin" on public.%I for all to authenticated
                      using ((select private.app_role()) = ''ADMIN'')
                      with check ((select private.app_role()) = ''ADMIN'')', t, t);
  end loop;
end $$;

-- Jadwal dan pesertanya disimpan sekaligus: semua atau tidak sama sekali. p_id kosong = jadwal baru
create or replace function public.simpan_jadwal_marketing(p_id uuid, p_jenis text, p_tanggal date, p_tempat text, p_peserta jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare v_id uuid := p_id;
begin
  if (select private.app_role()) is distinct from 'ADMIN' then
    raise exception 'Hanya ADMIN yang boleh mengubah jadwal' using errcode = '42501';
  end if;
  if v_id is null then
    insert into public.marketing_jadwal (jenis, tanggal, tempat) values (p_jenis, p_tanggal, p_tempat) returning id into v_id;
  else
    update public.marketing_jadwal set tanggal = p_tanggal, tempat = p_tempat where id = v_id;
    if not found then raise exception 'Jadwal tidak ditemukan' using errcode = 'P0002'; end if;
    delete from public.marketing_jadwal_peserta where jadwal_id = v_id;
  end if;
  insert into public.marketing_jadwal_peserta (jadwal_id, urut, karyawan_id, nama_lain, hasil, pengganti_id, pengganti_hasil, keterangan)
  select v_id, x.no, (x.b ->> 'karyawan_id')::uuid, x.b ->> 'nama_lain', x.b ->> 'hasil', (x.b ->> 'pengganti_id')::uuid, x.b ->> 'pengganti_hasil', coalesce(x.b ->> 'keterangan', '')
  from jsonb_array_elements(p_peserta) with ordinality as x(b, no);
  return v_id;
end;
$$;
revoke all on function public.simpan_jadwal_marketing(uuid, text, date, text, jsonb) from public, anon;
grant execute on function public.simpan_jadwal_marketing(uuid, text, date, text, jsonb) to authenticated;

notify pgrst, 'reload schema';
