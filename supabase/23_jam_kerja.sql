-- =====================================================================
-- 23 — Pengaturan jam kerja per kelompok
-- =====================================================================
--   * jam_kerja         : batas jam & potongan tiap kelompok (Marketing, CS, ...)
--   * jam_kerja_jabatan : jabatan mana ikut kelompok mana
-- Jabatan yang tidak tercantum mengikuti kelompok bawaan ("Karyawan lain").
-- Batas kosong = kelompok itu tidak absen di sesi tersebut (Marketing tidak absen siang).
-- Rentang batas mengikuti cara aplikasi membagi jam: pagi sebelum 12:00,
-- siang 12:30–15:29, sore mulai 15:30.
-- Hanya ADMIN yang bisa membaca dan mengubah. Tabel dan data lama tidak berubah.
-- Aman dijalankan ulang: pengaturan yang sudah diubah tidak ditimpa.
-- =====================================================================

create table if not exists public.jam_kerja (
  id              uuid primary key default gen_random_uuid(),
  nama            text not null unique check (trim(nama) <> ''),
  pagi_batas      time check (pagi_batas >= '04:00' and pagi_batas < '12:00'),
  pagi_potongan   bigint not null default 0 check (pagi_potongan between 0 and 1000000),
  siang_batas     time check (siang_batas >= '12:30' and siang_batas < '15:30'),
  siang_potongan  bigint not null default 0 check (siang_potongan between 0 and 1000000),
  sore_batas      time check (sore_batas >= '15:30'),
  sore_potongan   bigint not null default 0 check (sore_potongan between 0 and 1000000),
  hanya_kontrak   boolean not null default false, -- true = karyawan tetap dicatat telat tetapi tidak dipotong
  bawaan          boolean not null default false,
  urutan          smallint not null default 100,
  check (num_nonnulls(pagi_batas, siang_batas, sore_batas) > 0)
);
create unique index if not exists jam_kerja_satu_bawaan on public.jam_kerja (bawaan) where bawaan;

create table if not exists public.jam_kerja_jabatan (
  jabatan       text primary key check (jabatan = upper(trim(jabatan)) and jabatan <> ''),
  jam_kerja_id  uuid not null references public.jam_kerja (id) on delete restrict
);
create index if not exists jam_kerja_jabatan_kelompok on public.jam_kerja_jabatan (jam_kerja_id);

do $$
declare t text;
begin
  foreach t in array array['jam_kerja', 'jam_kerja_jabatan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop policy if exists "%s: admin" on public.%I', t, t);
    execute format('create policy "%s: admin" on public.%I for all to authenticated
                      using ((select private.app_role()) = ''ADMIN'')
                      with check ((select private.app_role()) = ''ADMIN'')', t, t);
  end loop;
end $$;

-- Isi awal hanya saat tabelnya masih kosong
do $$
begin
  if not exists (select 1 from public.jam_kerja) then
    insert into public.jam_kerja (nama, pagi_batas, pagi_potongan, siang_batas, siang_potongan, sore_batas, sore_potongan, bawaan, urutan) values
      ('Marketing',        '08:15', 10000, null,    0,    '17:00', 10000, false, 1),
      ('Counter Sales',    '08:15', 10000, '13:30', 5000, '17:00', 10000, false, 2),
      ('Cleaning Service', '08:15', 10000, '13:30', 5000, '17:00', 10000, false, 3),
      ('Karyawan lain',    '08:15', 10000, '13:30', 5000, '17:00', 10000, true,  4);
    insert into public.jam_kerja_jabatan (jabatan, jam_kerja_id)
    select j.jabatan, k.id
    from (values ('MARKETING', 'Marketing'), ('COUNTER SALES (CS)', 'Counter Sales'), ('CLEANING SERVIS', 'Cleaning Service')) j (jabatan, nama)
    join public.jam_kerja k on k.nama = j.nama;
  end if;
end $$;

notify pgrst, 'reload schema';
