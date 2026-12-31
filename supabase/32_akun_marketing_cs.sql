-- =====================================================================
-- 32 — Akun Marketing & CS: slip gaji, penjualan sendiri, dan peringkat
-- =====================================================================
--   * admin_buat_akun_karyawan() : ADMIN membuat akun Marketing/CS dari Data Karyawan dan langsung menghubungkannya
--   * ganti_sandi_saya()         : pemilik akun mengganti kata sandinya sendiri (wajib saat pertama masuk)
--   * slip_saya()                : slip gaji milik akun yang login, hanya dari bulan yang sudah dikunci
--   * penjualan_saya()           : penjualan milik akun yang login, dan peringkat berisi panggilan dan jumlah unit saja
--   * notifikasi_saya()          : ditambah kabar "slip gaji sudah bisa dilihat"
-- Tabel gaji, penjualan, dan karyawan TETAP hanya untuk ADMIN. Akun Marketing/CS hanya mendapat hasil fungsi di atas, yang
-- mengenali orangnya dari akun yang login, jadi tidak bisa meminta data orang lain. Data konsumen tidak pernah dikirim.
-- Syarat: SQL 17, 19, 21, 26, 28, dan 30 sudah dipasang. Tidak mengubah atau menghapus data. Aman dijalankan ulang.
-- =====================================================================
begin;

-- 1) Buat akun dari Data Karyawan. Hasil: nama pengguna untuk masuk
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
  v_role := case when v_k.jabatan ~* 'marketing' then 'MARKETING' when v_k.jabatan ~* '(counter sales|\mcs\M)' then 'CS' end;
  if v_role is null then raise exception 'Hanya untuk jabatan Marketing dan CS' using errcode = '22023'; end if;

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

-- 2) Ganti kata sandi sendiri. Sandi lama wajib benar, supaya HP yang tertinggal terbuka tidak bisa dipakai merebut akun
create or replace function public.ganti_sandi_saya(p_lama text, p_baru text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid := auth.uid(); v_hash text;
begin
  select encrypted_password into v_hash from auth.users where id = v_id;
  if v_hash is null then raise exception 'Akun tidak ditemukan' using errcode = '42501'; end if;
  if p_lama is null or extensions.crypt(p_lama, v_hash) <> v_hash then raise exception 'SANDI_LAMA_SALAH' using errcode = '22023'; end if;
  perform private.cek_password(p_baru);
  if p_baru = p_lama then raise exception 'SANDI_SAMA' using errcode = '22023'; end if;
  update auth.users
  set encrypted_password = extensions.crypt(p_baru, extensions.gen_salt('bf', 10)),
      raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'ganti_sandi', updated_at = now()
  where id = v_id;
end;
$$;

-- 3) Slip gaji sendiri. Bulan yang kuncinya dibuka lagi ikut hilang sampai dikunci ulang
create or replace function public.slip_saya()
returns table (bulan date, slip jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select k.bulan, r.isi
  from public.karyawan o
  join public.payroll_kunci k on k.dibuka_pada is null
  cross join lateral jsonb_array_elements(k.rincian) r(isi)
  where o.user_id = (select auth.uid()) and r.isi ->> 'karyawan_id' = o.id::text
  order by k.bulan desc
  limit 24;
$$;

-- 4) Hari terakhir yang dihitung untuk insentif bulan itu, sama dengan lib/periode.js: Desember tanggal 30, bulan lain hari terakhir
create or replace function private.tutup_buku(p_bulan date)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select t.tanggal from public.payroll_tutup t where t.bulan = p_bulan),
                  case when extract(month from p_bulan) = 12 then p_bulan + 29 else (p_bulan + interval '1 month')::date - 1 end);
$$;

