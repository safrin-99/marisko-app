import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { susunAturan } from './absensi.js';
import { hitungGaji } from './gaji.js';
import { buatLaporan, kolom } from './laporanExcel.js';

// Semua nama dan angka di file ini karangan.
const ATURAN = susunAturan({ pagi_batas: '08:00:00', pagi_potongan: 10000, siang_batas: '13:30:00', siang_potongan: 5000, sore_batas: '17:00:00', sore_potongan: 10000, hanya_kontrak: false }, 'TETAP');
const BEBAS = { ...ATURAN, pagi: { ...ATURAN.pagi, potongan: 0 }, siang: { ...ATURAN.siang, potongan: 0 } };
const O = (id, jabatan, status_kerja, lain = {}) => ({ id, nama: id.toUpperCase(), jabatan, status_kerja, gaji: 3000000, punyaGaji: true, keluar: false, tanpaMesin: false, aturan: ATURAN, tanggal_masuk: null, tanggal_keluar: null, ...lain });
const siapkan = () => {
  const orang = [O('ani', 'ADMIN H1', 'TETAP'), O('budi', 'MARKETING', 'KONTRAK'), O('citra', 'MEKANIK', 'TETAP', { tanggal_keluar: '2026-12-15' }), O('dodi', 'MEKANIK', 'TETAP', { keluar: true }), O('eka', 'CLEANING SERVIS', 'TETAP', { aturan: BEBAS })];
  const jam = {};
  for (const o of orang) for (let h = 1; h <= 31; h += 1) jam[`${o.id}|2026-12-${String(h).padStart(2, '0')}`] = ['07:50', '13:00', '17:10'];
  const koreksi = (o, t, isi) => [`${o}|${t}`, { karyawan_id: o, tanggal: t, ...isi }];
  const absen = { orang, jam, mesinOrang: Object.fromEntries(orang.map((o) => [o.id, ['INDUK']])), akhirMesin: {}, mesinAda: ['INDUK'], mesinTerpasang: ['INDUK'], hari: {}, cuti: {}, dasar: {}, koreksi: Object.fromEntries([koreksi('ani', '2026-12-01', { kode_hari: 'I' }), koreksi('ani', '2026-12-02', { pagi: 'IS' }), koreksi('ani', '2026-12-03', { kode_hari: 'A' }), koreksi('ani', '2026-12-04', { pagi: 'L' }), koreksi('eka', '2026-12-04', { pagi: 'L', siang: 'L' })]) };
  const baris = orang.slice(0, 3).map((o) => ({ karyawan_id: o.id, nama: o.nama, jabatan: o.jabatan, status_kerja: o.status_kerja, ...hitungGaji({ gaji_pokok: o.gaji }, {}) }));
  const cuti = orang.slice(0, 3).map((o) => ({ ...o, perBulan: Array(12).fill(0), jatah: 12, dipakai_lain: 0, keterangan: '' }));
  const lembur = [{ id: 1, karyawan_id: 'ani', tanggal: '2026-12-05', mulai: '17:00', selesai: '19:30', tarif: 20000, keterangan: 'STOK' }];
  return buatLaporan(ExcelJS, { data: { absen, gaji: { baris, peringatan: [], kunci: { id: 1 } }, lembur, cuti, insentif: { perKaryawan: {} } }, bulan: '2026-12', judul: 'DESEMBER 2026' });
};
const cariBaris = (ws, teks, k = 2) => { let ada; ws.eachRow((b, n) => { if (!ada && b.getCell(k).value === teks) ada = n; }); return ada; };

test('nama kolom Excel', () => assert.deepEqual([1, 26, 27, 52, 53].map(kolom), ['A', 'Z', 'AA', 'AZ', 'BA']));

test('Rekap Absen: judul dan rumus potongan sama dengan Excel dealer', () => {
  const buku = siapkan(), ws = buku.getWorksheet('Rekap Absen'), K = (i) => kolom(35 + i);
  assert.deepEqual(buku.worksheets.map((w) => w.name), ['Rekap Absen', 'Absen Marketing', 'Lembur', 'Rekap Cuti', 'List (Bulan)']);
  assert.match(ws.getCell(`${K(2)}2`).value, /IZIN .*30 Hari = Pot\. Perhari/);
  assert.equal(ws.getCell(`${K(6)}2`).value, 'LAMBAT PAGI --- Rp. 10.000');
  const b = cariBaris(ws, 'ANI'), nilai = (i) => ws.getCell(`${K(i)}${b}`).value;
  assert.match(nilai(10).formula, /\/30\*/);
  assert.deepEqual([10, 11, 12, 13].map((i) => nilai(i).result), [150000, 300000, 10000, 460000]);
  assert.equal(cariBaris(ws, 'BUDI'), undefined); // marketing punya lembar sendiri
  assert.ok(cariBaris(buku.getWorksheet('Absen Marketing'), 'BUDI'));
});

test('yang sudah keluar tidak ikut, yang keluar di tengah bulan ditandai', () => {
  const ws = siapkan().getWorksheet('Rekap Absen');
  assert.equal(cariBaris(ws, 'DODI'), undefined);
  assert.equal(ws.getCell(`${kolom(49)}${cariBaris(ws, 'CITRA')}`).value, 'KELUAR 15/12/2026');
});

test('telat yang tidak dipotong tetap tercatat, potongannya nol, dan dijelaskan', () => {
  const ws = siapkan().getWorksheet('Rekap Absen'), b = cariBaris(ws, 'EKA'), nilai = (i) => ws.getCell(`${kolom(35 + i)}${b}`).value;
  assert.deepEqual([6, 7, 12].map((i) => nilai(i).result ?? 0), [1, 1, 0]);
  assert.equal(nilai(14), 'TELAT PAGI & SIANG TIDAK DIPOTONG');
});

test('List gaji dipisah tetap dan kontrak, lembur dibayar per jam', () => {
  const buku = siapkan(), ws = buku.getWorksheet('List (Bulan)');
  const urutan = ['KARYAWAN TETAP', 'KARYAWAN KONTRAK'].map((t) => cariBaris(ws, t, 1));
  assert.ok(urutan[0] < cariBaris(ws, 'ANI') && cariBaris(ws, 'ANI') < urutan[1] && urutan[1] < cariBaris(ws, 'BUDI'));
  assert.equal(buku.getWorksheet('Lembur').getCell('I3').value.result, 50000);
});
