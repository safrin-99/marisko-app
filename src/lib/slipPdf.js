import { jsPDF } from 'jspdf';
import { PENERIMAAN, POTONGAN } from './gaji';
import { formatRupiah } from './angka';

// Slip gaji mengikuti bentuk slip Excel. Kertas F4 (215 x 330 mm), dua slip per lembar, dipotong di garis putus-putus.
const HALAMAN = [215, 330], TINGGI_SLIP = 165;
const KIRI = 32, LEBAR = 151, KANAN = KIRI + LEBAR, BARIS = 4.6;
const KOP = { nama: 'CV. MARISKO PERKASA', alamat: 'Alamat : Kel. Bugis, Kec. Biau, Kab. Buol, Prov. Sulteng', kota: 'Buol' };

function gambarSlip(doc, slip, bulan, atas) {
  const tengah = KIRI + LEBAR / 2;
  let y = atas;
  const garis = (tebal = 0.2) => { doc.setLineWidth(tebal); doc.line(KIRI, y, KANAN, y); };
  const teks = (isi, x, gaya = 'normal', ukuran = 9, opsi) => { doc.setFont('helvetica', gaya); doc.setFontSize(ukuran); doc.text(isi, x, y - 1.3, opsi); };
  const nilai = (label, angka, gaya = 'normal', warna = [0, 0, 0]) => {
    doc.setTextColor(...warna);
    teks(label, KIRI + 1.5, gaya); teks(':  Rp', KIRI + 78, gaya); teks(angka ? formatRupiah(angka) : '-', KANAN - 2, gaya, 9, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  };
  const pita = (judul) => { doc.setFillColor(255, 255, 153); doc.setLineWidth(0.2); doc.rect(KIRI, y, LEBAR, 5, 'FD'); y += 5; teks(judul, tengah, 'bold', 9, { align: 'center' }); };
  const daftar = (kolom) => kolom.forEach(({ kunci, label }) => { y += BARIS; nilai(label, slip[kunci]); garis(0.1); });

  y += 8.5; teks(KOP.nama, tengah, 'bold', 16, { align: 'center' });
  y += 4.5; teks(KOP.alamat, tengah, 'italic', 7.5, { align: 'center' }); garis();
  y += 5; teks(`${KOP.kota}, ${bulan}`, tengah, 'bolditalic', 9, { align: 'center' }); garis();
  y += 2;
  for (const [label, isi] of [['Nama Karyawan', slip.nama], ['Jabatan', slip.jabatan], ['Status', slip.status_kerja === 'KONTRAK' ? 'Kontrak' : 'Tetap']]) {
    y += BARIS; teks(label, KIRI + 1.5); teks(`: ${doc.splitTextToSize(isi, 66)[0]}`, KIRI + 78);
  }
  y += 3; pita('Penerimaan'); daftar(PENERIMAAN);
  y += 5; nilai('Jumlah Penerimaan', slip.terima, 'bold', [0, 90, 160]);
  y += 2.5; pita('Potongan'); daftar(POTONGAN);
  y += 5; nilai('Jumlah Pengeluaran', slip.potong, 'bold', [200, 0, 0]);
  y += 2.5;
  doc.setFillColor(183, 222, 232); doc.setLineWidth(0.2); doc.rect(KIRI, y, LEBAR, 7, 'FD');
  y += 6; nilai('TOTAL DITERIMA', slip.bersih, 'bold');
  y += 1;
  doc.setLineWidth(0.5); doc.rect(KIRI, atas, LEBAR, y - atas);
}

export function buatSlipPdf(daftarSlip, bulan) {
  const doc = new jsPDF({ unit: 'mm', format: HALAMAN, compress: true });
  doc.setProperties({ title: `Slip Gaji ${bulan}` });
  daftarSlip.forEach((slip, i) => {
    if (i && i % 2 === 0) doc.addPage(HALAMAN);
    gambarSlip(doc, slip, bulan, (i % 2) * TINGGI_SLIP + 9);
    if (i % 2) { doc.setLineWidth(0.1); doc.setLineDashPattern([2, 2], 0); doc.line(5, TINGGI_SLIP, HALAMAN[0] - 5, TINGGI_SLIP); doc.setLineDashPattern([], 0); }
  });
  return doc.output('blob');
}
