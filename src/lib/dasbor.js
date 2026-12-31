// Hitungan dasbor penjualan. Tanpa Supabase dan tanpa React, supaya bisa diuji (dasbor.test.js).
// Angkanya harus selalu sama dengan Laporan Penjualan: sumbernya Data SPA, per bulan kalender dari tanggal BASTK.
import { DAFTAR_KATEGORI } from './pilihanBastk.js';
import { TARGET_MARKETING } from './penjualan.js';
import { periodeBulan } from './periode.js';

const besar = (x) => { const t = String(x ?? '').replace(/\s+/g, ' ').trim().toUpperCase(); return t === '-' || t === '0' ? '' : t; };
const unit = (r) => r.unit ?? 1;
const jumlah = (baris) => baris.reduce((n, r) => n + unit(r), 0);
const jumlahOtr = (baris) => baris.reduce((n, r) => n + (r.otr || 0), 0);

// "NEW BEAT STREET" dan "BEAT SPORTY CBS" adalah satu model: BEAT
export const modelMotor = (jenis) => besar(jenis).replace(/^NEW /, '').split(' ')[0].replace(/:$/, '');

// Cara membaca tiap dimensi yang bisa diketuk untuk menyaring dasbor
export const DIMENSI = {
  kategori: (r) => r.kategori || '',
  leasing: (r) => besar(r.leasing),
  model: (r) => modelMotor(r.jenis_motor),
  motor: (r) => besar(r.jenis_motor),
  kecamatan: (r) => besar(r.kecamatan),
  sales: (r) => besar(r.nama_sales),
};

// kecuali: dimensi yang saringannya diabaikan. Tiap daftar mengabaikan saringannya sendiri, supaya pilihan lainnya tetap terlihat.
export const saringBaris = (baris, saring, kecuali = []) => {
  const syarat = Object.entries(saring).filter(([d, nilai]) => nilai !== undefined && !kecuali.includes(d));
  return syarat.length ? baris.filter((r) => syarat.every(([d, nilai]) => DIMENSI[d](r) === nilai)) : baris;
};

// Kelompok terbanyak di atas; jumlah yang sama diurutkan menurut nama, yang kosong paling bawah.
// Kunci bisa berupa angka (tenor), jadi selalu dibandingkan sebagai teks.
export function kelompokkan(baris, ambil) {
  const peta = new Map();
  for (const r of baris) { const k = ambil(r); if (peta.has(k)) peta.get(k).push(r); else peta.set(k, [r]); }
  return [...peta].map(([kunci, isi]) => ({ kunci, unit: jumlah(isi), otr: jumlahOtr(isi), isi })).sort((a, z) => z.unit - a.unit || String(a.kunci || '\uffff').localeCompare(String(z.kunci || '\uffff'), 'id', { numeric: true }));
}

const rata = (isi, kolom) => {
  const ada = isi.filter((r) => r[kolom] > 0), n = jumlah(ada);
  return n ? Math.round(ada.reduce((t, r) => t + r[kolom] * unit(r), 0) / n) : 0;
};
const tenorTersering = (isi) => kelompokkan(isi.filter((r) => r.tenor > 0), (r) => r.tenor)[0]?.kunci || 0;
const hariDalamBulan = (bulan) => { const [t, b] = bulan.split('-').map(Number); return new Date(Date.UTC(t, b, 0)).getUTCDate(); };
export const bulanMundur = (bulan, n) => { const [t, b] = bulan.split('-').map(Number); return new Date(Date.UTC(t, b - 1 - n, 1)).toISOString().slice(0, 7); };

// Bulan yang pertama ditampilkan: bulan ini bila sudah ada penjualan, selain itu bulan terakhir yang punya penjualan
export function bulanAwal(baris, hariIni) {
  const ini = hariIni.slice(0, 7), ada = baris.map((r) => r.tanggal_bastk.slice(0, 7)).filter((b) => b <= ini);
  return ada.reduce((x, b) => (b > x ? b : x), '') || ini;
}

