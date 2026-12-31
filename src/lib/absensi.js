// Aturan absensi & potongan payroll. Semua fungsi di sini murni (tanpa database) supaya bisa diuji: npm test
export const MESIN = [{ value: 'INDUK', label: 'Mesin Induk' }, { value: 'POS', label: 'Mesin Pos' }];
export const SESI = [{ kunci: 'pagi', label: 'Pagi' }, { kunci: 'siang', label: 'Siang' }, { kunci: 'sore', label: 'Sore' }];

// Dipakai bila kelompok jam kerja belum ada. Aturan sebenarnya diatur admin di Pengaturan Jam Kerja (SQL 23).
const ATURAN = {
  pagi: { batas: '08:15', potongan: 10000 },
  siang: { batas: '13:30', potongan: 5000 },
  sore: { batas: '17:00', potongan: 10000 },
};
// SAKTI: Izin selalu dibagi 30, bukan jumlah hari di bulan itu. Sama dengan judul kolom di Excel dealer: "Gaji : 30 Hari = Pot. Perhari".
export const PEMBAGI_IZIN = 30;
const PERSEN_ALPA = 10; // setengah hari = separuhnya
const AWAL_HARI = '04:00'; // jam sebelum ini (mis. 00:00) catatan keliru dari mesin, bukan absen pagi

// Aturan satu orang dari baris jam_kerja. Sesi yang batasnya kosong = null: tidak absen di sesi itu.
export const susunAturan = (kelompok, status) => (kelompok
  ? Object.fromEntries(SESI.map(({ kunci }) => {
    const batas = kelompok[`${kunci}_batas`];
    return [kunci, batas ? { batas: batas.slice(0, 5), potongan: kelompok.hanya_kontrak && status !== 'KONTRAK' ? 0 : kelompok[`${kunci}_potongan`] } : null];
  }))
  : ATURAN);

// SAKTI: Hanya kode dengan potong: true yang mengurangi gaji (hitungannya di hitungRekap). Sisanya keterangan resmi dealer.
export const KODE_HARI = [
  { value: 'PD', label: 'Perjalanan dinas' },
  { value: 'C', label: 'Cuti' },
  { value: 'CM', label: 'Cuti menikah' },
  { value: 'CML', label: 'Cuti melahirkan' },
  { value: 'ID', label: 'Izin kedukaan' },
  { value: 'S', label: 'Sakit' },
  { value: 'I', label: 'Izin', potong: true },
  { value: 'A', label: 'Alpa', potong: true },
];
export const KODE_SESI = [
  { value: '.', label: 'Hadir' },
  { value: 'PD', label: 'Perjalanan dinas' },
  { value: 'IJK', label: 'Izin jam kerja' },
  { value: 'L', label: 'Telat / pulang cepat', potong: true },
  { value: 'IS', label: 'Izin setengah hari', potong: true },
  { value: 'AS', label: 'Alpa setengah hari', potong: true },
];
const KODE_CUTI = { TAHUNAN: 'C', MENIKAH: 'CM', MELAHIRKAN: 'CML', DUKA: 'ID' };

