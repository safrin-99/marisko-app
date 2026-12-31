-- =====================================================================
-- 33 — Kepala Pos & Koordinator memantau penjualan timnya
-- =====================================================================
--   * Peran baru KEPALA POS. Peran ini tidak mendapat akses ke tabel mana pun: semua aturan akses yang ada memakai daftar izin.
--   * Yang dipantau ditentukan dari JABATAN di Data Karyawan, jadi mengubah jabatan langsung mengubah yang bisa dilihat:
--       KEPALA POS <NAMA>       : semua penjualan pos itu (KEPALA POS BUOL = BASTK POS BUOL)
--       KOORDINATOR MARKETING   : penjualan Marketing Dealer Induk
--       KOORDINATOR CS          : penjualan CS Dealer Induk
--   * penjualan_tim() mengirim nama pembeli (untuk "Penjualan terbaru"), tetapi tidak NIK, nomor HP, alamat, atau nomor rangka.
-- Syarat: SQL 32 sudah dipasang. Tidak mengubah atau menghapus data. Aman dijalankan ulang.
-- =====================================================================
begin;

-- 1) Peran KEPALA POS
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('ADMIN', 'POS BUOL', 'KEUANGAN', 'KARYAWAN', 'MARKETING', 'CS', 'KEPALA POS'));

-- Daftar peran di kedua fungsi akun (SQL 26) ditambah satu; isi lainnya dibiarkan persis sama
do $$
declare f regprocedure; d text;
begin
  foreach f in array array['public.admin_atur_akun(uuid, text, text)'::regprocedure, 'public.admin_buat_akun(text, text, text, text)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position('KEPALA POS' in d) > 0 then continue; end if;
    if position('''MARKETING'', ''CS'')' in d) = 0 then raise exception 'Daftar peran di % tidak dikenali', f; end if;
    execute replace(d, '''MARKETING'', ''CS'')', '''MARKETING'', ''CS'', ''KEPALA POS'')');
  end loop;
end $$;

-- 2) Pembuatan akun dari Data Karyawan juga untuk Kepala Pos (isi lain sama dengan SQL 32)
create or replace function public.admin_buat_akun_karyawan(p_karyawan uuid, p_password text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_k public.karyawan%rowtype;
  v_role text; v_dasar text; v_pengguna text; v_id uuid; v_no integer := 1;
begin
  perform private.wajib_admin();
  select * into v_k from public.karyawan where id = p_karyawan for update;
  if not found then raise exception 'Karyawan tidak ditemukan' using errcode = 'P0002'; end if;
  if v_k.user_id is not null then raise exception 'Karyawan ini sudah punya akun' using errcode = '23505'; end if;
  if v_k.tanggal_keluar < current_date then raise exception 'Karyawan ini sudah keluar' using errcode = '22023'; end if;
  v_role := case when v_k.jabatan ~* '^\s*kepala\s+pos\s+\S' then 'KEPALA POS' when v_k.jabatan ~* 'marketing' then 'MARKETING' when v_k.jabatan ~* '(counter sales|\mcs\M)' then 'CS' end;
  if v_role is null then raise exception 'Hanya untuk jabatan Marketing, CS, dan Kepala Pos' using errcode = '22023'; end if;

  -- Nama pengguna dari panggilan di Data SPA; bila belum ada, dari kata pertama namanya
  select s.nama into v_dasar from public.penjualan_sales s where s.karyawan_id = p_karyawan order by s.target desc, s.nama limit 1;
  v_dasar := lower(regexp_replace(coalesce(v_dasar, split_part(btrim(v_k.nama), ' ', 1)), '[^a-zA-Z0-9]', '', 'g'));
  if length(v_dasar) < 3 then v_dasar := lower(regexp_replace(v_k.nama, '[^a-zA-Z0-9]', '', 'g')); end if;
  v_pengguna := v_dasar;
  while exists (select 1 from auth.users u where lower(u.email) = v_pengguna || '@marisko.internal') loop
    v_no := v_no + 1; v_pengguna := v_dasar || v_no;
  end loop;

  -- .internal tidak pernah menjadi alamat email sungguhan, jadi tidak ada surat yang bisa nyasar ke orang lain
  v_id := public.admin_buat_akun(v_pengguna || '@marisko.internal', p_password, v_k.nama, v_role);
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"ganti_sandi": true}'::jsonb where id = v_id;
  update public.karyawan set user_id = v_id where id = p_karyawan;
  return v_pengguna;
end;
$$;

-- 3) Yang boleh dipantau akun yang login. Kosong = bukan pimpinan
create or replace function public.pantauan_saya()
returns table (kategori text, bagian text)
language sql
stable
security definer
set search_path = ''
as $$
  select x.kategori, x.bagian
  from public.karyawan k
  cross join lateral (select upper(regexp_replace(btrim(k.jabatan), '\s+', ' ', 'g')) as j) t
  cross join lateral (
    select case when t.j ~ '^KEPALA POS \S' then 'BASTK ' || substr(t.j, 8) when t.j ~ '^KOORDINATOR (MARKETING|CS|COUNTER SALES)\M' then 'BASTK INDUK' end as kategori,
           case when t.j ~ '^KOORDINATOR MARKETING\M' then 'MARKETING' when t.j ~ '^KOORDINATOR (CS|COUNTER SALES)\M' then 'CS' end as bagian
  ) x
  where k.user_id = (select auth.uid()) and x.kategori is not null and (k.tanggal_keluar is null or k.tanggal_keluar >= current_date);
