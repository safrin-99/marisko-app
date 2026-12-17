# Memori Proyek — Marisko App

Preferensi tetap dari pemilik (berlaku untuk semua sesi):

## Alur kerja otomatis
- **Commit otomatis** — langsung commit perubahan tanpa minta izin tiap kali.
- **Buat PR otomatis** — langsung buka pull request tanpa minta izin tiap kali.
- **Merge otomatis** — langsung merge ke `main` tanpa minta izin tiap kali.

Sebelum merge otomatis, tetap pastikan gerbang keamanan ini (bukan untuk minta izin, hanya verifikasi):
- Uji (test) lulus, lint tidak di atas baseline, build preview Vercel sukses, `main` tidak berubah di tengah jalan.
- **Tunda merge** bila perubahan bergantung pada setup yang belum dipasang (SQL Supabase / Cloudflare R2 / Worker) — supaya produksi tidak rusak. Jelaskan apa yang ditunggu.
- Tetap **minta izin** sebelum tindakan tak bisa dibatalkan: hapus data produksi, force-push ke `main`, atau mengubah aturan akses produksi.

## Bahasa
- **Selalu menjelaskan dalam Bahasa Indonesia.**

## Cabang kerja
- Kembangkan di cabang `claude/peaceful-archimedes-h81j8j` (atau cabang `claude/...` yang ditetapkan sesi). Jangan push ke cabang lain tanpa izin.
