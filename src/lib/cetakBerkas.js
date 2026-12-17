import { jsPDF } from 'jspdf';
import { hitungTataLetak } from './tataLetak';
import urlFontCetak from '../assets/fonts/LibreBaskerville-Regular.ttf?url';

// SAKTI: Membuat PDF siap cetak dari foto-foto satu antrean, mengikuti tata letak kategorinya (lihat tataLetak.js),
// termasuk teks form pengajuan (label Leasing/Sales, PEMOHON, STNK/BPKB, tipe motor & tabel data).

const bacaDataUrl = (blob) => new Promise((selesai, gagal) => {
  const pembaca = new FileReader();
  pembaca.onload = () => selesai(pembaca.result);
  pembaca.onerror = () => gagal(new Error('Foto tidak bisa dibaca.'));
  pembaca.readAsDataURL(blob);
});

// Muat satu foto: ukuran asli + data JPEG. Diputar lewat kanvas bila tata letak memintanya.
async function siapkanGambar(blob, putar) {
  const bitmap = await createImageBitmap(blob);
  const w = putar === 90 ? bitmap.height : bitmap.width;
  const h = putar === 90 ? bitmap.width : bitmap.height;
  let dataUrl;
  if (putar === 0 && blob.type === 'image/jpeg') {
    dataUrl = await bacaDataUrl(blob);
  } else {
    const kanvas = document.createElement('canvas');
    kanvas.width = w;
    kanvas.height = h;
    const ctx = kanvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.rotate((putar * Math.PI) / 180);
    ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    dataUrl = kanvas.toDataURL('image/jpeg', 0.95);
  }
  bitmap.close?.();
  return { dataUrl, w, h };
}

// Font cetak: Libre Baskerville (SIL OFL 1.1, file asli tanpa diubah — lisensi di assets/fonts/).
// Diunduh sekali saat pertama mencetak lalu dipakai ulang. Bila gagal dimuat, cetak tetap jalan dengan Times.
const NAMA_FONT = 'LibreBaskerville';
let janjiFont = null;
function muatFontCetak() {
  if (!janjiFont) {
    janjiFont = fetch(urlFontCetak)
      .then((r) => { if (!r.ok) throw new Error(`font ${r.status}`); return r.arrayBuffer(); })
      .then((buf) => {
        const bytes = new Uint8Array(buf);
        let biner = '';
        for (let i = 0; i < bytes.length; i += 0x8000) biner += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(biner);
      })
      .catch(() => { janjiFont = null; return null; }); // coba lagi di cetak berikutnya
  }
  return janjiFont;
}

// Tulis teks hasil tata letak. y = sisi ATAS baris; diperkecil otomatis bila melebihi lebarMaks.
function tulisTeks(doc, daftar, fontBase64) {
  if (daftar.length === 0) return;
  if (fontBase64) {
    doc.addFileToVFS(`${NAMA_FONT}.ttf`, fontBase64);
    doc.addFont(`${NAMA_FONT}.ttf`, NAMA_FONT, 'normal');
    doc.setFont(NAMA_FONT, 'normal');
  } else {
    doc.setFont('times', 'normal');
  }
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(0, 0, 0);
  daftar.forEach((t) => {
    doc.setPage(t.halaman + 1);
    let ukuran = t.ukuran;
    doc.setFontSize(ukuran);
    let lebar = doc.getTextWidth(t.isi);
    if (t.lebarMaks && lebar > t.lebarMaks) {
      ukuran = (ukuran * t.lebarMaks) / lebar;
      doc.setFontSize(ukuran);
      lebar = doc.getTextWidth(t.isi);
    }
    const x0 = t.rata === 'tengah' ? t.x - lebar / 2 : t.x;
    const garisDasar = t.y + ukuran * 0.8;
    doc.text(t.isi, x0, garisDasar);
    if (t.garisBawah) {
      const yGaris = garisDasar + ukuran * 0.12;
      doc.setLineWidth(Math.max(0.6, ukuran * 0.05));
      doc.line(x0, yGaris, x0 + lebar, yGaris);
    }
  });
}

// blobs = foto sesuai urutan; kategori = baris kategori_cetak (kode_layout, ukuran_kertas, orientasi, skala_cetak);
// dataForm = antrean_cetak.data_form (opsional)
export async function buatPdfCetak({ kategori, blobs, dataForm = null }) {
  // Ukuran asli dulu (tanpa putaran) agar tata letak bisa memutuskan perlu diputar atau tidak
  const ukuran = await Promise.all(blobs.map(async (b) => {
    const bm = await createImageBitmap(b);
    const u = { w: bm.width, h: bm.height };
    bm.close?.();
    return u;
  }));
  const tata = hitungTataLetak({
    kodeLayout: kategori.kode_layout,
    ukuranKertas: kategori.ukuran_kertas,
    orientasi: kategori.orientasi,
    skala: Number(kategori.skala_cetak) || 1,
    gambar: ukuran,
    dataForm,
  });

  // Gambar disiapkan paralel (sesuai putaran yang diminta tata letak), lalu ditempel berurutan.
  // Foto yang dipakai berulang (KTP Susunan 3/4) diproses SEKALI & disematkan SEKALI (alias) agar PDF tetap kecil.
  const kunciGambar = (it) => `foto-${it.indeks}-${it.putar}`;
  const disiapkan = new Map();
  tata.item.forEach((it) => {
    const k = kunciGambar(it);
    if (!disiapkan.has(k)) disiapkan.set(k, siapkanGambar(blobs[it.indeks], it.putar));
  });
  const [siap, fontBase64] = await Promise.all([
    Promise.all(tata.item.map((it) => disiapkan.get(kunciGambar(it)))),
    (tata.teks || []).length ? muatFontCetak() : null,
  ]);

  const [W, H] = tata.kertas;
  const doc = new jsPDF({ unit: 'pt', format: [W, H], orientation: W > H ? 'landscape' : 'portrait', compress: true });
  for (let hal = 1; hal < tata.jumlahHalaman; hal++) doc.addPage([W, H], W > H ? 'landscape' : 'portrait');
  tata.item.forEach((it, n) => {
    doc.setPage(it.halaman + 1);
    doc.addImage(siap[n].dataUrl, 'JPEG', it.x, it.y, it.w, it.h, kunciGambar(it));
  });
  tulisTeks(doc, tata.teks || [], fontBase64);
  return { blob: doc.output('blob'), halaman: tata.jumlahHalaman, kertas: tata.kertas };
}
