import { daftarTanggal } from './absensi.js';

// SAKTI: Dealer menutup buku Desember di tanggal 30. Absen sesudahnya tidak ikut gaji Desember, dan penjualan sesudahnya
// masuk insentif Januari. Bulan lain ditutup di hari terakhirnya. Tanggal lain disimpan per bulan di payroll_tutup (SQL 28).
export const tutupBawaan = (bulan) => (bulan.endsWith('-12') ? `${bulan}-30` : daftarTanggal(bulan).at(-1));

const geserHari = (tanggal, n) => { const d = new Date(`${tanggal}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// atur: { 'YYYY-MM': tanggal tutup }. jualAwal = sehari setelah tutup buku bulan sebelumnya, jadi tidak ada penjualan yang terlewat atau terhitung dua kali
export function periodeBulan(bulan, atur = {}) {
  const tutupBulan = (b) => atur[b] || tutupBawaan(b), lalu = geserHari(`${bulan}-01`, -1).slice(0, 7);
  return { bulan, tutup: tutupBulan(bulan), jualAwal: geserHari(tutupBulan(lalu), 1), diubah: Boolean(atur[bulan]) };
}

// Bulan yang sedang berjalan untuk insentif: setelah tutup buku, penjualan sudah masuk bulan berikutnya
export function bulanBerjalan(hariIni, atur = {}) {
  const bulan = hariIni.slice(0, 7);
  return hariIni > periodeBulan(bulan, atur).tutup ? geserHari(`${bulan}-28`, 4).slice(0, 7) : bulan;
}
