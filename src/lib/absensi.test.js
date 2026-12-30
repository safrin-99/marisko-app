import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaLaporanMesin, jamPerSesi, kodeHari, hitungRekap, jumlahHari, hariMinggu, susunAturan } from './absensi.js';
import { bacaSlipGaji } from './slipGaji.js';

// Semua nama dan angka di sini karangan.
const tanggal = Array.from({ length: 31 }, (_, i) => String(i + 1));
const laporan = [
  ['Lap. Detail Absensi'],
  ['Waktu Absen', '', '2026-01-01 ~ 2026-01-31', '', 'Tabulasi', '2026-01-31'],
  tanggal,
  ['ID:', '', '7', '', 'Nama:', '', 'CONTOH', '', 'Dept.:', '', 'Perusahaan'],
  ['', '', '08:0313:1017:00', '', '8:20\n13:40\n16:50'],
  ['ID:', '', '9', '', 'Nama:', '', 'KEDUA', 'Dept.:'],
  [],
  ['ID:', '', '', '', 'Nama:', '', '', 'Dept.:'],
  ['08:00'],
];

test('laporan mesin: jam menempel dipisah, tanggal dari kolom, ID kosong dilewati', () => {
  const l = bacaLaporanMesin(laporan);
  assert.equal(l.mulai, '2026-01-01');
  assert.deepEqual(l.orang.map((o) => [o.id, o.nama]), [[7, 'CONTOH'], [9, 'KEDUA']]);
  assert.deepEqual(l.orang[0].hari, { '2026-01-03': ['08:03', '13:10', '17:00'], '2026-01-05': ['08:20', '13:40', '16:50'] });
  assert.deepEqual(l.orang[1].hari, {});
});

test('laporan periode 26–25 menyeberang bulan', () => {
  const l = bacaLaporanMesin([['2026-01-26 ~ 2026-02-25'], ['26', '27', '28', '29', '30', '31', '1', '2'], ['ID: 3', 'Nama: A'], ['08:00', '', '', '', '', '', '', '08:10']]);
  assert.deepEqual(Object.keys(l.orang[0].hari), ['2026-01-26', '2026-02-02']);
});

test('file lain ditolak', () => assert.equal(bacaLaporanMesin([['No.', 'Nama'], ['1', 'A']]), null));

test('batas jam: tepat di batas belum telat', () => {
  assert.deepEqual(jamPerSesi(['13:30', '08:15', '17:00']), { pagi: '08:15', siang: '13:30', sore: '17:00' });
  const k = (jam) => { const h = kodeHari({ jam }); return h.pagi + h.siang + h.sore; };
  assert.equal(k(['08:15', '13:30', '17:00']), '...');
  assert.equal(k(['08:16', '13:31', '16:59']), 'LLL');
  assert.equal(k(['12:05', '08:00', '17:00']), '.?.'); // keluar makan siang bukan absen siang
});

test('jam kosong tidak ditebak dan belum dipotong', () => {
  const h = kodeHari({ jam: ['08:00', '17:00'] });
  assert.equal(h.siang, '?');
  assert.ok(h.periksa);
  assert.equal(hitungRekap([h, kodeHari({})], 3000000, 31).total, 0);
  assert.equal(hitungRekap([h, kodeHari({})], 3000000, 31).periksa, 2);
});

test('koreksi, toleransi, cuti, dan libur', () => {
  assert.equal(kodeHari({ jam: ['09:00', '17:00'], hari: { toleransi_pagi: true, toleransi_siang: true } }).pagi, '.');
  assert.equal(kodeHari({ hari: { toleransi_pagi: true } }).pagi, '?'); // tidak masuk sama sekali tetap ditanyakan
  assert.equal(kodeHari({ cuti: 'TAHUNAN' }).pagi, 'C');
  assert.equal(kodeHari({ cuti: 'LAINNYA' }).pagi, '?');
  assert.equal(kodeHari({ jam: ['08:00', '13:00', '17:00'], cuti: 'TAHUNAN' }).pagi, '.');
  assert.equal(kodeHari({ koreksi: { kode_hari: 'A' }, jam: ['08:00'] }).pagi, 'A');
  assert.equal(kodeHari({ koreksi: { siang: 'AS' }, jam: ['08:00'] }).periksa, false);
  assert.equal(kodeHari({ hari: { libur: true }, koreksi: { kode_hari: 'A' } }).libur, true);
  assert.equal(kodeHari({ tanpaMesin: true }).sore, '.');
});

