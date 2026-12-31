import { labelBulan, muatLaporan } from './payroll';
import { XLSX, unduhBerkas } from './unduh';

// Laporan bulanan untuk atasan: Rekap Absen, Lembur, Rekap Cuti, dan List gaji dalam satu file Excel
export async function unduhLaporan(bulan) {
  const [{ default: ExcelJS }, { buatLaporan }, data] = await Promise.all([import('exceljs'), import('./laporanExcel'), muatLaporan(bulan)]);
  const buku = buatLaporan(ExcelJS, { data, bulan, judul: labelBulan(bulan).toUpperCase() });
  unduhBerkas(new Blob([await buku.xlsx.writeBuffer()], { type: XLSX }), `Laporan Absen dan Gaji ${labelBulan(bulan)}.xlsx`);
}
