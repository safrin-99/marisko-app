import { jsPDF } from 'jspdf';
import { hitungTataLetak } from './tataLetak';

// SAKTI: Membuat PDF siap cetak dari foto-foto satu antrean, mengikuti tata letak kategorinya (lihat tataLetak.js).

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

// blobs = foto sesuai urutan; kategori = baris kategori_cetak (kode_layout, ukuran_kertas, orientasi, skala_cetak)
export async function buatPdfCetak({ kategori, blobs }) {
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
  });

  // Gambar disiapkan paralel (sesuai putaran yang diminta tata letak), lalu ditempel berurutan
  const siap = await Promise.all(tata.item.map((it) => siapkanGambar(blobs[it.indeks], it.putar)));

  const [W, H] = tata.kertas;
  const doc = new jsPDF({ unit: 'pt', format: [W, H], orientation: W > H ? 'landscape' : 'portrait', compress: true });
  for (let hal = 1; hal < tata.jumlahHalaman; hal++) doc.addPage([W, H], W > H ? 'landscape' : 'portrait');
  tata.item.forEach((it, n) => {
    doc.setPage(it.halaman + 1);
    doc.addImage(siap[n].dataUrl, 'JPEG', it.x, it.y, it.w, it.h);
  });
  return { blob: doc.output('blob'), halaman: tata.jumlahHalaman, kertas: tata.kertas };
}
