// SAKTI: Tata letak cetak Print Station (geometri murni, tanpa DOM, satuan pt: 1 cm ≈ 28,3465 pt).
// UKURAN mengikuti blueprint (KTP 9,5 × 6,0 cm, F4, margin atas 1,5 cm). SUSUNAN KTP 3 / KTP 4 / Pemohon & STNK
// mengikuti dokumen Word dealer (KTP diulang dalam 1 kolom, label di samping, tabel data di bawah).
// Mengembalikan posisi tiap gambar & teks; PDF-nya dibuat di cetakBerkas.js.
import { barisCetak, infoSusunan } from './formSusunan.js';

export const KERTAS = {
  F4: [609.45, 935.43], // 21,5 × 33,0 cm
  A4: [595.28, 841.89], // 21,0 × 29,7 cm
};
const KTP = [269.29, 170.08]; // 9,5 × 6,0 cm (sedikit lebih besar dari fisik agar NIK & alamat tajam)
// Rasio slot KTP & tata letak yang memakainya — dipakai editor "Potong 4 Sudut" agar hasil crop
// tepat memenuhi slot (tanpa sisa putih), sehingga KTP tercetak penuh, tidak kecil.
export const RASIO_KTP = KTP[0] / KTP[1];
export const LAYOUT_KTP = ['layout_ktp_3', 'layout_ktp_4', 'layout_suami_istri', 'layout_pemohon_stnk'];
const MARGIN_ATAS = 42.5; // 1,5 cm
const GAP_1CM = 28.35;
const MARGIN_UMUM = 28.35;
const TINGGI_MAKS_LEASING = 510; // 18 cm

// --- Susunan dokumen leasing (diukur dari PDF contoh dealer) ---
const JARAK_KARTU = 5.67; // 0,2 cm: kartu hampir menempel, seperti di dokumen contoh
const JARAK_KE_TEKS = 11.34; // 0,4 cm dari kartu terakhir ke baris tipe motor
export const UKURAN_LABEL = 15; // pt — label samping (ADIRA/RIKO, PEMOHON, STNK/BPKB)
export const UKURAN_DATA = 18; // pt — tipe motor & tabel data
const SPASI_LABEL = 21; // jarak baris label kiri (Leasing/CMO -> Nama Sales)
const NAIK_LABEL = 18; // label dimulai 18 pt di atas tengah kartu (blok 2 baris rata tengah kartu)
const JARAK_MOTOR_KE_TABEL = 28.8;
const SPASI_TABEL = 21.15;
// Posisi tab tabel relatif terhadap TENGAH kertas (dari PDF contoh: label 135,6 / ":" 302,1 / nilai 313,8 pada F4)
const TAB_LENGKAP = { label: -169.1, titikDua: -2.6, nilai: 9.1 };
const TAB_RINGKAS = { label: -125.2, titikDua: -11.3, nilai: 0.4 }; // KTP Susunan 4: baris NO HP agak ke tengah

// Skala agar kotak (w,h) muat di kotak (kotakW,kotakH) tanpa mengubah rasio
const muat = (w, h, kotakW, kotakH) => {
  const s = Math.min(kotakW / w, kotakH / h);
  return { w: w * s, h: h * s };
};

