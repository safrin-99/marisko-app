import test from 'node:test';
import assert from 'node:assert/strict';
import { hitungCanvasing, hitungMarketing, labelHasil, marketing, rewardKehadiran, suratPeringatan } from './marketing.js';

// Semua nama di file ini karangan.
const J = (tanggal, peserta, jenis = 'CANVASING') => ({ jenis, tanggal, tempat: 'PASAR A', peserta: peserta.map(([karyawan_id, hasil, pengganti_id = null, pengganti_hasil = null, keterangan = '']) => ({ karyawan_id, hasil, pengganti_id, pengganti_hasil, keterangan })) });

test('canvasing: potongan, uang pengganti, dan pengganti tanpa KTP', () => {
  const k = hitungCanvasing([J('2026-12-04', [['ani', 'CX'], ['budi', 'C']]), J('2026-12-10', [['ani', 'X', 'budi', 'PX'], ['citra', 'X', 'ani', 'P'], ['dodi', 'T', null, null, 'ANTAR UNIT']]), J('2026-12-11', [['ani', null]]), J('2026-12-12', [['ani', 'CX']], 'STAY')]);
  assert.deepEqual([k.ani.potong, k.ani.tambah], [10000 + 25000, 25000]);
  assert.deepEqual([k.budi.potong, k.budi.tambah, k.budi.C, k.budi.PX], [10000, 25000, 1, 1]);
  assert.equal(k.citra.potong, 25000);
  assert.deepEqual([k.dodi.potong, k.dodi.tambah, k.dodi.ket], [0, 0, ['10: ANTAR UNIT']]);
  assert.deepEqual(k.ani.hari, { '2026-12-04': ['CX'], '2026-12-10': ['X', 'P'] });
});

test('surat peringatan naik setiap 3 alpa, paling tinggi SP 3', () => {
  assert.deepEqual([0, 2, 3, 5, 6, 8, 9, 12].map(suratPeringatan), ['', '', 'SP 1', 'SP 1', 'SP 2', 'SP 2', 'SP 3', 'SP 3']);
});

test('reward: jualan cukup, tanpa telat dan alpa, dan absennya sudah diputuskan', () => {
  const r = (isi) => rewardKehadiran({ telat: 0, alpa: 0, periksa: 0, unit: 5, ...isi });
  assert.deepEqual([r({}).status, r({}).nilai], ['CAPAI', 1000000]);
  assert.deepEqual([r({ unit: 4 }), r({ telat: 1 }), r({ alpa: 1 })].map((x) => [x.status, x.nilai]), Array(3).fill(['TIDAK CAPAI', 0]));
  assert.deepEqual([r({ periksa: 1 }).status, r({ periksa: 1 }).nilai], ['BELUM PASTI', 0]);
  assert.equal(r({ periksa: 1, telat: 2, unit: 1 }).alasan, 'telat 2 kali, jualan 1 dari 5 unit');
});

test('rekap: hanya jabatan Marketing, jumlahnya sama dengan rumus Excel', () => {
  const n = { pagi: 2, siang: 0, sore: 1, A: 0, AS: 0, periksa: 0, potTelat: 30000 };
  const baris = [{ o: { id: 'ani', jabatan: 'MARKETING' }, kode: [], n }, { o: { id: 'budi', jabatan: 'KOORDINATOR MARKETING' }, kode: [], n }];
  const [ani, lain] = hitungMarketing({ baris, insentif: { ani: { unit: 6, bonus: 675000, perUnit: 500000 } }, kanvas: hitungCanvasing([J('2026-12-04', [['ani', 'CX']])]) });
  assert.equal(lain, undefined);
  assert.deepEqual([ani.telat, ani.reward.status, ani.total], [3, 'TIDAK CAPAI', 675000 + 500000 - 10000 - 30000]);
  assert.equal(marketing({ jabatan: 'MARKETING BUOL' }), true);
  assert.deepEqual([labelHasil({ hasil: 'X', pengganti_hasil: 'P', keterangan: '' }), labelHasil({ hasil: null, keterangan: '' }), labelHasil({ hasil: 'T', keterangan: 'ANTAR UNIT' })], ['Dapat KTP', 'Belum diisi', 'ANTAR UNIT']);
});