// tutup: { 'YYYY-MM': tanggal tutup buku yang diubah }. sales[].anggota: ikut tampil walau belum menjual.
// baris: Data SPA beberapa bulan. target: [{ kategori, target }] yang berlaku. sales: [{ nama, target, bagian }]. hariIni: 'YYYY-MM-DD'.
export function hitungDasbor({ baris, bulan, saring = {}, target = [], sales = [], tutup = {}, hariIni }) {
  const perBulan = (b) => baris.filter((r) => r.tanggal_bastk.startsWith(b));
  const sebulan = perBulan(bulan), hasil = saringBaris(sebulan, saring);
  const daftar = (...dimensi) => kelompokkan(saringBaris(sebulan, saring, dimensi), DIMENSI[dimensi[0]]);
  const total = jumlah(hasil), jumlahHari = hariDalamBulan(bulan), berjalan = hariIni.startsWith(bulan);
  const hariLewat = berjalan ? Number(hariIni.slice(8)) : jumlahHari;

  // SAKTI: bulan yang masih berjalan dibandingkan dengan tanggal yang sama di bulan lalu, bukan dengan sebulan penuh.
  // Tanpa data bulan lalu tidak ada pembanding: naik dari nol karena datanya belum diimpor bukan kenaikan.
  const lalu = bulanMundur(bulan, 1), semuaLalu = perBulan(lalu);
  const batasLalu = berjalan ? Math.min(hariLewat, hariDalamBulan(lalu)) : hariDalamBulan(lalu);
  const barisLalu = saringBaris(semuaLalu, saring).filter((r) => Number(r.tanggal_bastk.slice(8, 10)) <= batasLalu);

  // Target hanya ada per lokasi, jadi tidak berlaku saat disaring menurut leasing, motor, kecamatan, atau sales
  const targetLokasi = (k) => target.find((x) => x.kategori === k)?.target || 0;
  const hanyaLokasi = Object.entries(saring).every(([d, nilai]) => d === 'kategori' || nilai === undefined);
  const targetBulan = !hanyaLokasi ? 0 : saring.kategori ? targetLokasi(saring.kategori) : DAFTAR_KATEGORI.reduce((n, k) => n + targetLokasi(k), 0);
  const marketing = new Set(sales.filter((s) => s.bagian === 'MARKETING').map((s) => s.nama)), induk = saringBaris(sebulan, saring, ['kategori']).filter((r) => r.kategori === 'BASTK INDUK');
  // SAKTI: Target sales memakai periode insentif, bukan bulan kalender: penjualan setelah tutup buku Desember ikut target Januari.
  // Jumlah unit yang tampil tetap per bulan kalender.
  const targetSales = new Map(sales.map((s) => [s.nama, s.target || 0])), periode = periodeBulan(bulan, tutup), unitTarget = new Map();
  for (const r of saringBaris(baris, saring, ['sales'])) if (r.tanggal_bastk >= periode.jualAwal && r.tanggal_bastk <= periode.tutup) unitTarget.set(DIMENSI.sales(r), (unitTarget.get(DIMENSI.sales(r)) || 0) + unit(r));
  const menjual = daftar('sales'), ada = new Set(menjual.map((s) => s.kunci));
  const daftarSales = [...menjual, ...sales.filter((s) => s.anggota && !ada.has(s.nama)).map((s) => ({ kunci: s.nama, unit: 0, otr: 0, isi: [] })).sort((a, z) => a.kunci.localeCompare(z.kunci))];

  const kredit = hasil.filter((r) => DIMENSI.leasing(r) !== 'CASH');
  const harian = Array.from({ length: jumlahHari }, (_, i) => ({ tanggal: `${bulan}-${String(i + 1).padStart(2, '0')}`, unit: 0, otr: 0, nanti: i + 1 > hariLewat }));
  for (const r of hasil) { const h = harian[Number(r.tanggal_bastk.slice(8, 10)) - 1]; h.unit += unit(r); h.otr += r.otr || 0; }

  return {
    bulan, berjalan, hariLewat, unit: total, otr: jumlahOtr(hasil), unitSebulan: jumlah(sebulan),
    target: targetBulan,
    marketing: { unit: jumlah(induk.filter((r) => marketing.has(DIMENSI.sales(r)))), target: hanyaLokasi ? targetLokasi(TARGET_MARKETING) : 0 },
    pembanding: semuaLalu.length ? { bulan: lalu, sampai: batasLalu, penuh: batasLalu === hariDalamBulan(lalu), unit: jumlah(barisLalu) } : null,
    angsuran: rata(kredit, 'angsuran'), tenorSering: tenorTersering(kredit),
    kredit: jumlah(kredit), cash: total - jumlah(kredit),
    rataHari: hariLewat ? total / hariLewat : 0,
    harian,
    motor: daftar('motor', 'model'), model: daftar('model', 'motor'),
    leasing: daftar('leasing').map((l) => ({ ...l, tenor: tenorTersering(l.isi), angsuran: rata(l.isi, 'angsuran'), dp: rata(l.isi.filter((r) => r.tenor > 0), 'dp_stor') })),
    kecamatan: daftar('kecamatan').map((k) => ({ ...k, terlaris: kelompokkan(k.isi, DIMENSI.motor)[0]?.kunci || '' })),
    periode, sales: daftarSales.map((s) => ({ ...s, target: targetSales.get(s.kunci) || 0, unitTarget: unitTarget.get(s.kunci) || 0 })),
    lokasi: DAFTAR_KATEGORI.map((k) => { const isi = saringBaris(sebulan, saring, ['kategori']).filter((r) => r.kategori === k); return { kunci: k, unit: jumlah(isi), otr: jumlahOtr(isi), target: hanyaLokasi ? targetLokasi(k) : 0 }; }),
    pekerjaan: kelompokkan(hasil, (r) => besar(r.pekerjaan)),
    warna: kelompokkan(hasil, (r) => besar(r.warna)),
    tenor: kelompokkan(kredit, (r) => r.tenor || 0),
    terbaru: [...hasil].sort((a, z) => z.tanggal_bastk.localeCompare(a.tanggal_bastk) || String(z.created_at || '').localeCompare(String(a.created_at || ''))).slice(0, 6),
  };
}