$$;

-- 4) Penjualan tim, 13 bulan sampai akhir bulan p_sampai. Bentuknya sama dengan bahan dasbor ADMIN
create or replace function public.penjualan_tim(p_sampai date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_kategori text; v_bagian text; v_awal date; v_akhir date; v_hasil jsonb;
begin
  select p.kategori, p.bagian into v_kategori, v_bagian from public.pantauan_saya() p;
  if v_kategori is null or p_sampai is null then return jsonb_build_object('terhubung', false); end if;
  v_akhir := (date_trunc('month', p_sampai) + interval '1 month')::date - 1;
  v_awal := (date_trunc('month', p_sampai) - interval '12 months')::date;

  with jual as (
    select p.*, upper(btrim(regexp_replace(p.nama_sales, '\s+', ' ', 'g'))) as sales from public.spa_penjualan p
  ), terakhir as (
    -- Tempat kerja sales: lokasi penjualan terakhirnya
    select distinct on (j.sales) j.sales, j.kategori from jual j where j.sales <> '' order by j.sales, j.tanggal_bastk desc, j.id desc
  ), anggota as (
    -- Termasuk yang belum menjual bulan ini, supaya terlihat siapa yang tertinggal
    select s.nama, s.target, s.bagian
    from public.penjualan_sales s
    left join terakhir t on t.sales = s.nama
    left join public.karyawan k on k.id = s.karyawan_id
    where s.bagian in ('MARKETING', 'CS') and (v_bagian is null or s.bagian = v_bagian)
      and coalesce(t.kategori, case when exists (select 1 from public.absensi_mesin m where m.karyawan_id = s.karyawan_id and m.mesin = 'POS') then 'BASTK POS BUOL' end) = v_kategori
      and (k.tanggal_keluar is null or k.tanggal_keluar >= current_date)
  ), baris as (
    select j.* from jual j
    left join public.penjualan_sales s on s.nama = j.sales
    where j.kategori = v_kategori and j.tanggal_bastk between v_awal and v_akhir and (v_bagian is null or s.bagian = v_bagian)
  )
  select jsonb_build_object(
    'terhubung', true, 'kategori', v_kategori, 'bagian', v_bagian,
    'baris', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'kategori', b.kategori, 'tanggal_bastk', b.tanggal_bastk, 'leasing', b.leasing, 'unit', b.unit, 'jenis_motor', b.jenis_motor,
        'warna', b.warna, 'kecamatan', b.kecamatan, 'pekerjaan', b.pekerjaan, 'otr', b.otr, 'dp_stor', b.dp_stor, 'tenor', b.tenor, 'angsuran', b.angsuran, 'nama_sales', b.nama_sales,
        'pemohon', b.pemohon, 'created_at', b.created_at) order by b.id), '[]'::jsonb) from baris b),
    'sales', (select coalesce(jsonb_agg(jsonb_build_object('nama', x.nama, 'target', x.target, 'bagian', x.bagian, 'anggota', x.anggota) order by x.nama), '[]'::jsonb) from (
        select a.nama, a.target, a.bagian, true as anggota from anggota a
        union all
        select s.nama, s.target, s.bagian, false from public.penjualan_sales s where s.nama in (select b.sales from baris b) and s.nama not in (select a.nama from anggota a)) x),
    -- CS tidak punya target tim sendiri, jadi dijumlahkan dari target anggotanya
    'target', case when v_bagian = 'CS' then (select jsonb_build_array(jsonb_build_object('bulan', '2000-01-01', 'kategori', v_kategori, 'target', coalesce(sum(a.target), 0))) from anggota a)
      else (select coalesce(jsonb_agg(jsonb_build_object('bulan', t.bulan, 'kategori', v_kategori, 'target', t.target) order by t.bulan desc), '[]'::jsonb)
            from public.penjualan_target t where t.kategori = case when v_bagian = 'MARKETING' then 'MARKETING INDUK' else v_kategori end) end,
    'tutup', (select coalesce(jsonb_object_agg(to_char(t.bulan, 'YYYY-MM'), t.tanggal), '{}'::jsonb) from public.payroll_tutup t))
  into v_hasil;
  return v_hasil;
end;
$$;

revoke all on function public.admin_buat_akun_karyawan(uuid, text), public.pantauan_saya(), public.penjualan_tim(date) from public, anon;
grant execute on function public.admin_buat_akun_karyawan(uuid, text), public.pantauan_saya(), public.penjualan_tim(date) to authenticated;
commit;

notify pgrst, 'reload schema';
