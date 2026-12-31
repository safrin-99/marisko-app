// Aturan membaca Excel "Data Penjualan", memeriksanya terhadap BASTK dan data SPA yang sudah ada, dan menghitung
// laporan penjualan sebulan. Tanpa Supabase dan tanpa React, supaya bisa diuji (penjualan.test.js).
import { DAFTAR_KATEGORI } from './pilihanBastk.js';

export const LOKASI = { 'BASTK INDUK': 'Dealer Induk', 'BASTK POS BUOL': 'Pos Buol', 'BASTK POS LAKEA': 'Pos Lakea' };
// Sebutan leasing di Excel dealer, supaya admin langsung mengenalinya di laporan
export const LEASING_SINGKAT = { FIF: 'FIF', ADIRA: 'ADMF', MANDALA: 'ADIRA DH MANDALA', CASH: 'CASH' };
export const singkatLeasing = (l) => LEASING_SINGKAT[l] || l || 'Belum diisi';
export const BAGIAN = [{ value: 'CS', label: 'Counter Sales' }, { value: 'MARKETING', label: 'Marketing' }, { value: 'STAF', label: 'Staf' }, { value: 'KANTOR', label: 'Kantor' }];
export const TARGET_CS = 12;
// Bagian dari target Dealer Induk (SQL 31), jadi tidak pernah ditambahkan ke total dealer
export const TARGET_MARKETING = 'MARKETING INDUK';

// Isian target sebulan: total dealer, dua Pos, dan Marketing. Dealer Induk adalah sisanya.
export const isianTarget = (target) => { const t = (k) => target.find((x) => x.kategori === k)?.target || 0, [induk, buol, lakea] = DAFTAR_KATEGORI.map(t); return { total: induk + buol + lakea, buol, lakea, marketing: t(TARGET_MARKETING) }; };
export function susunTarget({ total, buol, lakea, marketing }) {
  const induk = total - buol - lakea;
  if (!total) return { galat: 'Isi target total dealer.' };
  if (induk < 0) return { galat: 'Target kedua Pos melebihi target total dealer.' };
  if (marketing > induk) return { galat: `Target Marketing Induk melebihi target Dealer Induk (${induk} unit).` };
  return { induk, baris: [...DAFTAR_KATEGORI.map((kategori, i) => ({ kategori, target: [induk, buol, lakea][i] })), { kategori: TARGET_MARKETING, target: marketing }] };
}

const rapi = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();
const besar = (x) => { const t = rapi(x).toUpperCase(); return t === '-' || t === '0' ? '' : t; };
const angka = (x) => (typeof x === 'number' ? Math.round(x) : Number(rapi(x).replace(/[^0-9]/g, '')) || 0);
const kode = (x) => besar(x).replace(/\s/g, '');
const kunciKepala = (x) => rapi(x).toUpperCase().replace(/[^A-Z0-9]/g, '');

const tanggalSah = (t, b, h) => {
  const d = new Date(Date.UTC(t, b - 1, h));
  return t >= 2000 && t < 2100 && d.getUTCMonth() === b - 1 && d.getUTCDate() === h ? d.toISOString().slice(0, 10) : '';
};
// Teks hari/bulan/tahun, atau nomor seri tanggal Excel. Selain itu kosong.
export function bacaTanggal(x) {
  if (typeof x === 'number') { const d = new Date(Math.round((x - 25569) * 86400000)); return x > 36526 && x < 73051 ? tanggalSah(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) : ''; }
  const c = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(rapi(x));
  return c ? tanggalSah(c[3].length === 2 ? 2000 + Number(c[3]) : Number(c[3]), Number(c[2]), Number(c[1])) : '';
}

const bacaLeasing = (x) => { const l = besar(x); return l === 'ADMF' ? 'ADIRA' : /MANDALA|MANS[YU]+R/.test(l) ? 'MANDALA' : l; };
const bacaHp = (x) => { const h = rapi(x).replace(/[^0-9]/g, ''); return h.startsWith('8') ? `0${h}` : h; };
const bacaKeterangan = (x) => { const k = besar(x); return /^TIDAK ADA MOTORO?YAKU$/.test(k) ? 'MOTOROYAKU BELUM ADA' : k; };

