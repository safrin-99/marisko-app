import test from 'node:test';
import assert from 'node:assert/strict';
import { cocokCari } from './cari.js';

test('kotak cari: kosong menampilkan semua, huruf besar dan urutan kata tidak berpengaruh', () => {
  assert.equal(cocokCari('', 'BUDI CONTOH'), true);
  assert.equal(cocokCari('  ', 'BUDI CONTOH'), true);
  assert.equal(cocokCari('contoh budi ', 'Budi J. Contoh', null), true);
  assert.equal(cocokCari('budi sales', ['BUDI', 'ANI'], 'Counter Sales'), true);
  assert.equal(cocokCari('budi mekanik', 'BUDI CONTOH', undefined), false);
});
