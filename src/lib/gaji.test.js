import test from 'node:test';
import assert from 'node:assert/strict';
import { gajiSejakMasuk, hitungGaji, labelDurasi, menitLembur, sisaCuti, upahLembur } from './gaji.js';
import { hitungBulan, daftarTanggal, hitungCutiSetahun, kunciHari } from './absensi.js';

// Semua nama dan angka di sini karangan.
const kosong = { jam: {}, koreksi: {}, hari: {}, cuti: {}, dasar: {}, mesinOrang: {}, akhirMesin: {} };

test('lembur: jam x tarif, termasuk lewat tengah malam', () => {
  assert.equal(upahLembur({ mulai: '17:00', selesai: '20:00', tarif: 20000 }), 60000);
  assert.equal(upahLembur({ mulai: '17:00', selesai: '19:30', tarif: 20000 }), 50000);
  assert.equal(menitLembur('22:00', '01:15'), 195);
  assert.equal(labelDurasi(195), '3 jam 15 menit');
});

test('gaji: isian kosong memakai otomatis, isian 0 benar-benar nol', () => {
  const otomatis = { gaji_pokok: 2000000, lembur: 100000, pot_bpjs: 82000, pot_telat: 45000 };
  assert.deepEqual((({ terima, potong, bersih }) => [terima, potong, bersih])(hitungGaji(otomatis)), [2100000, 127000, 1973000]);
  const g = hitungGaji(otomatis, { pot_telat: 0, pot_bpjs: null, insentif_penjualan: 500000, cashbon: 550000, lembur: 9 });
  assert.equal(g.pot_telat, 0);
  assert.equal(g.pot_bpjs, 82000);
  assert.equal(g.lembur, 100000); // lembur hanya dari menu Lembur
  assert.equal(g.bersih, 2600000 - 632000);
});

test('mulai kerja di tengah bulan: gaji pokok per hari kalender', () => {
  const tgl = daftarTanggal('2026-12');
  assert.deepEqual(gajiSejakMasuk(3100000, tgl, '2026-12-08'), { gaji: 2400000, hari: 24, sebulan: 31 });
  for (const masuk of [null, undefined, '2025-03-10', '2026-12-01']) assert.equal(gajiSejakMasuk(3100000, tgl, masuk).gaji, 3100000);
  assert.equal(gajiSejakMasuk(0, tgl, '2026-12-08').gaji, 0);
  assert.deepEqual(gajiSejakMasuk(3100000, tgl, null, '2026-12-15'), { gaji: 1500000, hari: 15, sebulan: 31 });
});

test('sisa cuti dibayar gaji / 30 per hari, tidak pernah minus', () => {
  assert.deepEqual(sisaCuti({ jatah: 12, dipakai: 2, gaji: 3000000 }), { sisa: 10, dibayar: 1000000 });
  assert.deepEqual(sisaCuti({ jatah: 12, dipakai: 14, gaji: 3000000 }), { sisa: -2, dibayar: 0 });
});

test('rekap sebulan: dasar potongan khusus dipakai', () => {
  const data = { ...kosong, jam: { 'a|2026-01-05': ['08:20', '13:00', '17:00'], 'b|2026-01-06': ['08:00', '13:00', '17:00'] }, koreksi: { 'a|2026-01-06': { kode_hari: 'A' } }, dasar: { a: { dasar: 1000000 } } };
  const { baris } = hitungBulan(data, '2026-01', [{ id: 'a', gaji: 2000000 }]);
  assert.deepEqual([baris[0].n.potTelat, baris[0].n.potAlpa], [10000, 100000]);
});

test('cuti setahun: yang disetujui dihitung walau absennya belum ada, tanpa Minggu dan libur', () => {
  const cuti = {};
  for (const t of ['2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09']) cuti[kunciHari('a', t)] = 'TAHUNAN'; // 8 Maret Minggu
  const data = { ...kosong, cuti, hari: { '2026-03-09': { libur: true } }, koreksi: { 'a|2026-01-06': { kode_hari: 'C' } }, jam: { 'b|2026-01-06': ['08:00'] } };
  assert.deepEqual(hitungCutiSetahun(data, 2026, [{ id: 'a' }]).a.slice(0, 3), [1, 0, 2]);
});
