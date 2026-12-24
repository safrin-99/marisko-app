-- =====================================================================
-- 17 — Data Karyawan & notifikasi per akun
-- =====================================================================
--   * Tabel karyawan: nama, jabatan, dan akun login (boleh kosong).
--     ADMIN mengelola semuanya; akun lain hanya membaca barisnya sendiri.
--   * antrean_cetak & cuti_history mencatat kapan dan oleh siapa statusnya
--     terakhir berubah; cuti_history juga mencatat akun yang mengajukan.
--   * notifikasi_saya(): kabar milik akun yang sedang login saja (berkasnya
--     selesai/dibatalkan, cutinya disetujui/ditolak), 30 hari terakhir.
-- Aturan akses tabel lama dan data yang sudah ada tidak berubah.
-- Aman dijalankan ulang.
-- =====================================================================

-- 1) Data karyawan
create table if not exists public.karyawan (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null check (btrim(nama) <> ''),
  jabatan     text not null check (btrim(jabatan) <> ''),
  user_id     uuid constraint karyawan_akun_unik unique references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);
-- Nama dipakai untuk mencocokkan permohonan cuti, jadi tidak boleh kembar
create unique index if not exists karyawan_nama_unik on public.karyawan (upper(btrim(nama)));

alter table public.karyawan enable row level security;
revoke all on public.karyawan from anon, authenticated;
grant select, insert, update, delete on public.karyawan to authenticated;

drop policy if exists "karyawan: baca" on public.karyawan;
create policy "karyawan: baca" on public.karyawan for select to authenticated
  using ((select private.app_role()) = 'ADMIN' or user_id = (select auth.uid()));
drop policy if exists "karyawan: tambah" on public.karyawan;
create policy "karyawan: tambah" on public.karyawan for insert to authenticated
  with check ((select private.app_role()) = 'ADMIN');
drop policy if exists "karyawan: ubah" on public.karyawan;
create policy "karyawan: ubah" on public.karyawan for update to authenticated
  using ((select private.app_role()) = 'ADMIN') with check ((select private.app_role()) = 'ADMIN');
drop policy if exists "karyawan: hapus" on public.karyawan;
create policy "karyawan: hapus" on public.karyawan for delete to authenticated
  using ((select private.app_role()) = 'ADMIN');

-- 2) Catatan perubahan status (diisi database, tidak bisa dipalsukan dari aplikasi)
alter table public.antrean_cetak add column if not exists status_pada timestamptz;
alter table public.antrean_cetak add column if not exists status_oleh uuid;
alter table public.cuti_history  add column if not exists status_pada timestamptz;
alter table public.cuti_history  add column if not exists status_oleh uuid;
alter table public.cuti_history  add column if not exists pengaju_id  uuid;

create or replace function private.catat_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status_pada := null;
    new.status_oleh := null;
  elsif new.status is distinct from old.status then
    new.status_pada := now();
    new.status_oleh := (select auth.uid());
  else
    new.status_pada := old.status_pada;
    new.status_oleh := old.status_oleh;
  end if;
  return new;
end;
$$;

create or replace function private.catat_pengaju_cuti()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.pengaju_id := (select auth.uid());
  else
    new.pengaju_id := old.pengaju_id;
  end if;
  return new;
end;
$$;
revoke all on function private.catat_status() from public, anon, authenticated;
revoke all on function private.catat_pengaju_cuti() from public, anon, authenticated;

-- Nama trigger menentukan urutan: berjalan SESUDAH antrean_batasi_staf
drop trigger if exists antrean_catat_status on public.antrean_cetak;
create trigger antrean_catat_status before insert or update on public.antrean_cetak
  for each row execute function private.catat_status();
drop trigger if exists cuti_catat_status on public.cuti_history;
create trigger cuti_catat_status before insert or update on public.cuti_history
  for each row execute function private.catat_status();
drop trigger if exists cuti_catat_pengaju on public.cuti_history;
create trigger cuti_catat_pengaju before insert or update on public.cuti_history
  for each row execute function private.catat_pengaju_cuti();

-- 3) Notifikasi milik akun yang sedang login. Tidak menerima parameter, jadi
--    tidak bisa dipakai membaca kabar akun lain.
create or replace function public.notifikasi_saya()
returns table (id text, jenis text, status text, nama text, nomor bigint, kategori text, tgl_mulai date, tgl_selesai date, waktu timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select 'berkas-' || a.id, 'berkas'::text, a.status, a.nama_pengirim_snapshot, a.nomor_antrean,
           a.nama_kategori_snapshot, null::date, null::date, a.status_pada
    from public.antrean_cetak a
    where a.user_id = (select auth.uid())
      and a.status in ('SELESAI', 'BATAL')
      and a.status_pada > now() - interval '30 days'
      and a.status_oleh is distinct from (select auth.uid())
    union all
    select 'cuti-' || c."noCuti", 'cuti'::text, c.status, c."namaPegawai", null::bigint,
           null::text, c."tglMulai", c."tglSelesai", c.status_pada
    from public.cuti_history c
    where c.status in ('DISETUJUI', 'DITOLAK')
      and c.status_pada > now() - interval '30 days'
      and c.status_oleh is distinct from (select auth.uid())
      and (c.pengaju_id = (select auth.uid())
           or exists (select 1 from public.karyawan k
                      where k.user_id = (select auth.uid())
                        and upper(btrim(k.nama)) = upper(btrim(c."namaPegawai"))))
  ) n (id, jenis, status, nama, nomor, kategori, tgl_mulai, tgl_selesai, waktu)
  order by n.waktu desc
  limit 20;
$$;
revoke all on function public.notifikasi_saya() from public, anon;
grant execute on function public.notifikasi_saya() to authenticated;

notify pgrst, 'reload schema';
