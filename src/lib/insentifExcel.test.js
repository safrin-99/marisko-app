import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { hitungInsentif } from './insentif.js';
import { buatBuku, salesTanpaJual, susunRekap, teksPeriode } from './insentifExcel.js';

// Semua nama, motor, dan angka di file ini karangan.
const ATURAN = { CS: [[12, 1200]], LAMA: [[2, 450], [4, 675]], BARU: [[2, 360]] };
const TARIF = [{ jenis_motor: 'MOTOR A', tarif_cs: 100, tarif_marketing: 125 }, { jenis_motor: 'MOTOR B', tarif_cs: null, tarif_marketing: 150 }];
const INDUK = 'BASTK INDUK', BUOL = 'BASTK POS BUOL', LAKEA = 'BASTK POS LAKEA';
const jual = (nama_sales, kategori, jenis_motor, unit = 1) => ({ nama_sales, kategori, jenis_motor, unit });
const S = (nama, bagian, masa_kerja = null, target = 0, karyawan_id = `k-${nama}`) => ({ nama, bagian, masa_kerja, target, karyawan_id });
const siapkan = (baris, sales, lokasiLain) => {
  const insentif = { ...hitungInsentif({ baris, sales, tarif: TARIF, aturan: ATURAN }), baris, sales };
  const rekap = susunRekap({ insentif, karyawan: sales.map((s) => ({ id: s.karyawan_id, jabatan: s.nama === 'DODI' ? 'KEPALA CABANG' : '' })), lokasiLain });
  return { insentif, rekap, buku: buatBuku(ExcelJS, { rekap, tarif: TARIF, aturan: ATURAN, periode: teksPeriode('Desember 2026', 31) }) };
};
const namaSheet = (rekap) => Object.fromEntries(rekap.sheet.map((s) => [s.nama, s.orang.map((o) => o.tampil)]));
const cari = (ws, teks) => { let ada; ws.eachRow((b, n) => { if (!ada && [1, 2, 3].some((k) => b.getCell(k).value === teks)) ada = n; }); return ada; };

const SALES = [S('ANI', 'CS', null, 12), S('BUDI', 'MARKETING', 'LAMA', 4), S('CITRA', 'MARKETING', 'BARU', 5), S('DODI', 'STAF', 'LAMA'), S('EKO', 'MARKETING', 'BARU', 5), S('KANTOR', 'KANTOR', null, 0, null)];
const BARIS = [jual('ANI', INDUK, 'MOTOR A', 12), jual('BUDI', INDUK, 'MOTOR A', 3), jual('BUDI', INDUK, 'MOTOR B'), jual('CITRA', BUOL, 'MOTOR B', 2), jual('DODI', INDUK, 'MOTOR A'), jual('KANTOR', INDUK, 'MOTOR A', 3)];

test('tiap orang masuk sheet menurut lokasi dan bagiannya, termasuk yang belum menjual', () => {
  const { rekap, insentif } = siapkan(BARIS, SALES, { EKO: LAKEA });
  assert.deepEqual(salesTanpaJual(insentif).map((s) => s.nama), ['EKO']);
  assert.deepEqual(namaSheet(rekap), { STAF: ['ANI', 'DODI'], 'ALL MARKETING': ['BUDI'], 'POS BUOL': ['CITRA'], 'POS LAKEA': ['EKO'] });
  assert.equal(rekap.sheet[0].orang[1].sebutan, 'KACAB');
});

test('marketing baru yang belum diatur tetap tampil dan dicatat, tidak hilang', () => {
  const { rekap } = siapkan([...BARIS, jual('FAJAR', INDUK, 'MOTOR A', 2)], SALES);
  assert.ok(namaSheet(rekap)['ALL MARKETING'].includes('FAJAR'));
  assert.match(rekap.catatan.join(), /FAJAR: Bagiannya belum diatur/);
});

test('sales di dua lokasi hanya muncul sekali, di lokasi dengan unit terbanyak', () => {
  const { rekap } = siapkan([jual('BUDI', INDUK, 'MOTOR A'), jual('BUDI', BUOL, 'MOTOR B', 2)], [SALES[1]]);
  assert.deepEqual([rekap.sheet[1].orang.length, rekap.sheet[2].orang[0].unit], [0, 3]);
});

test('hasil rumus di dasbor sama dengan hitungan aplikasi, dan unit kantor ikut di ringkasan', async () => {
  const { insentif, buku } = siapkan(BARIS, SALES);
  const baca = new ExcelJS.Workbook();
  await baca.xlsx.load(await buku.xlsx.writeBuffer());
  const ws = baca.getWorksheet('DASBORD GAJI KARYAWAN'), total = ws.getRow(cari(ws, 'TOTAL SEMUA'));
  assert.deepEqual([total.getCell(4).result, total.getCell(5).result], [22, insentif.total]);
  const budi = ws.getRow(cari(ws, 'BUDI'));
  assert.deepEqual([4, 5, 6, 7, 8].map((k) => budi.getCell(k).result), [4, 525, 675, 1200, 'TARGET']);
  assert.equal(baca.getWorksheet('STAF').getCell('A2').value, 'PER TANGGAL 1 - 31 DESEMBER 2026');
});

test('sheet tanpa sales tetap terbentuk dengan total nol', () => {
  const { buku } = siapkan([jual('ANI', INDUK, 'MOTOR A')], [SALES[0]]);
  assert.equal(buku.getWorksheet('POS LAKEA').getCell('E4').value, 0);
});

test('penjualan kantor dirinci per motor setelah TOTAL dan tidak menambah nilai insentif', () => {
  const { insentif, buku } = siapkan([...BARIS, jual('KANTOR', INDUK, 'MOTOR B'), jual('KANTOR', BUOL, 'MOTOR B')], SALES);
  assert.deepEqual(insentif.kantor.map((k) => [k.kategori, k.motor, k.unit]), [[INDUK, 'MOTOR A', 3], [INDUK, 'MOTOR B', 1], [BUOL, 'MOTOR B', 1]]);
  const ws = buku.getWorksheet('STAF'), total = cari(ws, 'TOTAL'), kantor = cari(ws, 'KANTOR'), semua = cari(ws, 'TOTAL UNIT TERMASUK KANTOR');
  assert.ok(total < kantor && kantor < semua);
  assert.deepEqual([ws.getCell(`E${total}`).result, ws.getCell(`F${total}`).result, ws.getCell(`E${semua}`).result], [13, 1325, 17]);
  assert.deepEqual([ws.getCell(`D${kantor}`).value, ws.getCell(`E${kantor}`).value, ws.getCell(`F${kantor}`).value], ['MOTOR A', 3, '-']);
});