const KOLOM = {
  no_bastk: ['NOBASTK'], tanggal_bastk: ['TANGGALBASTK', 'TGLBASTK'], leasing: ['LEASING'], nik: ['NIK', 'NOKTP'], pemohon: ['PEMOHON'], nama_stnk: ['NAMASTNK'],
  no_hp1: ['NPHP', 'NOHP', 'NOHP1'], pekerjaan: ['PEKERJAANNAMASTNK', 'PEKERJAAN'], desa: ['DESAKELURAHAN', 'DESA', 'ALAMAT'], kecamatan: ['KECAMATAN'], unit: ['UNIT'], jenis_motor: ['JENISMOTOR'],
  no_rangka: ['NORANGKA'], no_mesin: ['NOMESIN'], type_motor: ['TYPE', 'TIPE'], warna: ['WARNA'], otr: ['OTR'], dp_stor: ['DPSTOR'], dp_gross: ['DPGROSS'], tenor: ['JANGKAWAKTUBLN', 'JANGKAWAKTU', 'TENOR'],
  angsuran: ['ANGSURAN'], subsidi: ['SUBSIDI'], nama_sales: ['SALES', 'NAMASALES'], keterangan: ['KETERANGAN'],
};
const WAJIB = ['no_bastk', 'tanggal_bastk', 'leasing', 'pemohon', 'no_rangka'];

// Satu motor yang ditulis dua cara di Excel; tanpa ini tarif insentifnya tidak ketemu
const bacaMotor = (x) => besar(x).replace('STYLO 160 ABS 160 ACC', 'STYLO 160 ABS ACC');

// Satu sheet → { nama, kategori, baris: [{ nomorBaris, data }], cadangan } atau null bila bukan data penjualan
export function bacaSheetPenjualan({ nama, nilai }) {
  const k = nilai.slice(0, 15).findIndex((b) => b.some((s) => kunciKepala(s) === 'NOBASTK') && b.some((s) => kunciKepala(s) === 'PEMOHON'));
  if (k < 0) return null;
  // Judul bisa dua baris (Alamat → Desa, Kecamatan); baris kedua hanya dipakai bila bukan baris data
  const judul = [nilai[k], ...(rapi(nilai[k + 1]?.[0]) ? [] : [nilai[k + 1] || []])].map((b) => Array.from(b, kunciKepala));
  const letak = {};
  for (const [kolom, sebutan] of Object.entries(KOLOM)) {
    for (const s of sebutan) { const i = judul.map((b) => b.indexOf(s)).find((n) => n >= 0); if (i !== undefined) { letak[kolom] = i; break; } }
  }
  if (WAJIB.some((w) => letak[w] === undefined)) return null;
  // SAKTI: di sheet Pos, judul kolom sales kosong. Letaknya selalu tepat setelah Subsidi.
  if (letak.nama_sales === undefined && letak.subsidi !== undefined && !judul[0][letak.subsidi + 1]) letak.nama_sales = letak.subsidi + 1;

  const kategori = /LAKEA/i.test(nama) ? 'BASTK POS LAKEA' : /BUOL/i.test(nama) ? 'BASTK POS BUOL' : 'BASTK INDUK';
  const baris = [];
  let cadangan = 0;
  nilai.slice(k + 1).forEach((b, i) => {
    const s = (kolom) => (letak[kolom] === undefined ? '' : b[letak[kolom]]);
    const nomor = besar(s('no_bastk')), pemohon = besar(s('pemohon')), rangka = kode(s('no_rangka'));
    if (i < judul.length - 1) return;
    if (!rangka && !(nomor && pemohon)) { if (/^\d+/.test(nomor)) cadangan += 1; return; }
    const hp2 = letak.no_hp1 !== undefined && !judul[0][letak.no_hp1 + 1] ? b[letak.no_hp1 + 1] : '';
    baris.push({ nomorBaris: k + i + 2, data: {
      kategori, no_bastk: nomor, tanggal_bastk: bacaTanggal(s('tanggal_bastk')), leasing: bacaLeasing(s('leasing')), nik: besar(s('nik')).replace(/\D/g, ''), pemohon, nama_stnk: besar(s('nama_stnk')) || pemohon,
      no_hp1: bacaHp(s('no_hp1')), no_hp2: bacaHp(hp2), pekerjaan: besar(s('pekerjaan')), desa: besar(s('desa')), kecamatan: besar(s('kecamatan')), unit: angka(s('unit')) || 1, jenis_motor: bacaMotor(s('jenis_motor')),
      no_rangka: rangka, no_mesin: kode(s('no_mesin')), type_motor: besar(s('type_motor')), warna: besar(s('warna')), otr: angka(s('otr')), dp_stor: angka(s('dp_stor')), dp_gross: angka(s('dp_gross')),
      tenor: angka(s('tenor')) || null, angsuran: angka(s('angsuran')), subsidi: angka(s('subsidi')), nama_sales: besar(s('nama_sales')), keterangan: bacaKeterangan(s('keterangan')),
    } });
  });
  return { nama, kategori, baris, cadangan };
}

