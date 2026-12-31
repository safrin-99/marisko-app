import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { daftarTanggal, hitungBulan, susunAturan } from './absensi.js';
import { ATURAN_MARKETING, hitungCanvasing, hitungMarketing } from './marketing.js';
import JSZip from 'jszip';
import { berkasMarketing, buatMarketing, poinPenting, tempatCanvasing } from './marketingExcel.js';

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
  return { data, ...buatMarketing(ExcelJS, { data, bulan: '2026-12' }) };
};
const hasil = (sel) => (sel.value?.formula ? sel.value.result ?? 0 : sel.value);

test('ringkasan di depan, lalu lima lembar rincian', () => {
  assert.deepEqual(siapkan().buku.worksheets.map((w) => w.name), ['RINGKASAN', 'Rekap Absen', 'Canvasing', 'Rekapan Point My Hero', 'Jadwal Canvasing', 'JADWAL STEY FIF']);
});

test('Rekap Absen berhenti di tutup buku, angkanya berumus dan benar', () => {
  const ws = siapkan().buku.getWorksheet('Rekap Absen'); // 30 tanggal: D sampai AG, akumulasi mulai AH, orang mulai baris 6
  assert.equal(ws.getCell('AG5').value, 30);
  const baris = (b) => ['AH', 'AI', 'AK', 'AL', 'AM', 'AN', 'AO', 'AP', 'AQ', 'AR', 'AS'].map((k) => hasil(ws.getCell(`${k}${b}`)));
  assert.deepEqual(baris(6), [0, 0, 6, 'CAPAI', 1000000, 100, 200, 25000, 10000, 0, 1015300]);
  assert.deepEqual(baris(8), [2, 0, 9, 'TIDAK CAPAI', 0, 0, 50, 0, 35000, 20000, -54950]);
  assert.match(ws.getCell('AP6').value.formula, /^Canvasing!AK6$/);
  assert.match(ws.getCell('AL6').value.formula, /"~\?"/); // tanda tanya biasa di COUNTIF berarti huruf apa saja
});

test('Canvasing, poin, dan jadwal', () => {
  const { buku } = siapkan(), k = buku.getWorksheet('Canvasing'), poin = buku.getWorksheet('Rekapan Point My Hero'), j = buku.getWorksheet('Jadwal Canvasing');
  assert.equal(k.getCell('F6').value, 'CX/P'); // dua peran di hari yang sama
  assert.deepEqual(['AK', 'AO'].map((x) => hasil(k.getCell(`${x}6`))), [25000, 10000]);
  assert.deepEqual([poin.getCell('B5').value, hasil(poin.getCell('E5')), hasil(poin.getCell('E6'))], ['BUDI KARANGAN', 'CAPAI', 'BELUM CAPAI']);
  assert.deepEqual([j.getCell('A4').value, j.getCell('D4').value], ['PASAR A', 'PASAR B']);
});

test('ringkasan: angka utama sama dengan rinciannya', () => {
  const { buku } = siapkan(), r = buku.getWorksheet('RINGKASAN');
  assert.deepEqual(['B6', 'H6', 'T6'].map((x) => hasil(r.getCell(x))), [15, 1, 65000]);
  assert.deepEqual([r.getCell('C61').value, hasil(r.getCell('F61')), hasil(r.getCell('V61'))], ['BUDI', 9, -54950]); // terbanyak menjual di atas
  assert.match(r.getCell('V61').value.formula, /^'Rekap Absen'!AS8$/);
});

test('poin penting dan tempat canvasing', () => {
  const { data } = siapkan(), orang = data.baris.map((b) => ({ ...b, panggil: b.o.id.toUpperCase() })), teks = poinPenting({ orang, aturan: data.aturan, poin: data.poin, jadwal: data.jadwal }).map((p) => p.teks);
  assert.match(teks[0], /^1 dari 2 orang mendapat reward kehadiran, jumlahnya Rp1\.000\.000: ANI\.$/);
  assert.ok(teks.some((t) => t === 'Nyaris dapat reward: BUDI (telat 2 kali). Jualannya sudah cukup.'));
  assert.ok(teks.some((t) => t === 'Dari 3 kali turun canvasing, 1 yang dapat KTP (33%).'));
  assert.deepEqual(tempatCanvasing(data.jadwal), [{ nama: 'PASAR A', kunjungan: 1, turun: 2, ktp: 1 }, { nama: 'PASAR B', kunjungan: 1, turun: 1, ktp: 0 }]);
  assert.deepEqual(poinPenting({ orang: [], aturan: data.aturan, poin: {}, jadwal: [] }), []);
});

test('file jadi: empat grafik terpasang dan isinya sudah terisi', async () => {
  const { data } = siapkan(), zip = await JSZip.loadAsync(await berkasMarketing(ExcelJS, JSZip, { data, bulan: '2026-12' }));
  assert.equal(Object.keys(zip.files).filter((f) => /charts\/chart\d+\.xml$/.test(f)).length, 4);
  assert.match(await zip.file('xl/charts/chart1.xml').async('string'), /<c:v>BUDI<\/c:v>.*<c:v>9<\/c:v>/);
  assert.match(await zip.file('xl/worksheets/sheet1.xml').async('string'), /<drawing [^>]*r:id="rId1"/);
  // Bulan tanpa data tetap menghasilkan file
  await berkasMarketing(ExcelJS, JSZip, { data: { ...data, baris: [], jadwal: [], kanvas: {}, poin: {} }, bulan: '2026-12' });
});
