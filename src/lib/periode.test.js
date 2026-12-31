import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungBulan, daftarTanggal } from './absensi.js';
import { bulanBerjalan, periodeBulan, tutupBawaan } from './periode.js';

const p = (bulan, atur) => { const { jualAwal, tutup } = periodeBulan(bulan, atur); return [jualAwal, tutup]; };

test('Desember ditutup tanggal 30, penjualan tanggal 31 masuk Januari', () => {
  assert.deepEqual(p('2026-12'), ['2026-12-01', '2026-12-30']);
  assert.deepEqual(p('2027-01'), ['2026-12-31', '2027-01-31']);
  assert.deepEqual(p('2027-02'), ['2027-02-01', '2027-02-28']);
  assert.equal(tutupBawaan('2028-02'), '2028-02-29');
});

test('tanggal tutup yang diubah menggeser awal bulan berikutnya', () => {
  assert.deepEqual(p('2026-12', { '2026-12': '2026-12-31' }), ['2026-12-01', '2026-12-31']);
  assert.deepEqual(p('2027-01', { '2026-12': '2026-12-31' }), ['2027-01-01', '2027-01-31']);
  assert.deepEqual(p('2027-04', { '2027-03': '2027-03-28' }), ['2027-03-29', '2027-04-30']);
});

test('setelah tutup buku, bulan berjalan sudah bulan berikutnya', () => {
  assert.deepEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-31', '2027-02-28'].map((t) => bulanBerjalan(t)), ['2026-12', '2027-01', '2027-01', '2027-01', '2027-02']);
});

test('setiap tanggal masuk tepat satu periode', () => {
  const kena = {};
  for (let b = 0; b < 26; b += 1) {
    const bulan = new Date(Date.UTC(2026, b, 1)).toISOString().slice(0, 7), [awal, tutup] = p(bulan, { '2026-05': '2026-05-20' });
    for (let d = new Date(`${awal}T00:00:00Z`); d.toISOString().slice(0, 10) <= tutup; d.setUTCDate(d.getUTCDate() + 1)) { const t = d.toISOString().slice(0, 10); kena[t] = (kena[t] || 0) + 1; }
  }
  assert.ok(Object.values(kena).every((n) => n === 1));
  assert.equal(Object.keys(kena).filter((t) => t >= '2026-01-01' && t <= '2027-12-31').length, 730);
});

test('absen setelah tutup buku tidak dihitung dan tidak ditanyakan', () => {
  const aturan = { pagi: { batas: '08:15', potongan: 10000 }, siang: { batas: '13:30', potongan: 5000 }, sore: { batas: '17:00', potongan: 10000 } };
  const jam = Object.fromEntries(daftarTanggal('2026-12').map((t) => [`a|${t}`, t.endsWith('31') ? ['09:00'] : ['08:00', '13:00', '17:00']]));
  const data = { jam, koreksi: { 'a|2026-12-31': { kode_hari: 'A' } }, hari: {}, cuti: {}, dasar: {}, mesinOrang: { a: ['INDUK'] }, akhirMesin: { INDUK: { tanggal: '2026-12-31', sore: false } } };
  const orang = [{ id: 'a', gaji: 3000000, aturan }];
  const tutup = hitungBulan({ ...data, tutup: '2026-12-30' }, '2026-12', orang), penuh = hitungBulan(data, '2026-12', orang);
  assert.deepEqual([tutup.baris[0].n.total, tutup.baris[0].n.periksa, tutup.catatan.sampai, tutup.catatan.belumLengkap.length], [0, 0, '2026-12-30', 0]);
  assert.equal(penuh.baris[0].n.potAlpa, 300000);
});
