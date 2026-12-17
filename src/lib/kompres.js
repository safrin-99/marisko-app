// SAKTI: Kompresi foto di browser SEBELUM diunggah (lebar maks 1100 px, JPEG kualitas 0,8 → ±150–250 KB),
// sekaligus memutar permanen sesuai pilihan pengguna. Foto HP bisa 3–5 MB; tanpa ini penyimpanan cepat penuh.
export const LEBAR_MAKS = 1100;
export const KUALITAS_JPEG = 0.8;

// putaran = jumlah putaran 90° searah jarum jam (0–3)
export async function kompresFoto(file, putaran = 0, lebarMaks = LEBAR_MAKS, kualitas = KUALITAS_JPEG) {
  // imageOrientation: 'from-image' menghormati arah foto dari kamera (EXIF)
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const miring = putaran % 2 === 1;
  const lebarAsli = miring ? bitmap.height : bitmap.width;
  const tinggiAsli = miring ? bitmap.width : bitmap.height;
  const skala = Math.min(1, lebarMaks / lebarAsli);
  const lebar = Math.max(1, Math.round(lebarAsli * skala));
  const tinggi = Math.max(1, Math.round(tinggiAsli * skala));

  const kanvas = document.createElement('canvas');
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const ctx = kanvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // PNG/tangkapan layar bertransparan → latar putih (JPEG tidak mengenal transparan)
  ctx.fillRect(0, 0, lebar, tinggi);
  ctx.translate(lebar / 2, tinggi / 2);
  ctx.rotate((putaran % 4) * (Math.PI / 2));
  const lebarGambar = miring ? tinggi : lebar;
  const tinggiGambar = miring ? lebar : tinggi;
  ctx.drawImage(bitmap, -lebarGambar / 2, -tinggiGambar / 2, lebarGambar, tinggiGambar);
  bitmap.close?.();

  const blob = await new Promise((selesai) => kanvas.toBlob(selesai, 'image/jpeg', kualitas));
  if (!blob) throw new Error('Foto tidak bisa diproses. Coba foto lain.');
  return blob;
}
