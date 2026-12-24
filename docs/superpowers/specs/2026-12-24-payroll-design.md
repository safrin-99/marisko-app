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
- **Tahap 2:** Lembur, Rekap Cuti, Gaji Bulanan (dikunci setelah dibayar), Slip Gaji PDF.

## Aturan absen (cocok 98% dengan rekap manual Januari 2026)
| Sesi | Jam yang dipakai | Telat (L) | Potongan |
|---|---|---|---|
| Pagi | sidik jari pertama sebelum 12:00 | lewat 08:15 | 10.000 |
| Siang | sidik jari pertama 12:30–15:29 | lewat 13:30 | 5.000 |
| Sore | sidik jari terakhir mulai 15:30 | sebelum 17:00 | 10.000 |

- Izin (I) = dasar / jumlah hari bulan itu; izin setengah hari (IS) = separuhnya.
- Alpa (A) = 10% dasar; alpa setengah hari (AS) = 5%.
- S, C, CML, PD, IJK tidak dipotong. Cuti (C) mengurangi jatah 12 hari per tahun.
- Dasar potongan = gaji pokok, bisa diganti per bulan (CS yang tidak target memakai insentif).
- Libur: Minggu, dan hari tanpa sidik jari dari siapa pun. Bisa diubah per tanggal.
- Toleransi: satu sesi pada satu tanggal dianggap hadir untuk semua yang masuk hari itu.
- Jam kosong **tidak ditebak**: ditandai "?" sampai admin memutuskan, dan belum dipotong.
- Cuti disetujui jenis TAHUNAN → C, MELAHIRKAN → CML. Jenis lain hanya ditampilkan sebagai petunjuk.
- Satu nomor ID bisa milik orang berbeda di mesin Pos dan Induk, jadi pasangannya per mesin.

## Belum pasti
Format file yang langsung diunduh dari mesin belum pernah dilihat (contoh yang ada sudah disalin
ke satu buku kerja). Pembaca mencari label "ID:" dan "Nama:", tidak bergantung pada nomor kolom.
