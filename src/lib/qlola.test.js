import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { read, utils } from '@e965/xlsx';
import { hitungGaji } from './gaji.js';
import { bacaQlola, bagiQlola, barisQlola, cocokkan, isiTemplat } from './qlola.js';

// Semua nama, email, dan rekening di file ini karangan.
const gaji = (id, angka) => ({ karyawan_id: id, nama: id.toUpperCase(), ...hitungGaji(angka) });
const bank = (nama, rekening) => ({ id_qlola: '123', nama, jabatan: 'Admin', email: 'a@contoh.id', rekening });
const ANI = gaji('ani', { gaji_pokok: 3000000, lembur: 40000, insentif_stnk: 50000, insentif_penjualan: 700000, pot_bpjs: 82000, pot_pph21: 5000, cashbon: 100000, pot_telat: 15000 });

test('baris QLola: lembur tidak dihitung dua kali, BPJS dipecah, jumlahnya sama dengan slip', () => {
  const b = barisQlola(ANI, bank('ANI', '001234567890123'));
  assert.deepEqual(b, [123, 'ANI', 'Admin', 'a@contoh.id', '001234567890123', 3000000, 40000, 0, 0, 750000, 'insentif penjualan', 5000, 30000, 52000, 115000, 'potongan lain']);
  assert.throws(() => barisQlola({ ...ANI, bersih: ANI.bersih + 1 }, bank('ANI', '001234567890123')), /tidak sama dengan slip/);
});

test('mines, nol, ditahan, dan tanpa rekening tidak masuk file', () => {
  const baris = [ANI, gaji('budi', { gaji_pokok: 100, cashbon: 500 }), gaji('citra', {}), gaji('dodi', { gaji_pokok: 5 }), gaji('eko', { gaji_pokok: 5 })];
  const b = Object.fromEntries(['ani', 'budi', 'citra', 'dodi'].map((x) => [x, bank(x, '1')]));
  const { masuk, tidak } = bagiQlola(baris, b, { dodi: { alasan: 'poin kurang' } });
  assert.deepEqual(masuk.map((x) => x.karyawan_id), ['ani']);
  assert.deepEqual(tidak.map((x) => [x.karyawan_id, x.alasan.jenis]), [['budi', 'mines'], ['citra', 'nol'], ['dodi', 'tahan'], ['eko', 'rekening']]);
});

test('file: format templat tetap, tanpa rumus, nol di depan rekening tidak hilang, bisa dibaca lagi', async () => {
  const templat = await readFile(new URL('../../public/templat-qlola.xlsx', import.meta.url));
  const isi = await isiTemplat(JSZip, templat, [barisQlola(ANI, bank('ANI & "A" <B>', '001234567890123')), barisQlola(ANI, bank('BUDI', '101234567890123'))]);
  const asli = read(templat).Sheets.Sheet1, buku = read(isi, { cellFormula: true }), ws = buku.Sheets.Sheet1;
  assert.deepEqual(buku.SheetNames, ['Sheet1']);
  assert.equal(ws['!ref'], 'A1:P3');
  for (const k of 'ABCDEFGHIJKLMNOP') assert.equal(ws[`${k}1`].v, asli[`${k}1`].v);
  assert.deepEqual([ws.E2.t, ws.E2.v, ws.B2.v, ws.F2.t, ws.J3.v], ['s', '001234567890123', 'ANI & "A" <B>', 'n', 750000]);
  assert.ok(Object.keys(ws).every((k) => !ws[k].f));
  const zip = await JSZip.loadAsync(isi), awal = await JSZip.loadAsync(templat);
  for (const f of ['xl/styles.xml', 'xl/workbook.xml', '[Content_Types].xml']) assert.equal(await zip.file(f).async('string'), await awal.file(f).async('string'));
  assert.deepEqual(bacaQlola([{ nilai: utils.sheet_to_json(ws, { header: 1, defval: '' }) }]).map((b) => [b.nama, b.rekening]), [['ANI & "A" <B>', '001234567890123'], ['BUDI', '101234567890123']]);
  assert.equal(bacaQlola([{ nilai: [['No', 'Nama']] }]), null);
});

test('mencocokkan nama: yang mirip tidak dipilih otomatis', () => {
  const k = ['ANI, S.E', 'BUDI A. KOTO', 'CITRA', 'CITRA J. LAIN', 'DODI EKO FAJAR'].map((nama) => ({ id: nama, nama }));
  assert.deepEqual(['Ani', 'BUDI A KOTO', 'CITRA', 'DODI EKO'].map((n) => cocokkan(n, k)), [{ id: 'ANI, S.E' }, { id: 'BUDI A. KOTO' }, { id: 'CITRA' }, { id: '', mirip: 'DODI EKO FAJAR' }]);
  assert.deepEqual(cocokkan('GITA', k), { id: '', mirip: '' });
});
