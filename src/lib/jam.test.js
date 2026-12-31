import test from 'node:test';
import assert from 'node:assert/strict';
import { jamSah, ketikJam, rampungkanJam } from './jam.js';

test('ketikan jam menjadi format 24 jam', () => {
  const ketik = { 2: '2', 22: '22', 220: '22:0', 2200: '22:00', '22.00': '22:00', '22:': '22:', '8:30': '8:30', 830: '8:30', 22005: '22:00', '10:00 PM': '10:00', '': '', ':': '' };
  for (const [a, b] of Object.entries(ketik)) assert.equal(ketikJam(a), b, a);
});

test('jam dirampungkan saat pindah kotak, yang mustahil dibiarkan', () => {
  const hasil = { 22: '22:00', '22:': '22:00', 8: '08:00', '8:30': '08:30', '00:15': '00:15', 0: '00:00', '25:00': '25:00', '22:7': '22:7', '22:75': '22:75', '': '' };
  for (const [a, b] of Object.entries(hasil)) assert.equal(rampungkanJam(a), b, a);
  assert.deepEqual(['22:00', '24:00', '8:00', ''].map(jamSah), [true, false, false, false]);
});
