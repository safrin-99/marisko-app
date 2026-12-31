-- =====================================================================
-- 29 — Data rekening dan ekspor QLola
-- =====================================================================
--   * payroll_bank  : data rekening gaji tiap karyawan (ID QLola, nama di bank, email, nomor rekening)
--   * payroll_tahan : gaji yang ditahan pada satu bulan, jadi tidak ikut file QLola (mis. poin belum cukup)
-- Syarat: SQL 19 sudah dipasang. SEMUA tabel hanya untuk ADMIN. Tabel dan data lama tidak berubah. Aman dijalankan ulang.
-- =====================================================================

create table if not exists public.payroll_bank (
  karyawan_id  uuid primary key references public.karyawan (id) on delete cascade,
  id_qlola     text not null default '0' check (id_qlola ~ '^\d{1,12}$'),
  nama         text not null check (btrim(nama) <> ''),
  jabatan      text not null default '',
  email        text not null default '',
  rekening     text not null check (rekening ~ '^\d{15}$'), -- teks, supaya nol di depan tidak hilang
  diubah_pada  timestamptz not null default now(),
  diubah_oleh  uuid default auth.uid(),
  constraint payroll_bank_rekening_unik unique (rekening) -- satu rekening tidak boleh dipakai dua karyawan
);

create table if not exists public.payroll_tahan (
  bulan        date not null check (extract(day from bulan) = 1),
  karyawan_id  uuid not null references public.karyawan (id) on delete restrict,
  alasan       text not null check (btrim(alasan) <> ''),
  dibuat_pada  timestamptz not null default now(),
  dibuat_oleh  uuid default auth.uid(),
  primary key (bulan, karyawan_id)
);
create index if not exists payroll_tahan_karyawan on public.payroll_tahan (karyawan_id);

do $$
declare t text;
begin
  foreach t in array array['payroll_bank', 'payroll_tahan'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "%s: admin" on public.%I', t, t);
    execute format('create policy "%s: admin" on public.%I for all to authenticated
                      using ((select private.app_role()) = ''ADMIN'')
                      with check ((select private.app_role()) = ''ADMIN'')', t, t);
  end loop;
end $$;

-- Mencatat siapa yang terakhir mengubah rekening
create or replace function private.payroll_bank_jejak()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.diubah_pada := now();
  new.diubah_oleh := auth.uid();
  return new;
end;
$$;
drop trigger if exists payroll_bank_jejak on public.payroll_bank;
create trigger payroll_bank_jejak before insert or update on public.payroll_bank
  for each row execute function private.payroll_bank_jejak();
revoke all on function private.payroll_bank_jejak() from public, anon, authenticated;

notify pgrst, 'reload schema';
