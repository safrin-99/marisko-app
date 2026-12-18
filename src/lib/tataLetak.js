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
export const LAYOUT_KTP = ['layout_ktp_3', 'layout_ktp_4', 'layout_ktp_cash', 'layout_suami_istri', 'layout_pemohon_stnk'];
const MARGIN_ATAS = 42.5; // 1,5 cm
const MARGIN_UMUM = 28.35;
const MARGIN_KK = 10.5; // ±0,37 cm: diukur dari pratinjau cetak KK aplikasi GAS
const TARIK_MAKS_KK = 1.15; // GAS menarik foto KK ±8–9% agar memenuhi F4; dibatasi 15%
const TINGGI_MAKS_LEASING = 510; // 18 cm
// Suami Istri & Bukti TF (diukur dari gambar model dealer, acuan lebar KTP 9,5 cm)
const JARAK_SUAMI_ISTRI = 12.75; // ±0,45 cm antara KTP suami (atas) & istri (bawah)
const LEBAR_TF = 161.6; // ±5,7 cm per salinan bukti TF tegak (tinggi ikut rasio: ±11,9 cm untuk tangkapan layar HP)
const JARAK_TF = 24.7; // ±0,87 cm antara dua salinan
const JARAK_BARIS_TF = 14.17; // 0,5 cm antar baris bila ada lebih dari satu bukti TF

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
export function hitungTataLetak({ kodeLayout, ukuranKertas = 'F4', orientasi = 'portrait', gambar, dataForm = null }) {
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
    case 'layout_ktp_cash':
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
        const labelKiri = info.labelKiri || dataForm?.leasing; // KTP Cash: selalu "CASH"
        if (labelKiri) tulis({ halaman: hal, isi: labelKiri, x: kartuX / 2, y: ySlotKiri, ukuran: UKURAN_LABEL, rata: 'tengah', garisBawah: true, lebarMaks: lebarKiri });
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
      // 1 kolom rata tengah: foto 1 = KTP Suami (atas), foto 2 = KTP Istri (bawah), jarak ±0,45 cm
      const kartuX = ditengah(KTP[0]);
      gambar.forEach((g, i) => {
        const hal = Math.floor(i / 2), baris = i % 2;
        const u = muat(g.w, g.h, KTP[0], KTP[1]);
        tempat(i, hal, kartuX + (KTP[0] - u.w) / 2, MARGIN_ATAS + baris * (KTP[1] + JARAK_SUAMI_ISTRI) + (KTP[1] - u.h) / 2, u.w, u.h);
      });
      jumlahHalaman = Math.max(1, Math.ceil(gambar.length / 2));
      break;
    }
    case 'layout_kk': {
      // Kartu Keluarga: disamakan dengan hasil cetak GAS — memenuhi kertas (pinggir ±0,4 cm), foto ditarik bila perlu
      // (maks 15%) agar penuh seperti GAS. Foto mendatar pada kertas tegak diputar 90°. skala_cetak tidak dipakai.
      const areaW = W - 2 * MARGIN_KK, areaH = H - 2 * MARGIN_KK;
      gambar.forEach((g, i) => {
        const lurus = muat(g.w, g.h, areaW, areaH);
        const putar90 = muat(g.h, g.w, areaW, areaH); // ukuran bila diputar 90°
        const pakaiPutar = putar90.w * putar90.h > lurus.w * lurus.h * 1.0001;
        const pas = pakaiPutar ? putar90 : lurus;
        // Seperti GAS: ditarik memenuhi area F4. Tarikan dibatasi agar foto berproporsi aneh tidak rusak.
        const u = { w: Math.min(areaW, pas.w * TARIK_MAKS_KK), h: Math.min(areaH, pas.h * TARIK_MAKS_KK) };
        tempat(i, i, (W - u.w) / 2, MARGIN_KK, u.w, u.h, pakaiPutar ? 90 : 0);
      });
      jumlahHalaman = Math.max(1, gambar.length);
      break;
    }
    case 'layout_leasing': {
      // Bukti TF: 1 foto -> dicetak 2x berdampingan. 2 foto atau lebih -> SETIAP foto sekali, 2 per baris
      // (foto 1 kiri, foto 2 kanan), rata tengah. Tegak (tangkapan layar HP): lebar ±5,7 cm, tinggi ikut rasio
      // asli (maks 18 cm). Mendatar: lebar maks setengah ruang cetak. Baris berikut menurun / halaman baru.
      const lebarMaksMendatar = (W - 2 * MARGIN_UMUM - JARAK_TF) / 2;
      const batasBawah = H - MARGIN_ATAS;
      const urutan = gambar.length === 1 ? [0, 0] : gambar.map((_, i) => i);
      let halaman = 0, y = MARGIN_ATAS;
      for (let n = 0; n < urutan.length; n += 2) {
        const pasangan = urutan.slice(n, n + 2).map((i) => {
          const g = gambar[i];
          return { i, ...muat(g.w, g.h, g.h >= g.w ? LEBAR_TF : lebarMaksMendatar, TINGGI_MAKS_LEASING) };
        });
        const tinggiBaris = Math.max(...pasangan.map((u) => u.h));
        if (y + tinggiBaris > batasBawah && y > MARGIN_ATAS) { halaman++; y = MARGIN_ATAS; }
        let x = ditengah(pasangan.reduce((jml, u) => jml + u.w, 0) + JARAK_TF * (pasangan.length - 1));
        pasangan.forEach((u) => { tempat(u.i, halaman, x, y, u.w, u.h); x += u.w + JARAK_TF; });
        y += tinggiBaris + JARAK_BARIS_TF;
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
