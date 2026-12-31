import test from 'node:test';
import assert from 'node:assert/strict';
import { SARING_KOSONG, bagiKaryawan, cocokSaring, kelompokJabatan, opsiJabatan, sudahKeluar } from './karyawan.js';

// Semua nama di file ini karangan.
const O = (nama, jabatan, status_kerja = null, tanggal_keluar = null) => ({ nama, jabatan, status_kerja, tanggal_keluar });
const ORANG = [O('ANI', 'COUNTER SALES (CS)', 'TETAP'), O('BUDI', 'MARKETING BUOL', 'KONTRAK'), O('CITRA', 'ADMIN H1'), O('DODI', 'KASIR', 'TETAP', '2026-12-10'), O('EKO', 'KOORDINATOR MARKETING', 'TETAP', '2026-12-31'), O('FAJAR', 'MEKANIK', 'TETAP', '2027-01-15')];
const nama = (daftar) => daftar.map((o) => o.nama);

test('jabatan sejenis disaring bersama', () => {
  assert.deepEqual(ORANG.map((o) => kelompokJabatan(o.jabatan)), ['CS', 'Marketing', 'Admin', 'Admin', 'Marketing', 'MEKANIK']);
  assert.deepEqual(opsiJabatan(ORANG).map((o) => o.label), ['Semua jabatan', 'Marketing (2)', 'CS (1)', 'Admin (2)', 'MEKANIK (1)']);
  assert.deepEqual(nama(ORANG.filter((o) => cocokSaring({ cari: '', jabatan: 'Marketing' }, o))), ['BUDI', 'EKO']);
  assert.deepEqual(nama(ORANG.filter((o) => cocokSaring({ cari: 'buol bud', jabatan: 'Marketing' }, o))), ['BUDI']);
  assert.equal(ORANG.filter((o) => cocokSaring(SARING_KOSONG, o)).length, 6);
});

test('tabel dipisah tetap, kontrak, belum ditentukan, dan tidak aktif', () => {
  const { aktif, kelompok, keluar } = bagiKaryawan(ORANG, '2026-12-31');
  assert.deepEqual(kelompok.map((k) => [k.kunci, nama(k.orang)]), [['BELUM', ['CITRA']], ['TETAP', ['ANI', 'FAJAR']], ['KONTRAK', ['BUDI']]]);
  assert.deepEqual(nama(keluar), ['EKO', 'DODI']);
  assert.equal(aktif.length + keluar.length, ORANG.length);
});

test('hari terakhir masih dihitung bekerja', () => {
  assert.deepEqual(['2026-12-10', '2026-12-11'].map((t) => sudahKeluar(ORANG[3], t)), [false, true]);
});