// gambar = [{ w, h }] ukuran asli; dataForm = isi form pengajuan (opsional, lihat formSusunan.js).
// Kembalikan { kertas:[W,H], jumlahHalaman, item:[{ indeks, halaman, x, y, w, h, putar }], teks:[...] }
// putar = 0 | 90 (derajat searah jarum jam yang harus diterapkan pada gambar sebelum ditempel; w,h = ukuran SETELAH diputar)
// teks  = [{ halaman, isi, x, y (= sisi ATAS baris), ukuran (pt), rata: 'kiri'|'tengah', garisBawah?, lebarMaks? }]
export function hitungTataLetak({ kodeLayout, ukuranKertas = 'F4', orientasi = 'portrait', skala = 1, gambar, dataForm = null }) {
  let [W, H] = KERTAS[ukuranKertas] || KERTAS.F4;
  if (orientasi === 'landscape') [W, H] = [H, W];
  const item = [];
  const teks = [];
  const tulis = (t) => teks.push(t);
  let jumlahHalaman = Math.max(1, Math.ceil(gambar.length / 1));

  const tempat = (indeks, halaman, x, y, w, h, putar = 0) => item.push({ indeks, halaman, x, y, w, h, putar });
  const ditengah = (lebar) => (W - lebar) / 2;

  switch (kodeLayout) {
    case 'layout_ktp_3':
    case 'layout_ktp_4':
    case 'layout_pemohon_stnk': {
      // Satu kolom kartu KTP rata tengah. KTP 3/4: SATU foto diulang 3×/4× (foto berikutnya → halaman berikutnya).
      // Pemohon & STNK: foto 1 = Pemohon, foto 2 = STNK/BPKB → kartu 1,2,4 = STNK, kartu 3 = Pemohon.
      const info = infoSusunan(kodeLayout);
      const kartuX = ditengah(KTP[0]);
      const kartuY = (s) => MARGIN_ATAS + s * (KTP[1] + JARAK_KARTU);
      let rencana = [];
      if (kodeLayout === 'layout_pemohon_stnk') {
        if (gambar.length > 0) {
          const pemohon = 0;
          const stnk = gambar.length > 1 ? 1 : 0;
          rencana = [{ slot: [stnk, stnk, pemohon, stnk], kanan: [[2, 'PEMOHON'], [3, 'STNK/BPKB']] }];
        }
      } else {
        rencana = gambar.map((_, i) => ({ slot: Array(info.ulang).fill(i), kanan: [[2, 'STNK/BPKB']] }));
      }
      const SLOT_LABEL_KIRI = 2; // label Leasing/CMO & Sales sejajar kartu ke-3 (seperti dokumen contoh)
      const atasLabel = (s) => kartuY(s) + KTP[1] / 2 - NAIK_LABEL;
      const xKanan = kartuX + KTP[0] + 21.26; // 0,75 cm dari tepi kanan kartu
      const lebarKiri = kartuX - 2 * 14.17; // ruang kiri dikurangi 0,5 cm tiap sisi
      const lebarKanan = W - MARGIN_UMUM - xKanan;
      const tab = info.form === 'ringkas' ? TAB_RINGKAS : TAB_LENGKAP;
      const cx = W / 2;
      const baris = barisCetak(kodeLayout, dataForm);

      rencana.forEach((r, hal) => {
        r.slot.forEach((idx, s) => {
          const g = gambar[idx];
          const u = muat(g.w, g.h, KTP[0], KTP[1]);
          tempat(idx, hal, kartuX + (KTP[0] - u.w) / 2, kartuY(s) + (KTP[1] - u.h) / 2, u.w, u.h);
        });
        const ySlotKiri = atasLabel(SLOT_LABEL_KIRI);
        if (dataForm?.leasing) tulis({ halaman: hal, isi: dataForm.leasing, x: kartuX / 2, y: ySlotKiri, ukuran: UKURAN_LABEL, rata: 'tengah', garisBawah: true, lebarMaks: lebarKiri });
        if (dataForm?.sales) tulis({ halaman: hal, isi: dataForm.sales, x: kartuX / 2, y: ySlotKiri + SPASI_LABEL, ukuran: UKURAN_LABEL, rata: 'tengah', lebarMaks: lebarKiri });
        r.kanan.forEach(([s, isi]) => tulis({ halaman: hal, isi, x: xKanan, y: atasLabel(s), ukuran: UKURAN_LABEL, rata: 'kiri', garisBawah: true, lebarMaks: lebarKanan }));

        let y = kartuY(r.slot.length - 1) + KTP[1] + JARAK_KE_TEKS;
        if (dataForm?.motor) {
          tulis({ halaman: hal, isi: dataForm.motor, x: cx, y, ukuran: UKURAN_DATA, rata: 'tengah', lebarMaks: W - 2 * MARGIN_ATAS });
          y += JARAK_MOTOR_KE_TABEL;
        }
        baris.forEach(([label, nilai]) => {
          tulis({ halaman: hal, isi: label, x: cx + tab.label, y, ukuran: UKURAN_DATA, rata: 'kiri' });
          tulis({ halaman: hal, isi: ':', x: cx + tab.titikDua, y, ukuran: UKURAN_DATA, rata: 'kiri' });
          tulis({ halaman: hal, isi: nilai, x: cx + tab.nilai, y, ukuran: UKURAN_DATA, rata: 'kiri', lebarMaks: W - MARGIN_UMUM - (cx + tab.nilai) });
          y += SPASI_TABEL;
        });
      });
      jumlahHalaman = Math.max(1, rencana.length);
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
  return { kertas: [W, H], jumlahHalaman, item, teks };
}
