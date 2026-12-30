import test from 'node:test';
import assert from 'node:assert/strict';
import { bonusTingkat, hitungInsentif } from './insentif.js';

// Semua nama, motor, dan angka di file ini karangan.
const LAMA = [[2, 450], [4, 675], [7, 1500]];
const ATURAN = { CS: [[12, 1200]], LAMA, BARU: [[2, 360], [5, 1200]] };
const TARIF = [{ jenis_motor: 'MOTOR A', tarif_cs: 100, tarif_marketing: 125 }, { jenis_motor: 'MOTOR B', tarif_cs: null, tarif_marketing: 150 }];
const jual = (nama_sales, jenis_motor, kali = 1) => Array.from({ length: kali }, () => ({ nama_sales, jenis_motor, unit: 1 }));
const S = (nama, bagian, masa_kerja = null, karyawan_id = `k-${nama}`) => ({ nama, bagian, masa_kerja, karyawan_id });
const hitung = (baris, sales) => hitungInsentif({ baris, sales, tarif: TARIF, aturan: ATURAN });

test('tingkat bonus: yang tertinggi tercapai, di bawah batas nol, urutan tidak berpengaruh', () => {
  assert.deepEqual([1, 2, 3, 4, 6, 7, 50].map((u) => bonusTingkat(LAMA, u)), [0, 450, 450, 675, 675, 1500, 1500]);
  assert.equal(bonusTingkat([...LAMA].reverse(), 5), 675);
  assert.equal(bonusTingkat(undefined, 5), 0);
});

test('counter sales: tarif CS, bonus tepat di 12 unit', () => {
  const s = [S('ANI', 'CS')];
  assert.deepEqual([hitung(jual('ANI', 'Motor A', 11), s).orang[0], hitung(jual('ANI', 'motor  a', 12), s).orang[0]].map((o) => [o.perUnit, o.bonus, o.total]), [[1100, 0, 1100], [1200, 1200, 2400]]);
});

test('marketing dan staf: tarif marketing, gaji % menurut masa kerja', () => {
  const h = hitung([...jual('BUDI', 'MOTOR A', 4), ...jual('CITRA', 'MOTOR B', 5), ...jual('DODI', 'MOTOR A', 9)], [S('BUDI', 'MARKETING', 'LAMA'), S('CITRA', 'MARKETING', 'BARU'), S('DODI', 'STAF', 'TIDAK')]);
  assert.deepEqual(h.orang.map((o) => [o.nama[0], o.perUnit, o.bonus]), [['DODI', 1125, 0], ['CITRA', 750, 1200], ['BUDI', 500, 675]]);
  assert.equal(h.total, 1125 + 1950 + 1175);
  assert.equal(h.perKaryawan['k-BUDI'].total, 1175);
});

test('kantor dan baris tanpa nama tidak mendapat insentif, tetapi unitnya tetap dilaporkan', () => {
  const h = hitung([...jual('KANTOR', 'MOTOR A', 3), ...jual('', 'MOTOR A')], [S('KANTOR', 'KANTOR', null, null)]);
  assert.deepEqual([h.orang.length, h.unitKantor, h.tanpaNama, h.total], [0, 3, 1, 0]);
});

test('yang belum lengkap dilaporkan, tidak diam-diam nol', () => {
  const h = hitung([...jual('ANI', 'MOTOR B', 2), ...jual('BUDI', 'MOTOR C'), ...jual('BARU', 'MOTOR A')], [S('ANI', 'CS'), S('BUDI', 'MARKETING', null, null)]);
  const kurang = Object.fromEntries(h.orang.map((o) => [o.nama[0], o.kurang.length]));
  assert.deepEqual(kurang, { ANI: 1, BUDI: 3, BARU: 1 });
  assert.deepEqual(h.tanpaTarif, [{ motor: 'MOTOR B', unit: 2, kolom: ['tarif_cs'] }, { motor: 'MOTOR C', unit: 1, kolom: ['tarif_marketing'] }]);
});

test('tarif 0 adalah tarif yang sah, bukan kosong', () => {
  const h = hitungInsentif({ baris: jual('ANI', 'X'), sales: [S('ANI', 'CS')], tarif: [{ jenis_motor: 'X', tarif_cs: 0, tarif_marketing: null }], aturan: ATURAN });
  assert.deepEqual([h.tanpaTarif.length, h.orang[0].kurang.length], [0, 0]);
});

test('dua panggilan milik satu karyawan digabung sebelum gaji % dihitung', () => {
  const h = hitung([...jual('VERA', 'MOTOR A', 3), ...jual('VER', 'MOTOR A')], [S('VERA', 'MARKETING', 'LAMA', 'k1'), S('VER', 'MARKETING', 'LAMA', 'k1')]);
  assert.equal(h.orang.length, 1);
  assert.deepEqual([h.orang[0].unit, h.orang[0].bonus, h.orang[0].total], [4, 675, 1175]);
});