test('potongan sama dengan rumus Excel', () => {
  const L = { pagi: 'L', siang: 'L', sore: 'L' };
  const r = hitungRekap([L, L, { pagi: 'A', penuh: true }, { pagi: 'AS', siang: '.', sore: '.' }, { pagi: 'I', penuh: true }, { pagi: 'IS', siang: '.', sore: '.' }, { pagi: 'C', penuh: true }], 3100000, 31);
  assert.equal(r.potTelat, 50000);
  assert.equal(r.potAlpa, 310000 + 155000);
  assert.equal(r.potIzin, 100000 + 50000);
  assert.equal(r.C, 1);
  assert.equal(r.total, 50000 + 465000 + 150000);
});

const KELOMPOK = { pagi_batas: '08:30:00', pagi_potongan: 7000, siang_batas: null, siang_potongan: 5000, sore_batas: '16:30:00', sore_potongan: 3000, hanya_kontrak: false };

test('jam kerja per kelompok: sesi tanpa batas tidak ditanyakan dan tidak dipotong', () => {
  const aturan = susunAturan(KELOMPOK, 'TETAP');
  const h = kodeHari({ jam: ['08:31', '16:29'], aturan });
  assert.deepEqual([h.pagi, h.siang, h.sore, h.periksa], ['L', '', 'L', false]);
  assert.equal(kodeHari({ jam: ['08:30', '14:50', '16:30'], aturan }).siang, '');
  assert.equal(hitungRekap([h], 0, 31, aturan).potTelat, 10000);
  assert.equal(kodeHari({ jam: [], aturan }).kosong, true); // tidak masuk seharian tetap ditanyakan
  assert.equal(kodeHari({ tanpaMesin: true, aturan }).siang, '');
});

test('potongan khusus kontrak: karyawan tetap dicatat telat tanpa dipotong', () => {
  const k = { ...KELOMPOK, hanya_kontrak: true }, h = [{ pagi: 'L', siang: '', sore: '.' }];
  const tetap = hitungRekap(h, 0, 31, susunAturan(k, 'TETAP'));
  assert.deepEqual([tetap.pagi, tetap.potTelat], [1, 0]);
  assert.equal(hitungRekap(h, 0, 31, susunAturan(k, 'KONTRAK')).potTelat, 7000);
});

test('jam 00:00 dari mesin bukan absen pagi', () => {
  assert.equal(kodeHari({ jam: ['00:00', '08:40', '13:00', '17:00'] }).pagi, 'L');
  assert.equal(kodeHari({ jam: ['00:00'] }).kosong, true);
});

test('kalender', () => { assert.equal(jumlahHari('2028-02'), 29); assert.equal(hariMinggu('2026-01-04'), true); });

test('slip gaji: baris nomor kolom, baris kosong, dan TOTAL dilewati', () => {
  const s = bacaSlipGaji([
    { nilai: [['No.', 'Nama Karyawan', 'Jabatan', 'Status Karyawan', 'PENERIMAAN'], ['', '', '', '', 'Gaji Pokok', 'Pot. BPJS'], [1, 2, 3, 4, 5, 6], [1, 'budi  contoh', 'Kasir', 'Tetap', 2000000, 82000], [2, 'Ani', 'Marketing', 'Kontrak', 0, 0], [3, '', 'Marketing', 'Kontrak', '#REF!', 0], ['TOTAL', '', '', '', 2000000]] },
    { nilai: [['', 'Buol, Januari 2024']] },
  ]);
  assert.equal(s.periode, 'Januari 2024');
  assert.deepEqual(s.baris.map((b) => [b.nama, b.status_kerja, b.gaji_pokok, b.pot_bpjs]), [['BUDI CONTOH', 'TETAP', 2000000, 82000], ['ANI', 'KONTRAK', 0, 0]]);
});
