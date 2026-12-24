-- =====================================================================
-- 15 — PRINT STATION untuk POS Buol & POS Lakea
-- =====================================================================
-- Cara pakai: Supabase → SQL Editor → New query → tempel SEMUA isi file ini
-- → Run. Aman dijalankan ulang. Tidak menghapus data.
-- PRASYARAT: file 08 s/d 14 sudah dijalankan.
--
-- Hasilnya:
--   - Setiap antrean punya kolom `pos`: INDUK / POS BUOL / POS LAKEA. Diisi
--     DATABASE dari akun pengirimnya, bukan dari aplikasi. Antrean yang sudah
--     ada menjadi INDUK.
--   - Akun POS: mengirim berkas, melihat, dan mencetak antrean pos-nya SENDIRI.
--     Tidak bisa melihat pos lain atau Induk; tidak bisa membatalkan,
--     mengedit, atau menghapus.
--   - ADMIN (Induk): melihat & mencetak semua pos.
--   - MARKETING / CS: tidak berubah (Induk, hanya kiriman akunnya sendiri).
--
-- POS Buol dan POS Lakea memakai role yang sama ('POS BUOL'), jadi dibedakan
-- dari akunnya: email atau nama yang memuat kata LAKEA = POS LAKEA.
-- =====================================================================

-- 1) Pos milik akun yang sedang login
create or replace function private.app_pos()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.role <> 'POS BUOL' then 'INDUK'
    when concat_ws(' ', p.email, p.nama) ilike '%lakea%' then 'POS LAKEA'
    else 'POS BUOL'
  end
  from public.profiles p where p.id = (select auth.uid());
$$;
revoke all on function private.app_pos() from public, anon;
grant execute on function private.app_pos() to authenticated;

-- 2) Kolom pos di antrean
alter table public.antrean_cetak add column if not exists pos text not null default 'INDUK';
alter table public.antrean_cetak drop constraint if exists antrean_cetak_pos_check;
alter table public.antrean_cetak
  add constraint antrean_cetak_pos_check check (pos in ('INDUK', 'POS BUOL', 'POS LAKEA'));
create index if not exists antrean_cetak_pos_status on public.antrean_cetak (pos, status, waktu_masuk);

-- 3) Penjaga isi antrean (menggantikan versi file 12; aturan Marketing/CS sama)
create or replace function private.batasi_antrean_staf()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := coalesce((select private.app_role()), '');
begin
  if v_role not in ('MARKETING', 'CS', 'POS BUOL') then
    return new; -- ADMIN, peran lain, & proses server (tanpa login): aturan biasa
  end if;

  if tg_op = 'INSERT' then
    -- Kiriman baru selalu mulai bersih; jam masuk & pos dari server (tidak bisa dipalsukan)
    new.pos := private.app_pos();
    new.status := 'ANTRI';
    new.waktu_masuk := now();
    new.waktu_selesai := null;
    new.dicetak_oleh := null;
    return new;
  end if;

  -- Pembatalan otomatis oleh aplikasi untuk kiriman SENDIRI yang gagal terunggah
  if old.status = 'ANTRI' and new.status = 'BATAL' and old.user_id = (select auth.uid())
     and old.waktu_masuk > now() - interval '15 minutes' then
    new := old;
    new.status := 'BATAL';
    return new;
  end if;

  -- POS mencetak antrean pos-nya: hanya menandai SELESAI, isi lain tidak berubah
  if v_role = 'POS BUOL' and old.pos = private.app_pos()
     and old.status in ('ANTRI', 'PROSES') and new.status = 'SELESAI' then
    new := old;
    new.status := 'SELESAI';
    new.waktu_selesai := now();
    new.dicetak_oleh := (select auth.uid());
    return new;
  end if;

  if v_role = 'POS BUOL' then
    raise exception 'Akun POS tidak boleh mengubah atau membatalkan antrean. Hubungi ADMIN Induk.' using errcode = '42501';
  end if;
  raise exception 'Akun Marketing/CS tidak boleh mengubah atau membatalkan antrean. Hubungi ADMIN.' using errcode = '42501';
end;
$$;
revoke all on function private.batasi_antrean_staf() from public, anon, authenticated;

-- 4) Hak akses (menghapus antrean & foto tetap hanya ADMIN, tidak diubah di sini)
drop policy if exists "kategori: baca staf" on public.kategori_cetak;
create policy "kategori: baca staf" on public.kategori_cetak for select to authenticated
  using ((select private.app_role()) in ('ADMIN', 'MARKETING', 'CS', 'POS BUOL'));

drop policy if exists "antrean: buat sendiri" on public.antrean_cetak;
create policy "antrean: buat sendiri" on public.antrean_cetak for insert to authenticated
  with check (
    (select private.app_role()) in ('ADMIN', 'MARKETING', 'CS', 'POS BUOL')
    and user_id = (select auth.uid())
  );

drop policy if exists "antrean: baca" on public.antrean_cetak;
create policy "antrean: baca" on public.antrean_cetak for select to authenticated
  using (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()))
    or ((select private.app_role()) = 'POS BUOL' and pos = (select private.app_pos()))
  );

drop policy if exists "antrean: ubah" on public.antrean_cetak;
create policy "antrean: ubah" on public.antrean_cetak for update to authenticated
  using (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()) and status = 'ANTRI')
    or ((select private.app_role()) = 'POS BUOL' and pos = (select private.app_pos()) and status in ('ANTRI', 'PROSES'))
  )
  with check (
    (select private.app_role()) = 'ADMIN'
    or ((select private.app_role()) in ('MARKETING', 'CS') and user_id = (select auth.uid()))
    or ((select private.app_role()) = 'POS BUOL' and pos = (select private.app_pos()))
  );

drop policy if exists "berkas: baca" on public.antrean_files;
create policy "berkas: baca" on public.antrean_files for select to authenticated
  using (exists (
    select 1 from public.antrean_cetak a
    where a.id = antrean_id
      and ((select private.app_role()) = 'ADMIN'
           or ((select private.app_role()) in ('MARKETING', 'CS') and a.user_id = (select auth.uid()))
           or ((select private.app_role()) = 'POS BUOL' and a.pos = (select private.app_pos())))
  ));

drop policy if exists "berkas: tambah" on public.antrean_files;
create policy "berkas: tambah" on public.antrean_files for insert to authenticated
  with check (exists (
    select 1 from public.antrean_cetak a
    where a.id = antrean_id
      and ((select private.app_role()) = 'ADMIN'
           or ((select private.app_role()) in ('MARKETING', 'CS', 'POS BUOL') and a.user_id = (select auth.uid()) and a.status = 'ANTRI'))
  ));

notify pgrst, 'reload schema';

-- Pemeriksaan (hanya membaca): akun POS beserta pos-nya, dan jumlah antrean per pos.
-- Pastikan akun Lakea tertulis "POS LAKEA" dan akun Buol "POS BUOL".
select 'akun: ' || p.email as keterangan,
       case when concat_ws(' ', p.email, p.nama) ilike '%lakea%' then 'POS LAKEA' else 'POS BUOL' end as pos
from public.profiles p where p.role = 'POS BUOL'
union all
select 'antrean: ' || count(*) || ' baris', pos from public.antrean_cetak group by pos;
