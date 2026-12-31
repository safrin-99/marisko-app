import test from 'node:test';
import assert from 'node:assert/strict';
import { bulanAwal, hitungDasbor, judulKata, modelMotor, rupiahPendek, trenBulanan } from './dasbor.js';
import { hitungLaporan } from './penjualan.js';

let id = 0;
// Penjualan setelah tutup buku Desember (30) masuk target Januari; yang belum menjual tetap tampil bila anggota tim
test('target sales memakai periode insentif dan anggota tanpa penjualan ikut tampil', () => {
  const isi = { sales: [{ nama: 'ANI', target: 7, anggota: true }, { nama: 'NOL', target: 5, anggota: true }, { nama: 'LAIN', target: 5 }], baris: [jual('2026-12-05'), jual('2026-12-31', { unit: 2 }), jual('2027-01-02')] };
  const des = hitungDasbor({ ...isi, bulan: '2026-12', hariIni: '2027-01-10' }), jan = hitungDasbor({ ...isi, bulan: '2027-01', hariIni: '2027-01-10' });
  assert.deepEqual([des.unit, des.sales.map((s) => [s.kunci, s.unit, s.unitTarget])], [3, [['ANI', 3, 1], ['NOL', 0, 0]]]);
  assert.deepEqual(jan.sales.map((s) => [s.kunci, s.unit, s.unitTarget]), [['ANI', 1, 3], ['NOL', 0, 0]]);
});

const jual = (tanggal_bastk, isi = {}) => ({ id: ++id, tanggal_bastk, kategori: 'BASTK INDUK', leasing: 'FIF', jenis_motor: 'BEAT SPORTY CBS', kecamatan: 'BIAU', nama_sales: 'ANI', unit: 1, otr: 20000000, dp_stor: 1000000, tenor: 36, angsuran: 900000, ...isi });
const BARIS = [
  jual('2026-12-01'),
  jual('2026-12-01', { jenis_motor: 'NEW BEAT STREET', leasing: 'ADIRA', angsuran: 1100000 }),
  jual('2026-12-05', { kategori: 'BASTK POS BUOL', leasing: 'CASH', tenor: null, angsuran: 0, dp_stor: 20000000, kecamatan: 'BOKAT', nama_sales: 'BUDI' }),
  jual('2026-12-20', { unit: 3, kecamatan: ' biau ', jenis_motor: 'SCOOPY FASHION' }),
];
const hitung = (x) => hitungDasbor({ baris: BARIS, bulan: '2026-12', hariIni: '2026-12-31', ...x });
const ringkas = (daftar) => daftar.map((d) => [d.kunci, d.unit]);

test('angka dasbor sama dengan Laporan Penjualan', () => {
  const D = hitung(), L = hitungLaporan({ bulan: '2026-12', baris: BARIS, sales: [], target: [] });
  assert.equal(D.unit, L.unit); assert.equal(D.otr, L.otr);
  assert.deepEqual(ringkas(D.motor), L.motor.map((m) => [m.nama, m.unit]));
  assert.deepEqual(ringkas(D.kecamatan), L.kecamatan.map((k) => [k.nama, k.unit]));
  assert.deepEqual(D.harian.map((h) => h.unit), L.harian.map((h) => h.unit));
});

test('kredit, model, dan rincian leasing', () => {
  const D = hitung();
  assert.deepEqual([D.unit, D.kredit, D.cash], [6, 5, 1]);
  assert.deepEqual([D.angsuran, D.tenorSering], [940000, 36]); // cash tidak ikut dirata-rata
  assert.deepEqual(ringkas(D.model), [['BEAT', 3], ['SCOOPY', 3]]);
  const cash = D.leasing.find((l) => l.kunci === 'CASH'), fif = D.leasing.find((l) => l.kunci === 'FIF');
  assert.deepEqual([cash.tenor, cash.angsuran, cash.dp], [0, 0, 0]);
  assert.deepEqual([fif.unit, fif.tenor, fif.angsuran, fif.dp], [4, 36, 900000, 1000000]);
  assert.equal(D.kecamatan[0].terlaris, 'SCOOPY FASHION');
  assert.equal(modelMotor('NEW VARIO EVO 160 ABS'), 'VARIO'); assert.equal(modelMotor('ICON E:'), 'ICON'); assert.equal(modelMotor(''), '');
});

