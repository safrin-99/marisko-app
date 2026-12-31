-- =====================================================================
-- 27 — Status karyawan: tetap / kontrak dan tanggal keluar
-- =====================================================================
--   * karyawan.status_kerja   : TETAP atau KONTRAK. Kosong = belum ditentukan.
--   * karyawan.tanggal_keluar : hari kerja terakhir. Sesudahnya karyawan pindah ke tabel Tidak Aktif dan tidak ikut
--                               absen maupun gaji. Bulan terakhirnya tetap dihitung sampai tanggal itu.
-- Mulai file ini kedua keterangan itu hanya diatur di Data Karyawan. Kolom status_kerja dan aktif di payroll_master
-- tidak dipakai lagi, dan sengaja belum dihapus supaya aplikasi versi lama tetap jalan selama pergantian.
-- Syarat: SQL 25 sudah dipasang. Hanya ADMIN yang bisa mengubah (aturan tabel karyawan). Aman dijalankan ulang.
-- =====================================================================

alter table public.karyawan add column if not exists status_kerja text check (status_kerja in ('TETAP', 'KONTRAK'));
alter table public.karyawan add column if not exists tanggal_keluar date;
alter table public.karyawan drop constraint if exists karyawan_keluar_setelah_masuk;
alter table public.karyawan add constraint karyawan_keluar_setelah_masuk check (tanggal_keluar >= tanggal_masuk);

-- Status yang sudah terisi di Master Gaji dibawa ke sini (tidak menimpa yang sudah ada)
update public.karyawan k set status_kerja = m.status_kerja
from public.payroll_master m where m.karyawan_id = k.id and k.status_kerja is null;

-- Impor slip gaji: status hanya mengisi yang masih kosong, supaya slip lama tidak mengubah status yang sudah diatur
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
    update public.karyawan set status_kerja = b ->> 'status_kerja' where id = v_id and status_kerja is null;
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
