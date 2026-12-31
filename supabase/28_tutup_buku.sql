-- =====================================================================
-- 28 — Tanggal tutup buku per bulan
-- =====================================================================
--   payroll_tutup.tanggal = hari terakhir yang dihitung untuk gaji dan insentif bulan itu.
--   Penjualan sesudahnya masuk insentif bulan berikutnya.
-- Hanya berisi bulan yang diubah. Tanpa baris = aturan bawaan aplikasi: Desember tanggal 30, bulan lain hari terakhir.
-- Syarat: SQL 19 sudah dipasang. Hanya ADMIN. Tabel dan data lama tidak berubah. Aman dijalankan ulang.
-- =====================================================================

create table if not exists public.payroll_tutup (
  bulan        date primary key check (extract(day from bulan) = 1),
  tanggal      date not null,
  diubah_pada  timestamptz not null default now(),
  constraint payroll_tutup_di_bulan_itu check (date_trunc('month', tanggal::timestamp) = bulan::timestamp)
);

alter table public.payroll_tutup enable row level security;
revoke all on public.payroll_tutup from anon, authenticated;
grant select, insert, update, delete on public.payroll_tutup to authenticated;
drop policy if exists "payroll_tutup: admin" on public.payroll_tutup;
create policy "payroll_tutup: admin" on public.payroll_tutup for all to authenticated
  using ((select private.app_role()) = 'ADMIN') with check ((select private.app_role()) = 'ADMIN');

-- Menggeser tutup buku mengubah insentif bulan itu dan bulan berikutnya, jadi ditolak bila salah satunya sudah dikunci
create or replace function private.payroll_tutup_terkunci()
returns trigger
language plpgsql
set search_path = ''
as $$
declare b date;
begin
  foreach b in array array_remove(array[case when tg_op <> 'INSERT' then old.bulan end, case when tg_op <> 'DELETE' then new.bulan end], null) loop
    if exists (select 1 from public.payroll_kunci k where k.dibuka_pada is null and k.bulan in (b, (b + interval '1 month')::date)) then
      raise exception 'TERKUNCI: gaji bulan ini atau bulan berikutnya sudah dikunci' using errcode = '55000';
    end if;
  end loop;
  return coalesce(new, old);
end;
$$;
drop trigger if exists payroll_tutup_terkunci on public.payroll_tutup;
create trigger payroll_tutup_terkunci before insert or update or delete on public.payroll_tutup
  for each row execute function private.payroll_tutup_terkunci();
revoke all on function private.payroll_tutup_terkunci() from public, anon, authenticated;

notify pgrst, 'reload schema';
