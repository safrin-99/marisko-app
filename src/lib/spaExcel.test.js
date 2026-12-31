import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import { read, utils } from '@e965/xlsx';
import { buatSpa, namaMotor, susunSpa } from './spaExcel.js';
import { bacaSheetPenjualan, periksaImpor } from './penjualan.js';

// Semua nama dan angka di file ini karangan.
const TEMPLAT = readFileSync(new URL('../../public/templat-spa.xlsx', import.meta.url));
let n = 0;
const jual = (isi = {}) => { n += 1; return { id: `u${n}`, bastk_id: null, kategori: 'BASTK INDUK', no_bastk: `${7000 + n}/MP/BL/XII/2026`, tanggal_bastk: '2026-12-02', leasing: 'FIF', nik: '7200000000000001', pemohon: `KARANGAN ${n}`, nama_stnk: `KARANGAN ${n}`, no_hp1: '081200000001', no_hp2: '', pekerjaan: 'PETANI', desa: 'DESA A', kecamatan: 'BIAU', unit: 1, jenis_motor: 'BEAT SPORTY CBS', no_rangka: `MH${n}`, no_mesin: `JM${n}`, type_motor: 'T', warna: 'BLACK', otr: 20000000, dp_stor: 500000, dp_gross: 2000000, tenor: 36, angsuran: 900000, subsidi: 700000, nama_sales: 'ANI', keterangan: '', ...isi }; };
const BARIS = [
  ...Array.from({ length: 80 }, () => jual()), // lebih banyak dari baris bawaan mana pun di lembar Pos
  jual({ leasing: 'CASH', dp_stor: 19000000, dp_gross: 0, tenor: null, angsuran: 0, subsidi: 0, nama_sales: 'KANTOR', keterangan: 'MOTOROYAKU BELUM ADA', tanggal_bastk: '2026-12-20' }),
  jual({ nama_sales: '', leasing: 'ADIRA', nama_stnk: 'NAMA LAIN & <LAIN>' }),
  ...Array.from({ length: 60 }, () => jual({ kategori: 'BASTK POS BUOL', nama_sales: 'BUDI', leasing: 'MANDALA', kecamatan: 'BOKAT', jenis_motor: 'NEW BEAT STREET' })),
  jual({ kategori: 'BASTK POS BUOL', nama_sales: 'ANI' }),
  jual({ kategori: 'BASTK POS LAKEA', no_bastk: '0009/MP/LK/XII/2026', nama_sales: 'CITRA' }),
];
const SALES = [{ nama: 'ANI', bagian: 'CS', target: 12, karyawan_id: 'a' }, { nama: 'BUDI', bagian: 'MARKETING', target: 5, karyawan_id: 'b' }, { nama: 'CITRA', bagian: 'MARKETING', target: 5, karyawan_id: 'c' }, { nama: 'KANTOR', bagian: 'KANTOR', target: 0, karyawan_id: null }, { nama: 'DODI', bagian: 'MARKETING', target: 7, karyawan_id: 'd' }];
const TARGET = { 'BASTK INDUK': 100, 'BASTK POS BUOL': 50, 'BASTK POS LAKEA': 10 };
const buat = (isi = {}) => buatSpa(JSZip, TEMPLAT, { baris: BARIS, sales: SALES, target: TARGET, bulan: '2026-12', ...isi });
const buka = async (isi) => read(await buat(isi), { type: 'array', cellFormula: true });
const nilai = (b, s, a) => b.Sheets[s][a]?.v;

test('templat tidak memuat data orang', async () => {
  const zip = await JSZip.loadAsync(TEMPLAT), teks = (await Promise.all(Object.values(zip.files).filter((f) => /\.(xml|rels)$/.test(f.name)).map((f) => f.async('string')))).join('');
  assert.doesNotMatch(teks, /\b7[12]\d{14}\b|\bMH1[A-Z0-9]{12,}|\b08\d{9,}/);
});

test('semua unit terhitung di setiap lembar, berapa pun barisnya', async () => {
  const b = await buka(), total = BARIS.length;
  assert.equal(nilai(b, 'TOTAL DEALER+POS', 'D1'), total); assert.equal(nilai(b, 'TOTAL JUALAN MARKETING', 'V5'), total);
  const lap = utils.sheet_to_json(b.Sheets['LAPORAN SALES PE LEASING'], { header: 1 }).find((r) => r[0] === 'TOTAL');
  assert.equal(lap[7], total);
  assert.deepEqual(['B6', 'F84', 'K38'].map((a) => nilai(b, 'DASHBOARD', a)), [total, total, total]);
  assert.equal(nilai(b, 'DASHBOARD', 'V19'), total * 20000000);
  // Rentang rumus mengikuti baris terakhir
  assert.match(b.Sheets['TOTAL JUALAN MARKETING'].H3.f, /\$Y\$3:\$Y\$63/);
  assert.equal(nilai(b, 'DASHBOARD', 'Q50'), '61 / 50');
});

