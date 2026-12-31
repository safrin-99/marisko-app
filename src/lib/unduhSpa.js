import { supabase } from './supabase';
import { daftarTanggal } from './absensi';
import { sudahKeluar } from './karyawan';
import { ambilSemua, labelBulan, muatKaryawan, muatLokasiSales, muatTarget } from './payroll';
import { XLSX, unduhBerkas } from './unduh';

// Ekspor Data SPA satu bulan kalender, sama dengan Laporan Penjualan. Mengembalikan jumlah unit; 0 berarti tidak ada yang diunduh.
export async function unduhSpa(bulan) {
  const tgl = daftarTanggal(bulan), awal = tgl[0], akhir = tgl.at(-1);
  const baris = await ambilSemua(() => supabase.from('spa_penjualan').select('*').gte('tanggal_bastk', awal).lte('tanggal_bastk', akhir).order('id'));
  if (!baris.length) return 0;
  const [semuaSales, target, karyawan] = await Promise.all([
    ambilSemua(() => supabase.from('penjualan_sales').select('nama, karyawan_id, bagian, target').order('nama')),
    muatTarget(bulan),
    muatKaryawan(),
  ]);
  // Yang sudah keluar dan tidak menjual bulan ini tidak perlu tampil dengan angka nol
  const keluar = new Set(karyawan.filter((k) => sudahKeluar(k, awal)).map((k) => k.id)), ada = new Set(baris.map((r) => r.nama_sales));
  const sales = semuaSales.filter((s) => ada.has(s.nama) || !keluar.has(s.karyawan_id));
  const [lokasiSales, { default: JSZip }, { buatSpa }, templat] = await Promise.all([
    muatLokasiSales(sales.filter((s) => !ada.has(s.nama))), import('jszip'), import('./spaExcel'),
    fetch('/templat-spa.xlsx').then((r) => { if (!r.ok) throw new Error('Templat tidak ada'); return r.arrayBuffer(); }),
  ]);
  const isi = await buatSpa(JSZip, templat, { baris, sales, bulan, lokasiSales, target: Object.fromEntries(target.map((x) => [x.kategori, x.target])) });
  unduhBerkas(new Blob([isi], { type: XLSX }), `Data Penjualan ${labelBulan(bulan)}.xlsx`);
  return baris.length;
}
