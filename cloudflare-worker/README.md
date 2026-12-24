# Penjaga Berkas R2 (Cloudflare Worker)

Pintu aman antara aplikasi Marisko dan bucket R2 privat `marisko-berkas`.
Browser tidak pernah menyentuh R2 langsung; semua lewat Worker ini, dan Worker
menanyakan izin ke Supabase (RLS) sebelum menyimpan/menyajikan berkas.

File:
- `berkas-gateway.js` — kode Worker.
- `wrangler.toml` — konfigurasi (binding R2 + variabel).

Akun Cloudflare: subdomain `bountyhub99.workers.dev`, jadi URL Worker nanti:
`https://marisko-berkas-gateway.bountyhub99.workers.dev`

---

## Cara A — Dari komputermu (paling mudah, tanpa berbagi token)

Project ini sudah ada di komputermu. Buka terminal di folder project:

```bash
cd cloudflare-worker
npx wrangler login      # buka browser, login Cloudflare (tidak ada token yang dibagikan)
npx wrangler deploy     # deploy Worker + binding R2 (dari wrangler.toml)
npx wrangler secret put SUPABASE_ANON_KEY   # tempel anon key saat diminta
```

Lalu set origin aplikasi (sekali): buka `wrangler.toml`, hapus tanda `#` pada
baris `ALLOWED_ORIGINS` dan isi alamat Marisko-mu, mis.
`ALLOWED_ORIGINS = "https://<domain-produksi-marisko>,http://localhost:5173"`,
lalu `npx wrangler deploy` sekali lagi.

Anon key disalin dari `src/lib/supabase.js` (baris `supabaseAnonKey`). Itu kunci
PUBLIK, bukan service role.

---

## Cara B — Lewat dashboard Cloudflare (tanpa terminal)

UI Cloudflare terbaru:

1. **Compute → Workers & Pages → Create application** → pada menu yang muncul,
   pilih **Start with Hello World!** (bukan "From Git" / "Upload static files").
2. Beri nama `marisko-berkas-gateway` → **Deploy** (kode contoh bawaan dulu).
3. Buka Worker itu → **Edit code** (atau **</> Edit**). Hapus semua, tempel isi
   `berkas-gateway.js`, lalu **Deploy**.
4. Worker → **Settings** → **Bindings** → **Add binding** → **R2 bucket**:
   - Variable name: `BERKAS`
   - R2 bucket: `marisko-berkas`
5. Masih di **Settings** → **Variables and Secrets** → tambah tiga:
   - `SUPABASE_URL` = `https://ygqdpsmifqnmjfhircry.supabase.co`
   - `SUPABASE_ANON_KEY` = anon key (salin dari `src/lib/supabase.js`). Kunci
     PUBLIK, bukan service role.
   - `ALLOWED_ORIGINS` = alamat Marisko, dipisah koma, mis.
     `https://<domain-produksi-marisko>,http://localhost:5173`
6. **Deploy** lagi agar binding & variabel aktif.

---

## Menguji di pratinjau Vercel (sebelum fitur masuk ke produksi)

Worker hanya menerima panggilan dari alamat yang tercantum di `ALLOWED_ORIGINS`.
Alamat pratinjau Vercel berbeda dari produksi, jadi tambahkan alamat pratinjau
cabang itu ke `ALLOWED_ORIGINS` (dipisah koma) selama pengujian, mis.:
`https://marisko-app.vercel.app,http://localhost:5173,https://marisko-app-git-<nama-cabang>-safrin-99s-projects.vercel.app`
Alamat tepatnya diberikan Claude saat ada pratinjau yang siap diuji.

## Setelah deploy

Kirim ke saya **URL Worker**-nya
(`https://marisko-berkas-gateway.bountyhub99.workers.dev`). Aplikasi akan
memanggil URL itu untuk unggah/lihat berkas.

## Uji dulu dengan berkas PALSU sebelum dipakai sungguhan

Keamanan berkas KTP/KK bergantung pada Worker + RLS ini, jadi uji dulu:
1. Jalankan `supabase/08_print_station.sql` di Supabase.
2. Buat akun uji peran MARKETING.
3. Setelah layar unggah selesai dibuat: unggah foto contoh sebagai MARKETING →
   buka sebagai ADMIN (boleh) → buka sebagai KARYAWAN atau tanpa login (harus
   DITOLAK 403).

## Kalau muncul galat saat menguji

- **Tes token palsu memberi 500 / "Kesalahan server penjaga berkas."** → variabel
  **`SUPABASE_URL`** belum benar: hilang, salah nama, atau **tanpa awalan `https://`**.
  Isi persis `https://ygqdpsmifqnmjfhircry.supabase.co` lalu **Deploy** ulang.
  (Versi Worker terbaru akan menjawab 503 dengan pesan jelas bila variabel belum lengkap.)
- **Token palsu memberi 403** → konfigurasi sudah benar (token ditolak Supabase, sesuai harapan).
- **Galat CORS di browser** → alamat yang kamu buka belum ada di `ALLOWED_ORIGINS`.

Uji cepat tanpa browser (ganti URL Worker bila beda):
`curl -i -H "Authorization: Bearer palsu" "https://marisko-berkas-gateway.bountyhub99.workers.dev/file?key=tes"`
→ harus **403** (bukan 500).

## Catatan keamanan

- Worker tidak menyimpan kunci rahasia. Anon key bersifat publik; keputusan
  akses dibuat oleh RLS Supabase memakai token login pengguna.
- Bucket harus tetap **privat** (Public Access: Disabled).
- Nama objek diacak dan tidak memakai NIK/nama konsumen.
