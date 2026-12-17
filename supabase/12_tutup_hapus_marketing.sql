-- 12: Perbaiki peran MARKETING/CS & tutup celah hapus/ubah untuk akun Marketing/CS.
-- Aman diulang. Jalankan SEBELUM menempel ulang kode Worker (berkas-gateway.js) yang baru.
--
-- Latar: akun Marketing & CS dipakai bersama (1 akun). Mereka hanya boleh MENGIRIM berkas.
-- Menghapus foto, membatalkan, atau mengubah antrean hanya boleh ADMIN.

-- 1) Pembatas peran di profiles masih versi lama (hanya ADMIN/POS BUOL/KARYAWAN),
--    sehingga membuat akun MARKETING/CS ditolak: "violates check constraint profiles_role_check".
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('ADMIN', 'POS BUOL', 'KARYAWAN', 'MARKETING', 'CS'));

-- 2) Baris foto (antrean_files) hanya boleh dihapus ADMIN.
drop policy if exists "berkas: hapus" on public.antrean_files;
create policy "berkas: hapus" on public.antrean_files for delete to authenticated
  using ((select private.app_role()) = 'ADMIN');

-- 3) Antrean: Marketing/CS tidak boleh mengubah apa pun. Satu-satunya pengecualian:
--    aplikasi membatalkan (BATAL) kiriman yang GAGAL terunggah, sesaat setelah dibuat.
--    Dibatasi 15 menit sejak masuk & hanya kolom status yang berubah.
create or replace function private.batasi_antrean_staf()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce((select private.app_role()), '') not in ('MARKETING', 'CS') then
    return new; -- ADMIN, peran lain, & proses server (tanpa login): aturan biasa
  end if;

  if tg_op = 'INSERT' then
    -- Kiriman baru selalu mulai bersih; jam masuk dari server (tidak bisa dipalsukan)
    new.status := 'ANTRI';
    new.waktu_masuk := now();
    new.waktu_selesai := null;
    new.dicetak_oleh := null;
    return new;
  end if;

  -- UPDATE
  if old.status = 'ANTRI' and new.status = 'BATAL'
     and old.waktu_masuk > now() - interval '15 minutes' then
    new := old;
    new.status := 'BATAL';
    return new;
  end if;

  raise exception 'Akun Marketing/CS tidak boleh mengubah atau membatalkan antrean. Hubungi ADMIN.'
    using errcode = '42501';
end;
$$;

revoke all on function private.batasi_antrean_staf() from public, anon, authenticated;

drop trigger if exists antrean_batasi_staf on public.antrean_cetak;
create trigger antrean_batasi_staf
  before insert or update on public.antrean_cetak
  for each row execute function private.batasi_antrean_staf();

-- 4) Dipakai Worker sebelum menghapus foto di R2: hanya ADMIN, dan foto harus tercatat.
create or replace function public.boleh_hapus_berkas(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select private.app_role()) = 'ADMIN', false)
     and exists (select 1 from public.antrean_files f where f.storage_path = p_key);
$$;

revoke all on function public.boleh_hapus_berkas(text) from public, anon;
grant execute on function public.boleh_hapus_berkas(text) to authenticated;
