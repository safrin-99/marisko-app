import { jsPDF } from 'jspdf';
import { PENERIMAAN, POTONGAN } from './gaji.js';
import { terbilang } from './terbilang.js';

// SAKTI: Baris dan urutan tabel tetap seperti slip dealer yang lama, hanya tampilannya yang baru. Letak ditulis dalam satu
// ukuran (708 x 898), lalu diperbesar atau diperkecil bersama, supaya bentuk di unduhan dan di kertas F4 selalu sama.
const CONTOH = { halaman: [553, 685], skala: 0.72, kiri: 21, atas: 19 }, F4 = [609.4, 935.4];
const LEBAR = 708, TINGGI = 898, BARIS = 28, TEPI = 20;
const KOP = { nama: 'CV. MARISKO PERKASA', alamat: 'Kel. Bugis, Kec. Biau, Kab. Buol, Prov. Sulteng' };
const HURUF = { sedang: 'PlusJakartaSans_500Medium', tebal: 'PlusJakartaSans_700Bold', hitam: 'PlusJakartaSans_800ExtraBold' };
const W = {
  arang: [27, 28, 31], putih: [255, 255, 255], perak: [178, 181, 187], merahLogo: [232, 34, 42], kuning: [255, 201, 60],
  teks: [43, 45, 49], abu: [96, 99, 106], pudar: [168, 171, 177], garis: [217, 218, 220], selang: [247, 247, 248],
  hijau: [15, 110, 62], hijauMuda: [226, 244, 233], merah: [185, 28, 28], merahMuda: [253, 232, 232],
};
const rupiah = (n) => Math.round(n).toLocaleString('id-ID');

const keBase64 = (blob) => new Promise((selesai, gagal) => { const r = new FileReader(); r.onload = () => selesai(r.result); r.onerror = gagal; r.readAsDataURL(blob); });

// Logo perusahaan sebagai data URL, atau null bila tidak terjangkau (slip tetap bisa dibuat)
export async function muatLogo() {
  try {
    const blob = await (await fetch('/logo-512.png')).blob();
    return blob.type.startsWith('image/') ? await keBase64(blob) : null;
  } catch { return null; }
}

// Huruf aplikasi untuk PDF: { sedang, tebal, hitam } base64, atau null bila tidak terjangkau (slip memakai Helvetica)
export async function muatHuruf() {
  try {
    const isi = await Promise.all(Object.entries(HURUF).map(async ([gaya, berkas]) => {
      const res = await fetch(`/font/${berkas}.ttf`);
      // Alamat yang tidak ada dijawab halaman aplikasi (HTML), bukan huruf
      if (!res.ok || (res.headers.get('content-type') || '').includes('html')) throw new Error('Huruf tidak ada');
      return [gaya, (await keBase64(await res.blob())).split(',')[1]];
    }));
    return Object.fromEntries(isi);
  } catch { return null; }
}

function pasangHuruf(doc, huruf) {
  if (!huruf) return (gaya) => doc.setFont('helvetica', gaya === 'sedang' ? 'normal' : 'bold');
  for (const gaya of Object.keys(HURUF)) { doc.addFileToVFS(`${gaya}.ttf`, huruf[gaya]); doc.addFont(`${gaya}.ttf`, 'Jakarta', gaya); }
  return (gaya) => doc.setFont('Jakarta', gaya);
}