test('hasil ekspor yang diimpor lagi dikenali sama, tidak ada yang berubah', async () => {
  const b = await buka(), daftar = b.SheetNames.map((nama) => bacaSheetPenjualan({ nama, nilai: utils.sheet_to_json(b.Sheets[nama], { header: 1, raw: true, defval: '' }) })).filter((s) => s?.baris.length);
  assert.deepEqual(daftar.map((s) => s.baris.length), [82, 61, 1]);
  const hasil = periksaImpor(daftar.flatMap((s) => s.baris), [], BARIS.filter((r) => r.nama_sales), '2026-12-31');
  assert.deepEqual(hasil.filter((h) => h.status === 'beda').map((h) => h.beda), []);
  assert.equal(hasil.filter((h) => h.status === 'sama').length, BARIS.length - 1);
});

test('susunan sales: dua lokasi tampil dua kali, yang belum menjual tetap ada', () => {
  const s = susunSpa({ baris: BARIS, sales: SALES, target: TARGET, lokasiSales: { DODI: 'BASTK POS BUOL' } });
  assert.deepEqual(s.daftar.buol.map((x) => [x.nama, x.unit]), [['BUDI', 60], ['ANI', 1], ['DODI', 0]]);
  assert.deepEqual(s.daftar.induk.map((x) => [x.nama, x.unit]), [['ANI', 80], ['TANPA NAMA', 1]]);
  assert.equal(s.kantor, 1); assert.equal(s.target.total, 160);
  assert.equal(susunSpa({ baris: BARIS, sales: SALES, target: { ...TARGET, 'MARKETING INDUK': 32 } }).target.marketing, 32); // target bulanan mengalahkan jumlah per orang
});

test('daftar sales yang melebihi templat menambah baris tanpa menimpa jumlahnya', async () => {
  const banyak = Array.from({ length: 20 }, (_, i) => jual({ kategori: 'BASTK POS BUOL', nama_sales: `S${i}` })), b = await buka({ baris: [...BARIS, ...banyak] }), s = 'TOTAL JUALAN MARKETING';
  assert.equal(nilai(b, s, 'F25'), 'JUMLAH'); assert.equal(nilai(b, s, 'H25'), 81); assert.equal(nilai(b, s, 'V5'), BARIS.length + 20); assert.equal(nilai(b, s, 'A14'), 'JUMLAH');
});

test('tanpa target tidak ada galat, dan satu lokasi boleh kosong', async () => {
  const b = await buka({ baris: BARIS.filter((r) => r.kategori === 'BASTK INDUK'), target: {} });
  assert.deepEqual(['H6', 'H7', 'V24'].map((a) => nilai(b, 'DASHBOARD', a)), ['-', 'Sasaran belum diatur', 'Sasaran belum diatur']);
  for (const nama of b.SheetNames) for (const [a, sel] of Object.entries(b.Sheets[nama])) if (sel?.t === 'e') assert.match(a, /^A[Q-V]\d+$/); // hanya #N/A untuk grafik
});

test('nama motor ditulis seperti di Excel dealer', () => {
  assert.deepEqual(['BEAT SPORTY CBS', 'NEW VARIO EVO 160 CBS SP NITRO', 'NEW BEAT SPORTY ISS DELUX', 'VARIO 125 CBS ISS', 'ICON E:', 'CRF 150L'].map(namaMotor), ['Beat Sporty CBS', 'New Vario Evo 160 CBS SP NITRO', 'New Beat Sporty Iss Delux', 'Vario 125 CBS ISS', 'ICON E:', 'CRF 150L']);
});

test('grafik dashboard, poster, dan catatan tetap ada dan sudah berisi', async () => {
  const zip = await JSZip.loadAsync(await buat()), teks = (p) => zip.file(p).async('string');
  assert.equal((await teks('xl/drawings/drawing4.xml')).match(/<c:chart /g).length, 4);
  const grafik = await Promise.all([1, 2, 3, 4].map((i) => teks(`xl/charts/chart${i}.xml`)));
  for (const g of grafik) assert.match(g, /<c:numCache>.*<c:v>/);
  assert.match(grafik[3], /<c:v>Beat Sporty CBS<\/c:v>/);
  assert.match(await teks('xl/drawings/drawing1.xml'), new RegExp(`<a:t>${BARIS.length}</a:t>`)); // angka besar di poster
  assert.match(await teks('xl/drawings/drawing3.xml'), /Gabungan data Induk/);
});
