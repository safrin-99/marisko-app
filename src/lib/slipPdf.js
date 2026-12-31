import { jsPDF } from 'jspdf';
import { PENERIMAAN, POTONGAN } from './gaji.js';

// SAKTI: Slip mengikuti PDF contoh dealer (satu halaman 553 x 685 pt). Letak ditulis dalam satuan gambar contohnya,
// lalu diperbesar atau diperkecil bersama, supaya bentuk di unduhan dan di kertas F4 selalu sama.
const CONTOH = { halaman: [553, 685], skala: 0.72, kiri: 21, atas: 20 }, F4 = [609.4, 935.4];
const LEBAR = 708, TINGGI = 898, BARIS = 26.4;
const KOP = { nama: 'CV. MARISKO PERKASA', alamat: 'Alamat : Kel. Bugis, Kec. Biau, Kab. Buol, Prov. Sulteng', kota: 'Buol' };
const BIRU = [0, 112, 192], MERAH = [230, 20, 20], HITAM = [0, 0, 0];
const rupiah = (n) => Math.round(n).toLocaleString('en-US'); // 3,500,000 seperti di slip contoh

// Logo perusahaan sebagai data URL, atau null bila tidak terjangkau (slip tetap bisa dibuat)
export async function muatLogo() {
  try {
    const blob = await (await fetch('/logo-512.png')).blob();
    if (!blob.type.startsWith('image/')) return null;
    return await new Promise((selesai, gagal) => { const r = new FileReader(); r.onload = () => selesai(r.result); r.onerror = gagal; r.readAsDataURL(blob); });
  } catch { return null; }
}

function gambarSlip(doc, slip, bulan, { x0, y0, skala, logo }) {
  const X = (x) => x0 + x * skala, Y = (y) => y0 + y * skala;
  const garis = (y, tebal = 1.3) => { doc.setLineWidth(tebal * skala); doc.line(X(0), Y(y), X(LEBAR), Y(y)); };
  const titik = (y) => { doc.setLineDashPattern([1.6 * skala, 2.6 * skala], 0); garis(y, 1); doc.setLineDashPattern([], 0); };
  const teks = (isi, x, y, { gaya = 'normal', ukuran = 21, rata = 'left', warna = HITAM, lebar } = {}) => {
    doc.setFont('helvetica', gaya); doc.setTextColor(...warna);
    let u = ukuran * skala;
    doc.setFontSize(u);
    // Nama yang panjang dikecilkan, tidak dipotong
    if (lebar) while (doc.getTextWidth(isi) > lebar * skala && u > 4) { u -= 0.2; doc.setFontSize(u); }
    doc.text(isi, X(x), Y(y), { align: rata });
  };
  const nilai = (label, n, y, gaya = 'normal', warna = HITAM) => {
    teks(label, 5, y, { gaya, warna }); teks(':', 358, y, { gaya, warna }); teks('Rp', 377, y, { gaya, warna });
    if (n) teks(rupiah(n), 697, y, { gaya, warna, rata: 'right' }); else teks('-', 676, y, { gaya, warna, rata: 'right' });
  };
  const pita = (judul, y) => { doc.setFillColor(255, 255, 153); doc.rect(X(0), Y(y), LEBAR * skala, 28 * skala, 'F'); garis(y); garis(y + 28); teks(judul, LEBAR / 2, y + 21.5, { gaya: 'bold', rata: 'center' }); };
  const daftar = (kolom, y) => kolom.forEach(({ kunci, label }, i) => { nilai(label, slip[kunci], y + i * BARIS); titik(y + i * BARIS + 6); });

  doc.setDrawColor(...HITAM);
  if (logo) doc.addImage(logo, 'PNG', X(5), Y(3), 79 * skala, 79 * skala, 'logo', 'FAST');
  teks(KOP.nama, LEBAR / 2, 45, { gaya: 'bold', ukuran: 38.5, rata: 'center' });
  teks(KOP.alamat, LEBAR / 2, 77, { gaya: 'italic', ukuran: 16.5, rata: 'center' }); garis(85);
  teks(`${KOP.kota}, ${bulan}`, LEBAR / 2, 105, { gaya: 'bolditalic', rata: 'center' }); garis(111);
  [['Nama Karyawan', slip.nama], ['Jabatan', slip.jabatan], ['Status', slip.status_kerja === 'KONTRAK' ? 'Kontrak' : 'Tetap']]
    .forEach(([label, isi], i) => { const y = 186 + i * BARIS; teks(label, 5, y); teks(':', 358, y); teks(String(isi || '-'), 372, y, { lebar: 330 }); });
  pita('Penerimaan', 269); daftar(PENERIMAAN, 318);
  nilai('Jumlah Penerimaan', slip.terima, 557, 'bold', BIRU);
  pita('Potongan', 589); daftar(POTONGAN, 639);
  nilai('Jumlah Pengeluaran', slip.potong, 824, 'bold', MERAH);
  doc.setFillColor(183, 220, 230); doc.rect(X(0), Y(856), LEBAR * skala, (TINGGI - 856) * skala, 'F'); garis(856);
  nilai('TOTAL DITERIMA', slip.bersih, 885, 'bold');
  doc.setLineWidth(3 * skala); doc.rect(X(0), Y(0), LEBAR * skala, TINGGI * skala);
}

export function buatSlipPdf(daftarSlip, bulan, { logo = null, duaPerLembar = false } = {}) {
  const halaman = duaPerLembar ? F4 : CONTOH.halaman;
  const doc = new jsPDF({ unit: 'pt', format: halaman, compress: true });
  doc.setProperties({ title: `Slip Gaji ${bulan}` });
  daftarSlip.forEach((slip, i) => {
    if (i && (!duaPerLembar || i % 2 === 0)) doc.addPage(halaman);
    if (!duaPerLembar) { gambarSlip(doc, slip, bulan, { x0: CONTOH.kiri, y0: CONTOH.atas, skala: CONTOH.skala, logo }); return; }
    const setengah = F4[1] / 2, skala = (setengah - 34) / TINGGI;
    gambarSlip(doc, slip, bulan, { x0: (F4[0] - LEBAR * skala) / 2, y0: (i % 2) * setengah + 17, skala, logo });
    if (i % 2) { doc.setLineWidth(0.4); doc.setLineDashPattern([5, 5], 0); doc.line(14, setengah, F4[0] - 14, setengah); doc.setLineDashPattern([], 0); }
  });
  return doc.output('blob');
}