const LABEL = {
  tanggal_bastk: 'Tanggal', leasing: 'Leasing', nik: 'NIK', pemohon: 'Pemohon', nama_stnk: 'Nama STNK', no_hp1: 'No. HP 1', no_hp2: 'No. HP 2', pekerjaan: 'Pekerjaan', desa: 'Desa', kecamatan: 'Kecamatan', unit: 'Unit',
  jenis_motor: 'Jenis Motor', no_rangka: 'No. Rangka', no_mesin: 'No. Mesin', type_motor: 'Type', warna: 'Warna', otr: 'OTR', dp_stor: 'DP Stor', dp_gross: 'DP Gross', tenor: 'Tenor', angsuran: 'Angsuran', subsidi: 'Subsidi',
  nama_sales: 'Sales', keterangan: 'Keterangan',
};
// "0009" di Excel dan "0009/MP/LK/XII/2026" di aplikasi adalah nomor yang sama
export const nomorInti = (no) => rapi(no).split('/')[0].trim().toUpperCase().replace(/^0+(?=.)/, '');
// SAKTI: nomor BASTK bisa berulang di tahun lain, jadi tahun ikut menentukan. Sama dengan indeks unik di SQL 20.
const kunciSpa = (d) => `${d.kategori}|${nomorInti(d.no_bastk)}|${d.tanggal_bastk.slice(0, 4)}`;
const jarakHari = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
const tampilTanggal = (t) => t.split('-').reverse().join('/');