function gambarSlip(doc, slip, bulan, { x0, y0, skala, logo, pakaiHuruf }) {
  const X = (x) => x0 + x * skala, Y = (y) => y0 + y * skala;
  const kotak = (x, y, l, t, warna) => { doc.setFillColor(...warna); doc.rect(X(x), Y(y), l * skala, t * skala, 'F'); };
  const garis = (y, warna = W.garis, tebal = 0.8) => { doc.setDrawColor(...warna); doc.setLineWidth(tebal * skala); doc.line(X(0), Y(y), X(LEBAR), Y(y)); };
  // Potongan miring seperti huruf P di logo
  const miring = (x, y, l, t, warna) => { const g = t * 0.42; doc.setFillColor(...warna); doc.lines([[l * skala, 0], [-g * skala, t * skala], [-l * skala, 0]], X(x + g), Y(y), [1, 1], 'F', true); };
  const teks = (isi, x, y, { gaya = 'sedang', ukuran = 17, rata = 'left', warna = W.teks, lebar } = {}) => {
    pakaiHuruf(gaya); doc.setTextColor(...warna);
    let u = ukuran * skala;
    doc.setFontSize(u);
    // Tulisan yang panjang dikecilkan, tidak dipotong
    if (lebar) while (doc.getTextWidth(isi) > lebar * skala && u > 4) { u -= 0.2; doc.setFontSize(u); }
    doc.text(isi, X(x), Y(y), { align: rata });
  };

  // Kepala
  kotak(0, 0, LEBAR, 124, W.arang);
  miring(612, 0, 26, 124, W.merahLogo); miring(650, 0, 8, 124, W.putih);
  kotak(0, 124, LEBAR, 4, W.merahLogo);
  // Cincin putih tipis, supaya logo yang hitam tidak menyatu dengan latarnya
  if (logo) { doc.setFillColor(...W.putih); doc.circle(X(TEPI + 46), Y(62), 48.2 * skala, 'F'); }
  if (logo) doc.addImage(logo, 'PNG', X(TEPI), Y(16), 92 * skala, 92 * skala, 'logo', 'FAST');
  const kiri = logo ? 130 : TEPI;
  teks(KOP.nama, kiri, 48, { gaya: 'hitam', ukuran: 27, warna: W.putih, lebar: 440 });
  teks(KOP.alamat, kiri, 70, { ukuran: 13.5, warna: W.perak, lebar: 440 });
  teks('Slip Gaji', kiri, 101, { gaya: 'tebal', ukuran: 18, warna: W.putih });
  pakaiHuruf('tebal'); doc.setFontSize(18 * skala);
  teks(bulan, kiri + doc.getTextWidth('Slip Gaji ') / skala + 4, 101, { gaya: 'tebal', ukuran: 18, warna: W.kuning });

  // Identitas
  [['Nama Karyawan', slip.nama, TEPI, 330], ['Jabatan', slip.jabatan, 372, 200], ['Status', slip.status_kerja === 'KONTRAK' ? 'Kontrak' : 'Tetap', 594, 96]]
    .forEach(([label, isi, x, lebar]) => { 
      teks(label, x, 152, { ukuran: 13, warna: W.abu });
      const isiTeks = String(isi || '-');
      pakaiHuruf('tebal'); doc.setFontSize(15 * skala);
      if (doc.getTextWidth(isiTeks) <= lebar * skala) { teks(isiTeks, x, 178, { gaya: 'tebal', ukuran: 20, lebar }); return; }
      // Nama yang tetap terlalu panjang dibagi dua baris, supaya masih terbaca
      const [awal, ...sisa] = doc.splitTextToSize(isiTeks, lebar * skala);
      teks(awal, x, 169, { gaya: 'tebal', ukuran: 15, lebar }); teks(sisa.join(' '), x, 186, { gaya: 'tebal', ukuran: 15, lebar });
    });
  doc.setDrawColor(...W.garis); doc.setLineWidth(0.8 * skala);
  [356, 578].forEach((x) => doc.line(X(x), Y(138), X(x), Y(184)));

  const tabel = (judul, kolom, y, { warna, latar, jumlah, labelJumlah }) => {
    kotak(0, y, LEBAR, 30, latar); kotak(0, y, 6, 30, warna);
    teks(judul, TEPI, y + 21, { gaya: 'hitam', ukuran: 17, warna }); teks('Jumlah', LEBAR - TEPI, y + 21, { gaya: 'tebal', ukuran: 14, rata: 'right', warna });
    kolom.forEach((_, i) => { if (i % 2) kotak(0, y + 30 + i * BARIS, LEBAR, BARIS, W.selang); });
    kolom.forEach(({ kunci, label }, i) => {
      const a = y + 30 + i * BARIS, n = slip[kunci];
      teks(label, TEPI, a + 20, { warna: n ? W.teks : W.abu, gaya: n ? 'tebal' : 'sedang' });
      if (n) { teks('Rp', 500, a + 20, { warna: W.abu }); teks(rupiah(n), LEBAR - TEPI, a + 20, { gaya: 'tebal', rata: 'right' }); } else teks('-', LEBAR - TEPI, a + 20, { warna: W.pudar, rata: 'right' });
      garis(a + BARIS);
    });
    const b = y + 30 + kolom.length * BARIS;
    kotak(0, b, LEBAR, 34, latar); garis(b, warna, 1.4);
    teks(labelJumlah, TEPI, b + 23, { gaya: 'hitam', ukuran: 17.5, warna }); teks('Rp', 500, b + 23, { gaya: 'tebal', ukuran: 17.5, warna });
    teks(rupiah(jumlah || 0), LEBAR - TEPI, b + 23, { gaya: 'hitam', ukuran: 17.5, rata: 'right', warna });
    return b + 34;
  };
  const y1 = tabel('Penerimaan', PENERIMAAN, 196, { warna: W.hijau, latar: W.hijauMuda, jumlah: slip.terima, labelJumlah: 'Jumlah Penerimaan' });
  tabel('Potongan', POTONGAN, y1 + 10, { warna: W.merah, latar: W.merahMuda, jumlah: slip.potong, labelJumlah: 'Jumlah Pengeluaran' });

  // Total
  kotak(0, 794, LEBAR, TINGGI - 794, W.arang); kotak(0, 794, LEBAR, 4, W.kuning);
  teks('TOTAL DITERIMA', TEPI, 844, { gaya: 'hitam', ukuran: 21, warna: W.putih });
  teks(`${slip.bersih < 0 ? '-' : ''}Rp ${rupiah(Math.abs(slip.bersih))}`, LEBAR - TEPI, 848, { gaya: 'hitam', ukuran: 37, warna: W.kuning, rata: 'right', lebar: 420 });
  teks(`Terbilang: ${terbilang(slip.bersih)} rupiah`, TEPI, 879, { ukuran: 14, warna: W.perak, lebar: LEBAR - TEPI * 2 });
  doc.setDrawColor(...W.arang); doc.setLineWidth(1.6 * skala); doc.rect(X(0), Y(0), LEBAR * skala, TINGGI * skala);
}

export function buatSlipPdf(daftarSlip, bulan, { logo = null, huruf = null, duaPerLembar = false } = {}) {
  const halaman = duaPerLembar ? F4 : CONTOH.halaman;
  const doc = new jsPDF({ unit: 'pt', format: halaman, compress: true });
  doc.setProperties({ title: `Slip Gaji ${bulan}` });
  const alat = { logo, pakaiHuruf: pasangHuruf(doc, huruf) };
  daftarSlip.forEach((slip, i) => {
    if (i && (!duaPerLembar || i % 2 === 0)) doc.addPage(halaman);
    if (!duaPerLembar) { gambarSlip(doc, slip, bulan, { x0: CONTOH.kiri, y0: CONTOH.atas, skala: CONTOH.skala, ...alat }); return; }
    const setengah = F4[1] / 2, skala = (setengah - 34) / TINGGI;
    gambarSlip(doc, slip, bulan, { x0: (F4[0] - LEBAR * skala) / 2, y0: (i % 2) * setengah + 17, skala, ...alat });
    if (i % 2) { doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.4); doc.setLineDashPattern([5, 5], 0); doc.line(14, setengah, F4[0] - 14, setengah); doc.setLineDashPattern([], 0); }
  });
  return doc.output('blob');
}