// ---------- Tanggal (teks YYYY-MM-DD, tanpa zona waktu) ----------
const dua = (n) => String(n).padStart(2, '0');
export const jumlahHari = (bulan) => { const [t, b] = bulan.split('-').map(Number); return new Date(Date.UTC(t, b, 0)).getUTCDate(); };
export const daftarTanggal = (bulan) => Array.from({ length: jumlahHari(bulan) }, (_, i) => `${bulan}-${dua(i + 1)}`);
export const hariMinggu = (tanggal) => new Date(`${tanggal}T00:00:00Z`).getUTCDay() === 0;
const hariBerikut = (tanggal) => { const d = new Date(`${tanggal}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

// ---------- Membaca laporan mesin ("Lap. Detail Absensi") ----------
const isi = (sel) => String(sel ?? '').trim();
const ambilJam = (teks) => [...isi(teks).matchAll(/(\d{1,2}):(\d{2})(?::\d{2})?/g)]
  .filter((m) => Number(m[1]) < 24 && Number(m[2]) < 60).map((m) => `${dua(Number(m[1]))}:${m[2]}`);
const setelahLabel = (baris, pola) => {
  for (let i = 0; i < baris.length; i++) {
    const m = isi(baris[i]).match(pola);
    if (!m) continue;
    if (m[1]) return m[1].trim(); // "ID: 12" dalam satu sel
    for (let j = i + 1; j < baris.length; j++) {
      const v = isi(baris[j]);
      if (v) return /:$/.test(v) ? '' : v; // sel berikutnya sudah label lain = kosong
    }
    return '';
  }
  return null;
};
const POLA_ID = /^(?:ID|No\.? ?ID|User ID)\s*[:：]\s*(\d*)$/i;
const POLA_NAMA = /^(?:Nama|Name)\s*[:：]\s*(.*)$/i;

// Hasil: { mulai, selesai, orang: [{ id, nama, hari: { 'YYYY-MM-DD': ['08:03', ...] } }] } atau null bila bukan laporan absen
export function bacaLaporanMesin(baris) {
  let mulai = null, selesai = null, kolom = null, orang = null;
  const daftar = [];
  for (const b of baris) {
    const teks = b.map(isi).join(' ');
    const rentang = !mulai && teks.match(/(\d{4})[-/](\d{2})[-/](\d{2})\s*(?:~|s\/d|-|–)\s*(\d{4})[-/](\d{2})[-/](\d{2})/);
    if (rentang) { mulai = rentang.slice(1, 4).join('-'); selesai = rentang.slice(4, 7).join('-'); continue; }

    const id = setelahLabel(b, POLA_ID);
    if (id !== null) {
      // Orang yang sama bisa muncul lagi di halaman laporan berikutnya: digabung, bukan jadi dua
      orang = daftar.find((o) => /^\d+$/.test(id) && o.id === Number(id)) || null;
      if (!orang && /^\d+$/.test(id)) {
        orang = { id: Number(id), nama: setelahLabel(b, POLA_NAMA) || '', hari: {} };
        daftar.push(orang);
      }
      continue;
    }

    // Baris nomor tanggal: dicocokkan berurutan ke tanggal periode (juga untuk periode 26–25)
    const angka = b.map((v, i) => [i, isi(v)]).filter(([, v]) => v);
    if (mulai && angka.length >= 1 && angka.every(([, v]) => /^\d{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 31)) {
      const baru = {};
      let tgl = mulai;
      for (const [i, v] of angka) {
        while (tgl <= selesai && Number(tgl.slice(8)) !== Number(v)) tgl = hariBerikut(tgl);
        if (tgl > selesai) break;
        baru[i] = tgl;
        tgl = hariBerikut(tgl);
      }
      if (Object.keys(baru).length >= Object.keys(kolom || {}).length) kolom = baru; // bukan nomor halaman
      continue;
    }

    if (orang && kolom) {
      b.forEach((v, i) => {
        const jam = ambilJam(v);
        if (jam.length && kolom[i]) orang.hari[kolom[i]] = [...(orang.hari[kolom[i]] || []), ...jam];
      });
    }
  }
  return mulai && kolom && daftar.length ? { mulai, selesai, orang: daftar } : null;
}

// ---------- Kode per hari ----------
export function jamPerSesi(jam = []) {
  const urut = jam.filter((j) => j >= AWAL_HARI).sort();
  return {
    pagi: urut.find((j) => j < '12:00') || null,
    siang: urut.find((j) => j >= '12:30' && j < '15:30') || null,
    sore: urut.filter((j) => j >= '15:30').at(-1) || null,
  };
}

const adaJam = (jam) => jam.some((j) => j >= AWAL_HARI);
const KOSONG = { pagi: '', siang: '', sore: '' };

// aturan: hasil susunAturan
// hari.belumSelesai = absen mesinnya belum sampai jam pulang tanggal itu: yang belum ada tidak ditanyakan dulu
// hari.belumMasuk = di luar masa kerja orang itu (sebelum mulai kerja atau sesudah keluar). Bila ternyata ada sidik jari atau koreksi, harinya tetap dihitung
// hari: { libur, toleransi_pagi, toleransi_siang, toleransi_sore }; cuti: jenisCuti yang disetujui pada tanggal itu
export function kodeHari({ jam = [], koreksi = {}, hari = {}, cuti = null, tanpaMesin = false, aturan = ATURAN }) {
  if (hari.libur) return { ...KOSONG, libur: true, periksa: false };
  if (koreksi.kode_hari) return { ...KOSONG, pagi: koreksi.kode_hari, penuh: true, periksa: false, dikoreksi: true };

  const ada = adaJam(jam);
  const adaKoreksi = SESI.some(({ kunci }) => koreksi[kunci]);
  if (!ada && !adaKoreksi && hari.belumMasuk) return { ...KOSONG, belumMasuk: true, periksa: false };
  if (!ada && !adaKoreksi && KODE_CUTI[cuti]) return { ...KOSONG, pagi: KODE_CUTI[cuti], penuh: true, periksa: false, dariCuti: true };
  if (!ada && !adaKoreksi && !tanpaMesin && hari.belumSelesai) return { ...KOSONG, periksa: false };
  if (!ada && !adaKoreksi && !tanpaMesin) return { pagi: '?', siang: '?', sore: '?', kosong: true, periksa: true };

  const waktu = jamPerSesi(jam);
  const setengah = SESI.some(({ kunci }) => ['AS', 'IS'].includes(koreksi[kunci]));
  const hasil = {};
  for (const { kunci } of SESI) {
    const t = waktu[kunci];
    if (koreksi[kunci]) hasil[kunci] = koreksi[kunci];
    else if (!aturan[kunci]) hasil[kunci] = '';
    else if (tanpaMesin && !ada) hasil[kunci] = '.';
    else if (hari[`toleransi_${kunci}`]) hasil[kunci] = '.';
    else if (!t) hasil[kunci] = setengah || hari.belumSelesai ? '' : '?'; // bagian hari yang sudah dijelaskan AS/IS tidak ditanyakan lagi
    else hasil[kunci] = (kunci === 'sore' ? t < aturan.sore.batas : t > aturan[kunci].batas) ? 'L' : '.';
  }
  return { ...hasil, dikoreksi: adaKoreksi, periksa: SESI.some(({ kunci }) => hasil[kunci] === '?') };
}

// ---------- Rekap sebulan ----------
export function hitungRekap(daftarHari, dasar, aturan = ATURAN) {
  const n = { C: 0, S: 0, I: 0, IS: 0, A: 0, AS: 0, pagi: 0, siang: 0, sore: 0, periksa: 0 };
  for (const h of daftarHari) {
    if (h.libur) continue;
    if (h.kosong) { n.periksa += 1; continue; }
    if (h.penuh) { if (h.pagi in n) n[h.pagi] += 1; continue; }
    for (const { kunci } of SESI) {
      if (h[kunci] === 'L') n[kunci] += 1;
      if (h[kunci] === 'IS' || h[kunci] === 'AS') n[h[kunci]] += 1;
      if (h[kunci] === '?') n.periksa += 1;
    }
  }
  const potIzin = Math.round((dasar / PEMBAGI_IZIN) * (n.I + n.IS / 2));
  const potAlpa = Math.round((dasar * PERSEN_ALPA * (n.A + n.AS / 2)) / 100);
  const potTelat = SESI.reduce((t, { kunci }) => t + n[kunci] * (aturan[kunci]?.potongan || 0), 0);
  return { ...n, potIzin, potAlpa, potTelat, total: potIzin + potAlpa + potTelat };
}

// ---------- Satu bulan untuk semua orang (dipakai Rekap Absen dan Gaji Bulanan) ----------
export const kunciHari = (id, tanggal) => `${id}|${tanggal}`;

// Berapa orang yang absen per tanggal dan per bulan
function hitungHadir(jam) {
  const perHari = {}, perBulan = {};
  for (const [k, j] of Object.entries(jam)) {
    if (!adaJam(j)) continue;
    const [id, t] = k.split('|');
    perHari[t] = (perHari[t] || 0) + 1;
    (perBulan[t.slice(0, 7)] ||= new Set()).add(id);
  }
  return { perHari, perBulan };
}
// SAKTI: Satu-dua orang yang absen saat tanggal merah tidak menjadikan hari itu hari kerja bagi semua orang.
// Batasnya sepersepuluh supaya hari kerja yang mesinnya sebagian mati tidak ikut dianggap libur; admin bisa mengubahnya.
const sepi = ({ perHari, perBulan }, t) => (perHari[t] || 0) <= (perBulan[t.slice(0, 7)]?.size || 0) / 10;

// Tanggal terakhir di tiap mesin, dan apakah sudah ada absen sore (belum ada = ditarik sebelum jam pulang)
export function akhirPerMesin(jam) {
  const akhir = {};
  for (const j of jam) {
    if (!adaJam(j.jam)) continue;
    const sore = Boolean(jamPerSesi(j.jam).sore), a = akhir[j.mesin];
    if (!a || j.tanggal > a.tanggal) akhir[j.mesin] = { tanggal: j.tanggal, sore };
    else if (j.tanggal === a.tanggal) a.sore ||= sore;
  }
  return akhir;
}

// SAKTI: Mesin Induk dan Pos ditarik di waktu yang berbeda. Batas "belum ada absennya" mengikuti mesin orangnya,
// supaya file Pos yang lebih baru tidak membuat karyawan Induk terlihat tidak masuk.
// data.tutup = tanggal tutup buku (kosong = akhir bulan). Hari sesudahnya diperlakukan seperti libur: tidak dihitung dan tidak ditanyakan.
// data: hasil muatAbsen (payroll.js); orang: [{ id, gaji, tanpaMesin, aturan, tanggal_masuk, tanggal_keluar }]
export function hitungBulan(data, bulan, orang) {
  const tanggal = daftarTanggal(bulan), tutup = data.tutup || tanggal.at(-1), dihitung = tanggal.filter((t) => t <= tutup);
  const hadir = hitungHadir(data.jam);
  const sampai = dihitung.filter((t) => hadir.perHari[t]).at(-1) || null;
  const belumSelesai = (id, t) => (data.mesinOrang[id] || []).every((m) => { const a = data.akhirMesin[m]; return !a || t > a.tanggal || (t === a.tanggal && !a.sore); });
  const hari = Object.fromEntries(tanggal.map((t) => {
    const h = data.hari[t] || {};
    if (t > tutup) return [t, { keterangan: 'Setelah tutup buku', libur: true, lewatTutup: true }];
    return [t, { ...h, libur: h.libur ?? (hariMinggu(t) || sepi(hadir, t)) }];
  }));
  const belumDiatur = (t) => !hariMinggu(t) && data.hari[t]?.libur == null;
  const catatan = {
    sampai,
    belumLengkap: Object.entries(data.akhirMesin).filter(([, a]) => a.tanggal <= tutup && (!a.sore || a.tanggal < sampai)).map(([mesin, a]) => ({ mesin, ...a })),
    belumAda: sampai ? dihitung.filter((t) => t > sampai && belumDiatur(t)) : [],
    liburOtomatis: sampai ? dihitung.filter((t) => t <= sampai && belumDiatur(t) && hari[t].libur).map((t) => ({ tanggal: t, jumlah: hadir.perHari[t] || 0 })) : [],
    jumlahOrang: hadir.perBulan[bulan]?.size || 0,
  };
  const baris = orang.map((o) => {
    const kode = tanggal.map((t) => { const k = kunciHari(o.id, t); return kodeHari({ jam: data.jam[k], koreksi: data.koreksi[k], hari: { ...hari[t], belumSelesai: belumSelesai(o.id, t), belumMasuk: t < (o.tanggal_masuk || '') || Boolean(o.tanggal_keluar && t > o.tanggal_keluar) }, cuti: data.cuti[k], tanpaMesin: o.tanpaMesin, aturan: o.aturan }); });
    const khusus = data.dasar[o.id];
    const dasar = khusus ? khusus.dasar : o.gaji;
    return { o, kode, dasar, khusus, n: hitungRekap(kode, dasar, o.aturan) };
  });
  return { hari, baris, catatan };
}

const menitJam = (j) => Number(j.slice(0, 2)) * 60 + Number(j.slice(3));

// Daftar telat dan pulang cepat dari hasil hitungBulan: per orang (dengan tanggal, jam, dan menitnya),
// dan `bersama` = sesi yang telatnya ramai-ramai, biasanya karena satu sebab (hujan, acara) dan bukan salah orangnya
export function daftarTelat({ baris }, bulan, jam) {
  const tanggal = daftarTanggal(bulan), ramai = {};
  const orang = baris.map(({ o, kode, n }) => {
    const aturan = o.aturan || ATURAN, rincian = [], hadir = { pagi: 0, siang: 0, sore: 0 };
    kode.forEach((h, i) => {
      if (h.libur || h.penuh || h.kosong) return;
      const waktu = jamPerSesi(jam[kunciHari(o.id, tanggal[i])]);
      for (const { kunci } of SESI) {
        if (h[kunci] !== 'L' && h[kunci] !== '.') continue;
        const r = (ramai[`${tanggal[i]}|${kunci}`] ||= { tanggal: tanggal[i], kunci, telat: 0, hadir: 0 });
        hadir[kunci] += 1; r.hadir += 1;
        if (h[kunci] !== 'L') continue;
        r.telat += 1;
        const j = waktu[kunci], batas = aturan[kunci]?.batas;
        rincian.push({ tanggal: tanggal[i], kunci, jam: j, batas, menit: j && batas ? Math.abs(menitJam(j) - menitJam(batas)) : null, potongan: aturan[kunci]?.potongan || 0 });
      }
    });
    // Lewat batas di hampir semua hari: lebih mungkin jam kerjanya memang berbeda. Yang potongannya Rp0 tidak perlu diperingatkan
    const selalu = SESI.filter(({ kunci }) => aturan[kunci]?.potongan && hadir[kunci] >= 5 && n[kunci] >= hadir[kunci] * 0.8).map(({ kunci }) => kunci);
    return { o, n, rincian, hadir, selalu, menit: rincian.reduce((t, r) => t + (r.menit || 0), 0) };
  }).filter((x) => x.rincian.length).sort((a, b) => b.n.potTelat - a.n.potTelat || b.rincian.length - a.rincian.length);
  const bersama = Object.values(ramai).filter((r) => r.telat >= 4 && r.telat >= r.hadir * 0.4).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  return { orang, bersama };
}

// Hari cuti (C) per bulan selama setahun: { id: [jan, ..., des] }.
// Cuti yang sudah disetujui ikut dihitung walau absen bulan itu belum diunggah.
export function hitungCutiSetahun(data, tahun, orang) {
  const terakhir = {}, hadir = hitungHadir(data.jam);
  for (const t of Object.keys(hadir.perHari)) { const b = t.slice(0, 7); if (t > (terakhir[b] || '')) terakhir[b] = t; }
  const hasil = Object.fromEntries(orang.map((o) => [o.id, Array(12).fill(0)]));
  for (let b = 0; b < 12; b++) {
    const bulan = `${tahun}-${dua(b + 1)}`;
    for (const t of daftarTanggal(bulan)) {
      const h = data.hari[t] || {};
      const kosong = sepi(hadir, t) && t < (terakhir[bulan] || ''); // hari kerja lain ada absennya = hari ini libur
      if (h.libur ?? (hariMinggu(t) || kosong)) continue;
      for (const o of orang) {
        const k = kunciHari(o.id, t);
        if (kodeHari({ jam: data.jam[k], koreksi: data.koreksi[k], cuti: data.cuti[k], tanpaMesin: o.tanpaMesin }).pagi === 'C') hasil[o.id][b] += 1;
      }
    }
  }
  return hasil;
}