-- Penjualan sendiri dan peringkat di bagiannya (Marketing dengan Marketing, CS dengan CS)
create or replace function public.penjualan_saya(p_bulan date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid; v_bagian text; v_target integer; v_bulan date := date_trunc('month', p_bulan)::date;
  v_awal date; v_akhir date; v_baris jsonb; v_teratas jsonb; v_saya jsonb;
begin
  select o.id into v_id from public.karyawan o where o.user_id = (select auth.uid());
  if v_id is null or v_bulan is null then return jsonb_build_object('terhubung', false); end if;
  v_awal := private.tutup_buku((v_bulan - interval '1 month')::date) + 1;
  v_akhir := private.tutup_buku(v_bulan);
  select s.bagian, s.target into v_bagian, v_target from public.penjualan_sales s where s.karyawan_id = v_id order by s.target desc, s.nama limit 1;

  -- Tanpa nama pembeli, nomor HP, alamat, dan harga
  select coalesce(jsonb_agg(jsonb_build_object('tanggal', p.tanggal_bastk, 'leasing', p.leasing, 'jenis_motor', p.jenis_motor, 'kecamatan', p.kecamatan, 'unit', coalesce(p.unit, 1)) order by p.tanggal_bastk, p.id), '[]'::jsonb)
  into v_baris
  from public.spa_penjualan p
  join public.penjualan_sales s on s.nama = upper(btrim(regexp_replace(p.nama_sales, '\s+', ' ', 'g')))
  where s.karyawan_id = v_id and p.tanggal_bastk between v_awal and v_akhir;

  with jual as (
    select upper(btrim(regexp_replace(p.nama_sales, '\s+', ' ', 'g'))) as nama, sum(coalesce(p.unit, 1)) as unit
    from public.spa_penjualan p where p.tanggal_bastk between v_awal and v_akhir group by 1
  ), orang as (
    -- Dua panggilan milik satu karyawan dijumlahkan
    select coalesce(s.karyawan_id::text, s.nama) as kunci, (array_agg(s.nama order by coalesce(j.unit, 0) desc, s.nama))[1] as nama, sum(coalesce(j.unit, 0))::integer as unit
    from public.penjualan_sales s
    left join jual j on j.nama = s.nama
    left join public.karyawan k on k.id = s.karyawan_id
    where s.bagian = v_bagian and v_bagian in ('MARKETING', 'CS') and (k.tanggal_keluar is null or k.tanggal_keluar >= v_awal)
    group by 1
  ), urut as (
    select o.*, rank() over (order by o.unit desc) as posisi, count(*) over () as dari from orang o
  )
  select
    (select coalesce(jsonb_agg(jsonb_build_object('posisi', u.posisi, 'nama', u.nama, 'unit', u.unit, 'saya', u.kunci = v_id::text) order by u.posisi, u.nama), '[]'::jsonb)
     from (select * from urut where unit > 0 order by posisi, nama limit 5) u),
    (select jsonb_build_object('posisi', s.posisi, 'dari', s.dari, 'unit', s.unit, 'atas', (select min(a.unit) from urut a where a.unit > s.unit)) from urut s where s.kunci = v_id::text)
  into v_teratas, v_saya;

  return jsonb_build_object('terhubung', true, 'bagian', v_bagian, 'target', coalesce(v_target, 0), 'dari', v_awal, 'sampai', v_akhir,
    'baris', v_baris, 'teratas', v_teratas, 'saya', v_saya);
end;
$$;

-- 5) Notifikasi: isi lama sama dengan SQL 17, ditambah slip gaji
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
    union all
    select 'slip-' || k.id, 'slip'::text, 'SIAP'::text, o.nama, null::bigint, null::text, k.bulan, null::date, k.dikunci_pada
    from public.karyawan o
    join public.payroll_kunci k on k.dibuka_pada is null and k.dikunci_pada > now() - interval '30 days'
    where o.user_id = (select auth.uid())
      and exists (select 1 from jsonb_array_elements(k.rincian) r(isi) where r.isi ->> 'karyawan_id' = o.id::text)
  ) n (id, jenis, status, nama, nomor, kategori, tgl_mulai, tgl_selesai, waktu)
  order by n.waktu desc
  limit 20;
$$;

revoke all on function private.tutup_buku(date) from public, anon, authenticated;
revoke all on function public.admin_buat_akun_karyawan(uuid, text), public.ganti_sandi_saya(text, text), public.slip_saya(), public.penjualan_saya(date), public.notifikasi_saya() from public, anon;
grant execute on function public.admin_buat_akun_karyawan(uuid, text), public.ganti_sandi_saya(text, text), public.slip_saya(), public.penjualan_saya(date), public.notifikasi_saya() to authenticated;
commit;

notify pgrst, 'reload schema';
