// SAKTI: Tata letak cetak Print Station (geometri murni, tanpa DOM, satuan pt: 1 cm ≈ 28,3465 pt).
// Ukuran & jarak mengikuti blueprint Print Station. Mengembalikan posisi tiap gambar; PDF-nya dibuat di cetakBerkas.js.

export const KERTAS = {
  F4: [609.45, 935.43], // 21,5 × 33,0 cm
  A4: [595.28, 841.89], // 21,0 × 29,7 cm
};
const KTP = [269.29, 170.08]; // 9,5 × 6,0 cm (sedikit lebih besar dari fisik agar NIK & alamat tajam)
// Rasio slot KTP & tata letak yang memakainya — dipakai editor "Potong 4 Sudut" agar hasil crop
// tepat memenuhi slot (tanpa sisa putih), sehingga KTP tercetak penuh, tidak kecil.
export const RASIO_KTP = KTP[0] / KTP[1];
export const LAYOUT_KTP = ['layout_ktp_3', 'layout_ktp_4', 'layout_suami_istri'];
const MARGIN_ATAS = 42.5; // 1,5 cm
const GAP_1CM = 28.35;
const MARGIN_UMUM = 28.35;
const TINGGI_MAKS_LEASING = 510; // 18 cm

// Skala agar kotak (w,h) muat di kotak (kotakW,kotakH) tanpa mengubah rasio
const muat = (w, h, kotakW, kotakH) => {
  const s = Math.min(kotakW / w, kotakH / h);
  return { w: w * s, h: h * s };
};

// gambar = [{ w, h }] ukuran asli; kembalikan { kertas:[W,H], jumlahHalaman, item:[{ indeks, halaman, x, y, w, h, putar }] }
// putar = 0 | 90 (derajat searah jarum jam yang harus diterapkan pada gambar sebelum ditempel; w,h = ukuran SETELAH diputar)
export function hitungTataLetak({ kodeLayout, ukuranKertas = 'F4', orientasi = 'portrait', skala = 1, gambar }) {
  let [W, H] = KERTAS[ukuranKertas] || KERTAS.F4;
  if (orientasi === 'landscape') [W, H] = [H, W];
  const item = [];
  let jumlahHalaman = Math.max(1, Math.ceil(gambar.length / 1));

  const tempat = (indeks, halaman, x, y, w, h, putar = 0) => item.push({ indeks, halaman, x, y, w, h, putar });
  const ditengah = (lebar) => (W - lebar) / 2;

  switch (kodeLayout) {
    case 'layout_ktp_3': {
      // 3 kartu menurun, rata tengah; lebih dari 3 → halaman berikut
      const gapY = 36;
      gambar.forEach((g, i) => {
        const hal = Math.floor(i / 3), baris = i % 3;
        const u = muat(g.w, g.h, KTP[0], KTP[1]);
        tempat(i, hal, ditengah(KTP[0]) + (KTP[0] - u.w) / 2, MARGIN_ATAS + baris * (KTP[1] + gapY) + (KTP[1] - u.h) / 2, u.w, u.h);
      });
      jumlahHalaman = Math.max(1, Math.ceil(gambar.length / 3));
      break;
    }
    case 'layout_ktp_4': {
      // grid 2 kolom × 2 baris, rata tengah
      const gapX = GAP_1CM, gapY = 34;
      const x0 = ditengah(2 * KTP[0] + gapX);
      gambar.forEach((g, i) => {
        const hal = Math.floor(i / 4), k = i % 4, kolom = k % 2, baris = Math.floor(k / 2);
        const u = muat(g.w, g.h, KTP[0], KTP[1]);
        tempat(i, hal, x0 + kolom * (KTP[0] + gapX) + (KTP[0] - u.w) / 2, MARGIN_ATAS + baris * (KTP[1] + gapY) + (KTP[1] - u.h) / 2, u.w, u.h);
      });
      jumlahHalaman = Math.max(1, Math.ceil(gambar.length / 4));
      break;
    }
    case 'layout_suami_istri': {
      // 2 kartu sejajar di bagian atas
      const x0 = ditengah(2 * KTP[0] + GAP_1CM);
      gambar.forEach((g, i) => {
        const hal = Math.floor(i / 2), kolom = i % 2;
        const u = muat(g.w, g.h, KTP[0], KTP[1]);
        tempat(i, hal, x0 + kolom * (KTP[0] + GAP_1CM) + (KTP[0] - u.w) / 2, MARGIN_ATAS + (KTP[1] - u.h) / 2, u.w, u.h);
      });
      jumlahHalaman = Math.max(1, Math.ceil(gambar.length / 2));
      break;
    }
    case 'layout_kk': {
      // Kartu Keluarga: DILARANG mepet pinggir. Area = kertas × skala, rata tengah; foto landscape pada kertas portrait diputar 90°
      const areaW = W * skala, areaH = H * skala;
      gambar.forEach((g, i) => {
        const lurus = muat(g.w, g.h, areaW, areaH);
        const putar90 = muat(g.h, g.w, areaW, areaH); // ukuran bila diputar 90°
        const pakaiPutar = putar90.w * putar90.h > lurus.w * lurus.h * 1.0001;
        const u = pakaiPutar ? putar90 : lurus;
        tempat(i, i, (W - u.w) / 2, (H - u.h) / 2, u.w, u.h, pakaiPutar ? 90 : 0);
      });
      jumlahHalaman = Math.max(1, gambar.length);
      break;
    }
    case 'layout_leasing': {
      // 2 kolom sejajar; lebar kolom dikunci 9,5 cm; TINGGI mengikuti rasio asli (jangan dipaksa 6 cm), maks 18 cm
      const kolomW = KTP[0];
      const x0 = ditengah(2 * kolomW + GAP_1CM);
      const batasBawah = H - MARGIN_ATAS;
      let halaman = 0, y = MARGIN_ATAS;
      for (let i = 0; i < gambar.length; i += 2) {
        const baris = gambar.slice(i, i + 2).map((g) => muat(g.w, g.h, kolomW, TINGGI_MAKS_LEASING));
        const tinggiBaris = Math.max(...baris.map((u) => u.h));
        if (y + tinggiBaris > batasBawah && y > MARGIN_ATAS) { halaman++; y = MARGIN_ATAS; }
        baris.forEach((u, k) => tempat(i + k, halaman, x0 + k * (kolomW + GAP_1CM), y, u.w, u.h));
        y += tinggiBaris + GAP_1CM;
      }
      jumlahHalaman = halaman + 1;
      break;
    }
    default: {
      // layout_brosur & kode tak dikenal: satu gambar per halaman, margin 1 cm, rasio dijaga
      gambar.forEach((g, i) => {
        const u = muat(g.w, g.h, W - 2 * MARGIN_UMUM, H - 2 * MARGIN_UMUM);
        tempat(i, i, (W - u.w) / 2, (H - u.h) / 2, u.w, u.h);
      });
      jumlahHalaman = Math.max(1, gambar.length);
    }
  }
  return { kertas: [W, H], jumlahHalaman, item };
}