// Status tiap baris: galat (tidak bisa disimpan) | baru | sama (sudah tersimpan) | beda (sudah ada, isinya lain)
export function periksaImpor(baris, bastk, spa, hariIni) {
  const kelompok = (daftar, ambil) => daftar.reduce((m, x) => { const k = ambil(x); if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); return m; }, new Map());
  const nomorFile = kelompok(baris, (b) => `${b.data.kategori}|${nomorInti(b.data.no_bastk)}`), rangkaFile = kelompok(baris, (b) => b.data.no_rangka);
  const bastkNomor = kelompok(bastk, (b) => `${b.kategori}|${nomorInti(b.noSurat)}`);
  const spaBastk = new Map(spa.filter((s) => s.bastk_id).map((s) => [s.bastk_id, s])), spaKunci = new Map(spa.map((s) => [kunciSpa(s), s])), spaRangka = new Map(spa.filter((s) => s.no_rangka).map((s) => [s.no_rangka, s]));

  return baris.map(({ data, ...asal }) => {
    const galat = [], catatan = [];
    if (!data.no_bastk) galat.push('Nomor BASTK kosong');
    if (!data.tanggal_bastk) galat.push('Tanggal BASTK tidak terbaca');
    else if (data.tanggal_bastk > hariIni) galat.push(`Tanggal ${tampilTanggal(data.tanggal_bastk)} belum terjadi`);
    if (!data.leasing) galat.push('Leasing kosong');
    if (!data.pemohon) galat.push('Pemohon kosong');
    // Tanggal yang tidak terbaca dibandingkan tanpa tahun, supaya nomor gandanya tetap ketahuan
    const tahun = data.tanggal_bastk.slice(0, 4);
    const senomor = data.no_bastk ? nomorFile.get(`${data.kategori}|${nomorInti(data.no_bastk)}`).filter((b) => !tahun || !b.data.tanggal_bastk || b.data.tanggal_bastk.startsWith(tahun)).length : 0;
    if (senomor > 1) galat.push('Nomor BASTK ganda di file');
    if (data.no_rangka && rangkaFile.get(data.no_rangka).length > 1) galat.push('No. rangka ganda di file');
    if (galat.length) return { ...asal, data: { ...data, bastk_id: null }, status: 'galat', galat, catatan, beda: [] };

    const calon = (bastkNomor.get(`${data.kategori}|${nomorInti(data.no_bastk)}`) || []).filter((b) => !b.tglSerah || jarakHari(b.tglSerah, data.tanggal_bastk) <= 60);
    const b = calon.find((x) => kode(x.noRangka) === data.no_rangka) || calon[0];
    if (!b) catatan.push('BASTK tidak ada di aplikasi');
    else {
      if (b.tglSerah && b.tglSerah !== data.tanggal_bastk) catatan.push(`Tanggal ${tampilTanggal(data.tanggal_bastk)}, di BASTK ${tampilTanggal(b.tglSerah)}`);
      if (b.jenisPembiayaan && b.jenisPembiayaan !== data.leasing) catatan.push(`Leasing ${singkatLeasing(data.leasing)}, di BASTK ${singkatLeasing(b.jenisPembiayaan)}`);
      if (b.noRangka && kode(b.noRangka) !== data.no_rangka) catatan.push(`No. rangka ${data.no_rangka || 'kosong'}, di BASTK ${kode(b.noRangka)}`);
      if (b.noMesin && kode(b.noMesin) !== data.no_mesin) catatan.push(`No. mesin ${data.no_mesin || 'kosong'}, di BASTK ${kode(b.noMesin)}`);
    }
    if (data.nik && data.nik.length !== 16) catatan.push(`NIK ${data.nik.length} angka, seharusnya 16`);
    if (data.no_hp1 && !/^08\d{8,11}$/.test(data.no_hp1)) catatan.push(`No. HP ${data.no_hp1} tidak wajar`);
    if (!data.nama_sales) catatan.push('Sales kosong');

    const baru = { ...data, bastk_id: b?.id || null, no_bastk: b?.noSurat || data.no_bastk };
    const lama = (b && spaBastk.get(b.id)) || spaKunci.get(kunciSpa(data));
    if (!lama) {
      if (data.no_rangka && spaRangka.has(data.no_rangka)) catatan.push(`No. rangka sudah dipakai SPA BASTK ${spaRangka.get(data.no_rangka).no_bastk}`);
      return { ...asal, data: baru, status: 'baru', galat, catatan, beda: [] };
    }
    // Sel yang kosong di Excel tidak menghapus isi yang sudah ada di aplikasi
    const beda = Object.keys(LABEL).filter((x) => data[x] && String(data[x]) !== String(lama[x] ?? '')).map((x) => ({ kolom: LABEL[x], lama: String(lama[x] ?? '') || 'kosong', baru: String(data[x]) }));
    const gabung = { ...baru, ...Object.fromEntries(Object.keys(LABEL).map((x) => [x, data[x] || (lama[x] ?? data[x])])), id: lama.id, bastk_id: lama.bastk_id || baru.bastk_id, no_bastk: lama.no_bastk };
    return { ...asal, data: gabung, status: beda.length ? 'beda' : 'sama', galat, catatan, beda };
  });
}

