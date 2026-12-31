import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { daftarTanggal, hitungBulan, susunAturan } from './absensi.js';
import { ATURAN_MARKETING, hitungCanvasing, hitungMarketing } from './marketing.js';
import { buatMarketing } from './marketingExcel.js';

// Semua nama dan angka di file ini karangan.
const ATURAN = susunAturan({ pagi_batas: '08:15:00', pagi_potongan: 10000, siang_batas: null, siang_potongan: 0, sore_batas: '17:00:00', sore_potongan: 10000, hanya_kontrak: false }, 'KONTRAK');
const siapkan = () => {
  const orang = ['ani', 'budi'].map((id) => ({ id, nama: `${id.toUpperCase()} KARANGAN`, jabatan: 'MARKETING', gaji: 0, aturan: ATURAN }));
  const jam = Object.fromEntries(orang.flatMap((o) => daftarTanggal('2026-12').map((t) => [`${o.id}|${t}`, o.id === 'budi' && t === '2026-12-02' ? ['08:30', '16:00'] : ['08:00', '17:00']])));
  const hasil = hitungBulan({ jam, koreksi: {}, hari: {}, cuti: {}, dasar: {}, mesinOrang: { ani: ['INDUK'], budi: ['INDUK'] }, akhirMesin: { INDUK: { tanggal: '2026-12-31', sore: true } }, tutup: '2026-12-30' }, '2026-12', orang);
  const p = (karyawan_id, h, pengganti_id = null, pengganti_hasil = null, keterangan = '') => ({ urut: 1, karyawan_id, nama_lain: null, hasil: h, pengganti_id, pengganti_hasil, keterangan });
  const jadwal = [{ id: 1, jenis: 'CANVASING', tanggal: '2026-12-04', tempat: 'PASAR A', peserta: [p('ani', 'CX'), p('budi', 'X', 'ani', 'P')] }, { id: 2, jenis: 'STAY', tanggal: '2026-12-05', tempat: 'STEY KANTOR FIF', peserta: [p('ani', null), { ...p(null, null), nama_lain: 'LAMA' }] }, { id: 3, jenis: 'CANVASING', tanggal: '2026-12-08', tempat: 'PASAR B', peserta: [p('budi', 'CX')] }];
  const kanvas = hitungCanvasing(jadwal), insentif = { ani: { unit: 6, bonus: 100, perUnit: 200 }, budi: { unit: 9, bonus: 0, perUnit: 50 } };
  const data = { periode: { tutup: '2026-12-30' }, aturan: ATURAN_MARKETING, jadwal, kanvas, hari: hasil.hari, karyawan: orang, panggilan: { ani: 'ANI' }, poin: { budi: 900, ani: 100 }, baris: hitungMarketing({ baris: hasil.baris, insentif, kanvas }) };
  return buatMarketing(ExcelJS, { data, bulan: '2026-12', judul: 'DESEMBER 2026' });
};
const hasil = (sel) => (sel.value?.formula ? sel.value.result ?? 0 : sel.value);

test('lima lembar dengan urutan dan nama seperti Excel dealer', () => {
  assert.deepEqual(siapkan().worksheets.map((w) => w.name), ['Rekap Absen', 'Canvasing', 'Rekapan Point My Hero', 'Jadwal Canvasing', 'JADWAL STEY FIF']);
});

test('Rekap Absen berhenti di tutup buku, angkanya berumus dan benar', () => {
  const ws = siapkan().getWorksheet('Rekap Absen'); // 30 tanggal: D sampai AG, akumulasi mulai AH
  assert.equal(ws.getCell('AG2').value, 30);
  const baris = (b) => ['AH', 'AI', 'AK', 'AL', 'AM', 'AN', 'AO', 'AP', 'AQ', 'AR', 'AS'].map((k) => hasil(ws.getCell(`${k}${b}`)));
  assert.deepEqual(baris(3), [0, 0, 6, 'CAPAI', 1000000, 100, 200, 25000, 10000, 0, 1015300]);
  assert.deepEqual(baris(5), [2, 0, 9, 'TIDAK CAPAI', 0, 0, 50, 0, 35000, 20000, -54950]);
  assert.match(ws.getCell('AP3').value.formula, /^Canvasing!AK3$/);
  assert.match(ws.getCell('AL3').value.formula, /"~\?"/); // tanda tanya biasa di COUNTIF berarti huruf apa saja
});

test('Canvasing, poin, dan jadwal', () => {
  const buku = siapkan(), k = buku.getWorksheet('Canvasing'), poin = buku.getWorksheet('Rekapan Point My Hero'), j = buku.getWorksheet('Jadwal Canvasing'), s = buku.getWorksheet('JADWAL STEY FIF');
  assert.equal(k.getCell('F3').value, 'CX/P'); // dua peran di hari yang sama
  assert.deepEqual(['AK', 'AO'].map((x) => hasil(k.getCell(`${x}3`))), [25000, 10000]);
  assert.deepEqual([poin.getCell('B4').value, hasil(poin.getCell('D4')), hasil(poin.getCell('D5'))], ['BUDI KARANGAN', 'CAPAI', 'BELUM CAPAI']);
  assert.deepEqual(['A3', 'A4', 'A6', 'B6', 'C3'].map((x) => j.getCell(x).value), ['PASAR A', "JUM'AT, 04/12/2026", 'BUDI / ANI', 'DAPAT KTP', 'PASAR B']);
  assert.deepEqual([s.getCell('A5').value, s.getCell('A6').value], ['ANI', 'LAMA']);
});
