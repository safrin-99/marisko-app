# Modul Payroll — rancangan

Disetujui pemilik pada 24 Desember 2026. Khusus ADMIN.

## Tujuan
Menggantikan dua buku kerja Excel (absen + slip gaji) yang sekarang disalin tangan, dengan
file sidik jari sebagai sumber absen dan slip gaji sebagai angka awal master.

Yang dihindari: angka gaji yang berubah diam-diam, potongan yang ditebak aplikasi, dan nama/gaji
karyawan yang ikut masuk ke repositori.

## Pendekatan
1. **Simpan jam mentah + koreksi, hitung saat ditampilkan** (dipilih). Unggah ulang tidak menghapus
   koreksi, dan aturan bisa diperiksa dari jam aslinya.
2. Simpan kode hasil (L, C, …) saja. Lebih sederhana, tetapi asal angkanya hilang.
3. Meniru Excel dengan ketik kode manual. Tidak menghemat pekerjaan.

## Tahap
- **Tahap 1 (SQL 18):** Master Gaji, Absensi, Rekap Absen.
- **Tahap 2 (SQL 19):** Lembur, Rekap Cuti, Gaji Bulanan (dikunci setelah final), Slip Gaji PDF.

## Aturan absen (cocok 98% dengan rekap manual Januari 2026)
| Sesi | Jam yang dipakai | Telat (L) | Potongan |
|---|---|---|---|
| Pagi | sidik jari pertama sebelum 12:00 | lewat 08:15 | 10.000 |
| Siang | sidik jari pertama 12:30–15:29 | lewat 13:30 | 5.000 |
| Sore | sidik jari terakhir mulai 15:30 | sebelum 17:00 | 10.000 |

- Izin (I) = dasar / 30 (selalu 30, sesuai Excel dealer); izin setengah hari (IS) = separuhnya.
- Alpa (A) = 10% dasar; alpa setengah hari (AS) = 5%.
- S, C, CML, PD, IJK tidak dipotong. Cuti (C) mengurangi jatah 12 hari per tahun.
- Dasar potongan = gaji pokok, bisa diganti per bulan (CS yang tidak target memakai insentif).
- Libur: Minggu, dan hari tanpa sidik jari dari siapa pun. Bisa diubah per tanggal.
- Toleransi: satu sesi pada satu tanggal dianggap hadir untuk semua yang masuk hari itu.
- Jam kosong **tidak ditebak**: ditandai "?" sampai admin memutuskan, dan belum dipotong.
- Cuti disetujui jenis TAHUNAN → C, MELAHIRKAN → CML. Jenis lain hanya ditampilkan sebagai petunjuk.
- Satu nomor ID bisa milik orang berbeda di mesin Pos dan Induk, jadi pasangannya per mesin.

## Aturan gaji (tahap 2)
- Lembur = lama x tarif per jam (bawaan 20.000, bisa diubah per lembur). Punya dua waktu: tanggal kerjanya
  dan bulan gaji tempat dibayarnya, karena lembur 31 Desember dibayar di gaji Januari.
  Satu lembur per orang per tanggal, supaya tidak terbayar dua kali.
- Gaji Bulanan: gaji pokok & BPJS dari master, lembur dari menu Lembur, izin/alpa/telat dari Rekap Absen.
  Kolom kosong = angka otomatis; isian admin (termasuk 0) menimpanya. Perlu untuk marketing dan CS yang
  kena potongan telat tetapi tidak ada di mesin.
- Kunci menyimpan salinan angka. Setelah itu lembur dan isian bulan itu ditolak database, dan slip dicetak
  dari salinan. Membuka kunci tidak menghapus salinan lama.
- Cuti: C di rekap + cuti TAHUNAN yang disetujui, tanpa Minggu dan libur. Jatah bawaan 12 hari untuk karyawan
  tetap dan 0 untuk kontrak (di rekap Excel hanya karyawan tetap yang punya jatah); bisa diubah per orang per tahun.
- Nilai sisa cuti = gaji pokok / 30 x sisa. Hanya ditampilkan, tidak masuk gaji otomatis.

## Belum pasti
- Cashbon di slip contoh semuanya kelipatan 110.000 (mungkin ada tambahan 10%). Aplikasi tidak menghitungnya;
  angkanya diisi manual.
Format file yang langsung diunduh dari mesin belum pernah dilihat (contoh yang ada sudah disalin
ke satu buku kerja). Pembaca mencari label "ID:" dan "Nama:", tidak bergantung pada nomor kolom.