// 12 bulan yang berakhir di `sampai`. Kosong bila baru satu bulan yang punya data: satu titik bukan tren.
export function trenBulanan({ baris, saring = {}, sampai }) {
  const bulan = Array.from({ length: 12 }, (_, i) => bulanMundur(sampai, 11 - i));
  const berisi = bulan.filter((b) => baris.some((r) => r.tanggal_bastk.startsWith(b)));
  if (berisi.length < 2) return [];
  const pilih = saringBaris(baris, saring);
  return bulan.slice(bulan.indexOf(berisi[0])).map((b) => { const isi = pilih.filter((r) => r.tanggal_bastk.startsWith(b)); return { bulan: b, unit: jumlah(isi), otr: jumlahOtr(isi) }; });
}

// "BIAU" → "Biau", "KARYAWAN SWASTA" → "Karyawan Swasta"; singkatan (IRT, PNS) dan angka romawi tetap
export const judulKata = (teks) => String(teks || '').toLowerCase().replace(/\S+/g, (k) => (/^(irt|pns|tni|asn|[ivx]+)$/.test(k) ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)));

// Rp6.241.750.000 → "6,24 miliar"
export function rupiahPendek(n) {
  const [bagi, sebutan] = n >= 1e9 ? [1e9, 'miliar'] : n >= 1e6 ? [1e6, 'juta'] : [1, ''];
  return `${(n / bagi).toLocaleString('id-ID', { maximumFractionDigits: bagi === 1e9 ? 2 : bagi === 1e6 ? 1 : 0 })}${sebutan && ` ${sebutan}`}`;
}
