import test from 'node:test';
import assert from 'node:assert/strict';
import { terbilang } from './terbilang.js';

test('angka disebut dalam bahasa Indonesia', () => {
  const contoh = { 0: 'Nol', 11: 'Sebelas', 15: 'Lima belas', 100: 'Seratus', 1000: 'Seribu', 1100: 'Seribu seratus', 21000: 'Dua puluh satu ribu', 100000: 'Seratus ribu',
    1000000: 'Satu juta', 3512345: 'Tiga juta lima ratus dua belas ribu tiga ratus empat puluh lima', 2000000000: 'Dua miliar' };
  for (const [n, kata] of Object.entries(contoh)) assert.equal(terbilang(Number(n)), kata);
  assert.equal(terbilang(-25000), 'Minus dua puluh lima ribu');
});