export const siapSimpan = (hasil, perbarui) => hasil.filter((h) => h.status === 'baru' || (perbarui && h.status === 'beda')).map((h) => h.data);

// Laporan satu bulan. Baris tanpa nama sales tetap dihitung, supaya jumlah per sales selalu sama dengan total unit.
export function hitungLaporan({ bulan, baris, sales, target }) {
  const [t, b] = bulan.split('-').map(Number);
  const jumlahHari = new Date(Date.UTC(t, b, 0)).getUTCDate();
  const unit = (r) => r.unit ?? 1;
  const jumlah = (daftar) => daftar.reduce((n, r) => n + unit(r), 0);
  const jenisLeasing = [...new Set([...Object.keys(LEASING_SINGKAT), ...baris.map((r) => r.leasing || '')])];
  const urut = (a, z) => z.unit - a.unit || (a.nama || '\uffff').localeCompare(z.nama || '\uffff');
  const kelompok = (ambil, isi) => [...new Set(baris.map(ambil))].map((nama) => { const r = baris.filter((x) => ambil(x) === nama); return { nama, ...isi(r), unit: jumlah(r) }; }).sort(urut);

  const atur = new Map(sales.map((s) => [s.nama, s]));
  const nama = (r) => besar(r.nama_sales);
  const daftarSales = [...new Set([...baris.map(nama), ...sales.filter((s) => s.target > 0).map((s) => s.nama)])];
  return {
    unit: jumlah(baris),
    otr: baris.reduce((n, r) => n + (r.otr || 0), 0),
    target: isianTarget(target).total,
    marketing: { unit: jumlah(baris.filter((r) => r.kategori === 'BASTK INDUK' && atur.get(nama(r))?.bagian === 'MARKETING')), target: isianTarget(target).marketing },
    lokasi: DAFTAR_KATEGORI.map((kategori) => ({ kategori, unit: jumlah(baris.filter((r) => r.kategori === kategori)), target: target.find((x) => x.kategori === kategori)?.target || 0 })),
    leasing: jenisLeasing.map((kunci) => ({ kunci, unit: jumlah(baris.filter((r) => (r.leasing || '') === kunci)) })),
    sales: daftarSales.map((n) => {
      const r = baris.filter((x) => nama(x) === n), s = atur.get(n);
      return { nama: n, terdaftar: Boolean(s), bagian: s?.bagian || '', target: s?.target || 0, karyawan_id: s?.karyawan_id || null, unit: jumlah(r), leasing: Object.fromEntries(jenisLeasing.map((l) => [l, jumlah(r.filter((x) => (x.leasing || '') === l))])) };
    }).sort(urut),
    motor: kelompok((r) => besar(r.jenis_motor), (r) => Object.fromEntries(DAFTAR_KATEGORI.map((k) => [k, jumlah(r.filter((x) => x.kategori === k))]))),
    kecamatan: kelompok((r) => besar(r.kecamatan), () => ({})),
    harian: Array.from({ length: jumlahHari }, (_, i) => { const tanggal = `${bulan}-${String(i + 1).padStart(2, '0')}`; return { tanggal, unit: jumlah(baris.filter((r) => r.tanggal_bastk === tanggal)) }; }),
  };
}

// Nama panggilan di Excel (mis. MILA) → karyawan, hanya bila tepat satu nama yang mengandungnya
export function tebakKaryawan(nama, karyawan) {
  if (nama.length < 3) return null;
  const cocok = karyawan.filter((k) => k.nama.toUpperCase().includes(nama));
  return cocok.length === 1 ? cocok[0] : null;
}
export const bagianDariJabatan = (jabatan) => (/MARKETING/i.test(jabatan) ? 'MARKETING' : /COUNTER|\bCS\b/i.test(jabatan) ? 'CS' : 'STAF');
