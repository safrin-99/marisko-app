-- 14: Kunci alamat foto Print Station ke antreannya sendiri.
-- Aman diulang. Tidak menghapus atau mengubah data.
--
-- Celah yang ditutup: akun Marketing/CS boleh menambah baris foto ke antreannya
-- sendiri. Tanpa aturan ini, baris itu bisa diisi alamat foto milik antrean lain,
-- lalu foto tersebut bisa dibuka lewat Worker (Worker hanya memeriksa "boleh
-- melihat baris dengan alamat ini"). Alamat yang dibuat Worker selalu berbentuk
-- "<id antrean>/<urutan>-<acak>.<ext>", jadi aturan di bawah tidak mengganggu
-- unggahan biasa.
--
-- NOT VALID = baris lama tidak diperiksa ulang (semuanya memang sudah sesuai,
-- karena alamatnya dibuat Worker), aturan berlaku untuk baris baru.

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'antrean_files_alamat_milik_antrean'
      and conrelid = 'public.antrean_files'::regclass
  ) then
    alter table public.antrean_files
      add constraint antrean_files_alamat_milik_antrean
      check (left(storage_path, length(antrean_id::text) + 1) = antrean_id::text || '/')
      not valid;
  end if;
end
$$;

-- Pemeriksaan (hanya membaca): jumlah baris lama yang TIDAK sesuai — harus 0.
select count(*) as baris_tidak_sesuai
from public.antrean_files
where left(storage_path, length(antrean_id::text) + 1) <> antrean_id::text || '/';
