# Penjaga Berkas R2 (Cloudflare Worker)

Pintu aman antara aplikasi Marisko dan bucket R2 privat `marisko-berkas`.
Browser tidak pernah menyentuh R2 langsung; semua lewat Worker ini, dan Worker
menanyakan izin ke Supabase (RLS) sebelum menyimpan/menyajikan berkas.

File:
- `berkas-gateway.js` — kode Worker.
- `wrangler.toml` — konfigurasi (binding R2 + variabel).

## Cara deploy LEWAT DASHBOARD (tanpa CLI)

1. Cloudflare → menu kiri **Compute** → **Workers & Pages** → **Create** →
   **Create Worker**. Beri nama `marisko-berkas-gateway` → **Deploy** (kode
   contoh bawaan dulu).
2. Buka Worker itu → **Edit code**. Hapus semua, tempel isi `berkas-gateway.js`,
   lalu **Deploy**.
3. Worker → **Settings** → **Bindings** → **Add** → **R2 bucket**:
   - Variable name: `BERKAS`
   - Bucket: `marisko-berkas`
4. Masih di **Settings** → **Variables and Secrets**, tambah:
   - `SUPABASE_URL` = `https://ygqdpsmifqnmjfhircry.supabase.co`
   - `SUPABASE_ANON_KEY` = anon key (salin dari `src/lib/supabase.js`, baris
     `supabaseAnonKey`). Ini kunci PUBLIK, bukan service role — jangan pakai
     service role.
   - `ALLOWED_ORIGINS` = alamat aplikasi Marisko, dipisah koma. Contoh:
     `https://<domain-produksi-marisko>,http://localhost:5173`
5. **Deploy** lagi agar binding & variabel aktif. Catat URL Worker-nya
   (mis. `https://marisko-berkas-gateway.<subdomain>.workers.dev`) dan kirim ke
   saya — aplikasi akan memanggil URL itu.

## Cara deploy LEWAT CLI (alternatif)

```bash
cd cloudflare-worker
npx wrangler deploy
npx wrangler secret put SUPABASE_ANON_KEY   # tempel anon key saat diminta
# ALLOWED_ORIGINS bisa diisi di [vars] wrangler.toml atau lewat dashboard
```

## Uji dulu dengan berkas PALSU sebelum dipakai sungguhan

Keamanan berkas KTP/KK bergantung pada Worker + RLS ini, jadi uji dulu:
1. Jalankan `supabase/08_print_station.sql` di Supabase.
2. Buat akun uji peran MARKETING.
3. Lewat aplikasi (setelah layar unggah selesai dibuat) atau alat seperti
   `curl`, coba: unggah foto contoh → buka sebagai ADMIN (boleh) → buka sebagai
   KARYAWAN atau tanpa login (harus DITOLAK 403).
4. Pastikan yang ditolak memang tidak bisa membuka berkas.

## Catatan keamanan

- Worker tidak menyimpan kunci rahasia. Anon key bersifat publik; keputusan
  akses dibuat oleh RLS Supabase memakai token login pengguna.
- Bucket harus tetap **privat** (Public Access: Disabled). Jangan hubungkan ke
  domain publik.
- Nama objek diacak dan tidak memakai NIK/nama konsumen.
