// SAKTI: Tempel gambar (mis. TTD Kepala Cabang) ke PDF jsPDF tanpa gepeng.
// Gambar diperkecil/diperbesar agar muat di dalam kotak maksimal, dengan rasio asli tetap,
// lalu diletakkan di tengah sumbu X dan menempel ke batas bawah kotak (dekat nama penanda tangan).

// Hitung ukuran gambar (mm) agar muat di kotak maksLebar × maksTinggi tanpa mengubah rasio.
export function ukuranMuat(lebarAsli, tinggiAsli, maksLebar, maksTinggi) {
  if (!(lebarAsli > 0) || !(tinggiAsli > 0)) return { lebar: maksLebar, tinggi: maksTinggi };
  const skala = Math.min(maksLebar / lebarAsli, maksTinggi / tinggiAsli);
  return { lebar: lebarAsli * skala, tinggi: tinggiAsli * skala };
}

// Format jsPDF dari data URL ('PNG' / 'JPEG').
export function formatGambar(dataUrl) {
  const awal = String(dataUrl).slice(0, 40).toLowerCase();
  return awal.includes('jpeg') || awal.includes('jpg') ? 'JPEG' : 'PNG';
}

// Tempel gambar: tengahX = titik tengah horizontal, bawahY = batas bawah gambar.
// Mengembalikan posisi & ukuran yang dipakai (berguna untuk uji).
export function tempelGambarPas(doc, dataUrl, { tengahX, bawahY, maksLebar, maksTinggi }) {
  const format = formatGambar(dataUrl);
  const { width, height } = doc.getImageProperties(dataUrl);
  const { lebar, tinggi } = ukuranMuat(width, height, maksLebar, maksTinggi);
  const x = tengahX - lebar / 2;
  const y = bawahY - tinggi;
  doc.addImage(dataUrl, format, x, y, lebar, tinggi);
  return { x, y, lebar, tinggi };
}