test('saringan menyaring semua daftar kecuali daftarnya sendiri', () => {
  const D = hitung({ saring: { leasing: 'FIF' }, target: [{ kategori: 'BASTK INDUK', target: 10 }] });
  assert.equal(D.unit, 4);
  assert.equal(D.unitSebulan, 6);
  assert.deepEqual(ringkas(D.leasing), [['FIF', 4], ['ADIRA', 1], ['CASH', 1]]);
  assert.deepEqual(ringkas(D.kecamatan), [['BIAU', 4]]);
  assert.equal(D.target, 0); // target hanya per lokasi
  const M = hitung({ saring: { motor: 'NEW BEAT STREET' } });
  assert.equal(M.motor.length, 3); assert.equal(M.unit, 1);
});

test('target mengikuti saringan lokasi', () => {
  const target = [{ kategori: 'BASTK INDUK', target: 10 }, { kategori: 'BASTK POS BUOL', target: 4 }];
  assert.equal(hitung({ target }).target, 14);
  assert.equal(hitung({ target, saring: { kategori: 'BASTK POS BUOL' } }).target, 4);
  assert.deepEqual(hitung({ target }).lokasi.map((l) => [l.unit, l.target]), [[5, 10], [1, 4], [0, 0]]);
});

test('pembanding: tanpa data bulan lalu kosong, bulan berjalan memakai tanggal yang sama', () => {
  assert.equal(hitung().pembanding, null);
  const baris = [...BARIS, jual('2027-01-02'), jual('2027-01-02')];
  const D = hitungDasbor({ baris, bulan: '2027-01', hariIni: '2027-01-02' });
  assert.deepEqual(D.pembanding, { bulan: '2026-12', sampai: 2, penuh: false, unit: 2 });
  assert.equal(D.rataHari, 1);
  assert.deepEqual([D.harian[1].nanti, D.harian[2].nanti], [false, true]);
  assert.equal(hitungDasbor({ baris, bulan: '2027-01', hariIni: '2027-02-10' }).pembanding.unit, 6);
});

test('bulan awal dan tren', () => {
  assert.equal(bulanAwal(BARIS, '2027-01-02'), '2026-12');
  assert.equal(bulanAwal([...BARIS, jual('2027-01-01')], '2027-01-02'), '2027-01');
  assert.equal(bulanAwal([], '2027-01-02'), '2027-01');
  assert.deepEqual(trenBulanan({ baris: BARIS, sampai: '2027-01' }), []);
  assert.deepEqual(trenBulanan({ baris: [...BARIS, jual('2026-10-09')], sampai: '2026-12' }).map((t) => t.unit), [1, 0, 6]);
});

test('sebutan', () => {
  assert.equal(judulKata('LEOK II'), 'Leok II'); assert.equal(judulKata('IRT'), 'IRT'); assert.equal(judulKata('KARYAWAN SWASTA'), 'Karyawan Swasta');
  assert.equal(rupiahPendek(6241750000), '6,24 miliar'); assert.equal(rupiahPendek(1164783), '1,2 juta'); assert.equal(rupiahPendek(950), '950');
});

test('tenor yang jumlahnya sama tidak menggagalkan dasbor, dan data kosong tetap terbaca', () => {
  const baris = [36, 36, 29, 9, 18, 11, 0, null].map((tenor) => jual('2026-12-03', { tenor }));
  baris.push(jual('2026-12-04', { leasing: null, jenis_motor: null, kecamatan: null, nama_sales: null, pekerjaan: null, warna: null, otr: null, unit: null, tenor: null, angsuran: null, dp_stor: null }));
  const D = hitungDasbor({ baris, bulan: '2026-12', hariIni: '2026-12-31' });
  assert.deepEqual(ringkas(D.tenor), [[0, 3], [36, 2], [9, 1], [11, 1], [18, 1], [29, 1]]);
  assert.equal(D.unit, 9);
});

test('penjualan terbaru: tanggal lalu waktu dicatat, dengan id teks seperti di database', () => {
  const baris = [jual('2026-12-30', { id: 'b-1', created_at: '2026-12-30T01:00:00Z' }), jual('2026-12-30', { id: 'a-2', created_at: '2026-12-30T05:00:00Z' }), jual('2026-12-31', { id: 'c-3', created_at: '2026-12-31T01:00:00Z' })];
  assert.deepEqual(hitungDasbor({ baris, bulan: '2026-12', hariIni: '2026-12-31' }).terbaru.map((r) => r.id), ['c-3', 'a-2', 'b-1']);
});
