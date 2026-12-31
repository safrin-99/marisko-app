import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaTanggal, bacaSheetPenjualan, periksaImpor, siapSimpan, hitungLaporan, isianTarget, susunTarget, tebakKaryawan } from './penjualan.js';

// Semua nama, nomor, dan angka di file ini karangan.
const KEPALA = ['No', 'NO BASTK', 'TANGGAL BASTK', 'LEASING', 'NIK', 'PEMOHON', 'NAMA STNK', 'NP. HP', '', 'PEKERJAAN NAMA STNK', 'ALAMAT', '', 'UNIT', 'JENIS MOTOR', 'NO. RANGKA', 'NO. MESIN', 'TYPE', 'WARNA', 'OTR', 'DP STOR', 'DP GROSS', 'JANGKA WAKTU (BLN)', 'ANGSURAN', 'SUBSIDI', 'SALES', 'Selisih Gross - Stor', 'KETERANGAN'];
const KEPALA2 = ['', '', '', '', '', '', '', '', '', '', 'DESA/KELURAHAN', 'KECAMATAN'];
const baris = (ubah = {}) => {
  const b = { no: 1, nomor: 501, tgl: '05/12/2026', leasing: 'FIF', nik: '7200000000000001', pemohon: 'BUDI CONTOH', stnk: 'BUDI CONTOH', hp: '081200000001', hp2: '-', kerja: 'PETANI', desa: 'DESA A', kec: 'KEC A', unit: 1, jenis: 'Beat Contoh', rangka: 'MH1AAAAAAAA000001', mesin: 'AAA1E0000001', type: 'T1', warna: 'BLACK', otr: 20000000, stor: 500000, gross: 2000000, tenor: 36, angsuran: 900000, subsidi: 800000, sales: 'ANI', selisih: 1500000, ket: '', ...ubah };
  return Object.values(b);
};
const sheet = (...isi) => ({ nama: 'DATA JUALAN INDUK', nilai: [KEPALA, KEPALA2, ...isi] });
const BASTK = { id: 'b1', kategori: 'BASTK INDUK', noSurat: '501/MP/BL/XII/2026', tglSerah: '2026-12-05', jenisPembiayaan: 'FIF', noRangka: 'MH1AAAAAAAA000001', noMesin: 'AAA1E0000001' };

test('tanggal: teks, serial Excel, dan yang tidak masuk akal', () => {
  assert.equal(bacaTanggal('05/12/2026'), '2026-12-05');
  assert.equal(bacaTanggal(' 5-1-26 '), '2026-01-05');
  assert.equal(bacaTanggal(46361), '2026-12-05');
  assert.equal(bacaTanggal('31/02/2026'), '');
  assert.equal(bacaTanggal(''), '');
});

test('membaca satu baris ke kolom database', () => {
  const s = bacaSheetPenjualan(sheet(baris()));
  assert.equal(s.kategori, 'BASTK INDUK');
  assert.deepEqual(s.baris[0].data, {
    kategori: 'BASTK INDUK', no_bastk: '501', tanggal_bastk: '2026-12-05', leasing: 'FIF', nik: '7200000000000001', pemohon: 'BUDI CONTOH', nama_stnk: 'BUDI CONTOH',
    no_hp1: '081200000001', no_hp2: '', pekerjaan: 'PETANI', desa: 'DESA A', kecamatan: 'KEC A', unit: 1, jenis_motor: 'BEAT CONTOH', no_rangka: 'MH1AAAAAAAA000001', no_mesin: 'AAA1E0000001',
    type_motor: 'T1', warna: 'BLACK', otr: 20000000, dp_stor: 500000, dp_gross: 2000000, tenor: 36, angsuran: 900000, subsidi: 800000, nama_sales: 'ANI', keterangan: '',
  });
  assert.equal(s.baris[0].nomorBaris, 3);
});

test('leasing dealer diterjemahkan, tanda "-" menjadi kosong, HP angka diberi nol', () => {
  const s = bacaSheetPenjualan(sheet(
    baris({ leasing: 'ADIRA DH MANDALA', hp: 81200000002, ket: 'TIDAK ADA MOTORYAKU' }),
    baris({ leasing: 'ADMF' }),
    baris({ leasing: 'PT. 1204 ADIRA SYARIEF MANSYUR' }),
    baris({ leasing: 'cash ', gross: '-', tenor: '-', angsuran: '-', subsidi: '-' }),
  )).baris.map((b) => b.data);
  assert.deepEqual(s.map((d) => d.leasing), ['MANDALA', 'ADIRA', 'MANDALA', 'CASH']);
  assert.equal(s[0].no_hp1, '081200000002');
  assert.equal(s[0].keterangan, 'MOTOROYAKU BELUM ADA');
  assert.deepEqual([s[3].dp_gross, s[3].tenor, s[3].angsuran, s[3].subsidi], [0, null, 0, 0]);
});

test('nomor cadangan dihitung, baris total dan sheet lain dilewati, judul sales kosong tetap terbaca', () => {
  const kepala = [...KEPALA]; kepala[24] = ' ';
  const total = Array(27).fill(''); total[0] = 'TOTAL PENJUALAN'; total[5] = 170;
  const s = bacaSheetPenjualan({ nama: 'DATA JUALAN POS BUOL', nilai: [kepala, KEPALA2, baris(), [2, 502, '06/12/2026'], total] });
  assert.equal(s.kategori, 'BASTK POS BUOL');
  assert.equal(s.baris.length, 1);
  assert.equal(s.cadangan, 1);
  assert.equal(s.baris[0].data.nama_sales, 'ANI');
  assert.equal(bacaSheetPenjualan({ nama: 'DASHBOARD', nilai: [['a', 'b']] }), null);
});

const periksa = (isi, bastk = [BASTK], spa = []) => periksaImpor(bacaSheetPenjualan(sheet(...isi)).baris, bastk, spa, '2026-12-31');

test('cocok dengan BASTK: terhubung, nomor lengkap dipakai, tanpa catatan', () => {
  const [p] = periksa([baris()]);
  assert.equal(p.status, 'baru');
  assert.equal(p.data.bastk_id, 'b1');
  assert.equal(p.data.no_bastk, '501/MP/BL/XII/2026');
  assert.deepEqual(p.catatan, []);
});

test('perbedaan dengan BASTK dan isian janggal dicatat tetapi tetap bisa disimpan', () => {
  const [p] = periksa([baris({ tgl: '06/12/2026', leasing: 'ADMF', rangka: 'MH1AAAAAAAA000009', nik: '720000000000001', sales: '' })]);
  assert.equal(p.status, 'baru');
  assert.equal(p.catatan.length, 5);
  assert.match(p.catatan.join(' '), /Leasing ADMF, di BASTK FIF/);
  const [q] = periksa([baris()], []);
  assert.deepEqual(q.catatan, ['BASTK tidak ada di aplikasi']);
  assert.equal(q.data.bastk_id, null);
});

test('yang wajib salah atau ganda tidak bisa disimpan', () => {
  const [a, b, c, d] = periksa([baris({ tgl: 'besok' }), baris(), baris({ rangka: 'MH1AAAAAAAA000002' }), baris({ nomor: 503, tgl: '05/12/2027' })]);
  assert.equal(a.status, 'galat');
  assert.equal(b.status, 'galat');
  assert.equal(c.status, 'galat');
  assert.match(b.galat.join(), /Nomor BASTK ganda/);
  assert.match(d.galat.join(), /belum terjadi/);
});

test('unggah ulang: yang sama dilewati, yang beda tidak ditimpa kecuali diminta, sel kosong tidak menghapus', () => {
  const lama = { ...periksa([baris()])[0].data, id: 's1' };
  assert.equal(periksa([baris()], [BASTK], [lama])[0].status, 'sama');
  const beda = periksa([baris({ sales: 'RINI', kerja: '' }), baris({ nomor: 504, rangka: 'MH1AAAAAAAA000004' })], [BASTK], [lama]);
  assert.equal(beda[0].status, 'beda');
  assert.deepEqual(beda[0].beda, [{ kolom: 'Sales', lama: 'ANI', baru: 'RINI' }]);
  assert.equal(siapSimpan(beda, false).length, 1);
  const semua = siapSimpan(beda, true);
  assert.equal(semua.length, 2);
  assert.equal(semua[0].id, 's1');
  assert.equal(semua[0].pekerjaan, 'PETANI');
  assert.equal(semua[0].nama_sales, 'RINI');
});

test('nomor sama di tahun lain bukan data yang sama', () => {
  const lama = { ...periksa([baris()])[0].data, id: 's1', bastk_id: null, no_bastk: '0501', tanggal_bastk: '2025-12-05', no_rangka: 'LAIN' };
  assert.equal(periksa([baris()], [], [lama])[0].status, 'baru');
  assert.equal(periksa([baris()], [], [{ ...lama, tanggal_bastk: '2026-12-05' }])[0].status, 'beda');
});

test('laporan: per lokasi, sales, leasing, motor, harian, dan target', () => {
  const r = (kategori, nama_sales, leasing, jenis_motor, tgl, unit = 1) => ({ kategori, nama_sales, leasing, jenis_motor, tanggal_bastk: `2026-12-${tgl}`, unit, otr: 10, kecamatan: 'KEC A' });
  const L = hitungLaporan({
    bulan: '2026-12',
    baris: [r('BASTK INDUK', 'ANI', 'FIF', 'A', '01'), r('BASTK INDUK', 'ANI', 'CASH', 'B', '01'), r('BASTK POS BUOL', 'RINI', 'MMF', 'A', '31', 2), r('BASTK INDUK', '', 'FIF', '', '02')],
    sales: [{ nama: 'ANI', bagian: 'CS', target: 2, karyawan_id: 'k1' }, { nama: 'TUTI', bagian: 'CS', target: 12, karyawan_id: null }],
    target: [{ kategori: 'BASTK INDUK', target: 6 }],
  });
  assert.equal(L.unit, 5);
  assert.equal(L.otr, 40);
  assert.deepEqual(L.lokasi.map((x) => [x.kategori, x.unit, x.target]), [['BASTK INDUK', 3, 6], ['BASTK POS BUOL', 2, 0], ['BASTK POS LAKEA', 0, 0]]);
  assert.deepEqual(L.leasing.map((x) => [x.kunci, x.unit]), [['FIF', 2], ['ADIRA', 0], ['MANDALA', 0], ['CASH', 1], ['MMF', 2]]);
  assert.deepEqual(L.sales.map((x) => [x.nama, x.unit, x.target]), [['ANI', 2, 2], ['RINI', 2, 0], ['', 1, 0], ['TUTI', 0, 12]]);
  assert.equal(L.sales[0].leasing.CASH, 1);
  assert.equal(L.sales.reduce((t, s) => t + s.unit, 0), L.unit);
  assert.deepEqual(L.motor[0], { nama: 'A', 'BASTK INDUK': 1, 'BASTK POS BUOL': 2, 'BASTK POS LAKEA': 0, unit: 3 });
  assert.equal(L.harian.length, 31);
  assert.deepEqual([L.harian[0].unit, L.harian[30].unit], [2, 2]);
});

test('saran karyawan hanya bila tepat satu yang cocok', () => {
  const k = [{ id: '1', nama: 'SARMILA CONTOH' }, { id: '2', nama: 'SRI WANDA SATU' }, { id: '3', nama: 'SRI WANDA DUA' }];
  assert.equal(tebakKaryawan('MILA', k)?.id, '1');
  assert.equal(tebakKaryawan('WANDA', k), null);
  assert.equal(tebakKaryawan('XX', k), null);
});

test('target bulanan: Dealer Induk adalah sisanya, Marketing tidak menambah total', () => {
  const t = susunTarget({ total: 100, buol: 20, lakea: 10, marketing: 30 });
  assert.equal(t.induk, 70);
  assert.deepEqual(isianTarget(t.baris), { total: 100, buol: 20, lakea: 10, marketing: 30 });
  const jual = (kategori, nama_sales) => ({ kategori, nama_sales, leasing: 'FIF', unit: 1, tanggal_bastk: '2026-12-01', otr: 1 });
  const L = hitungLaporan({ bulan: '2026-12', baris: [jual('BASTK INDUK', 'ANI'), jual('BASTK INDUK', 'BUDI'), jual('BASTK POS BUOL', 'BUDI')], sales: [{ nama: 'BUDI', bagian: 'MARKETING' }, { nama: 'ANI', bagian: 'CS' }], target: t.baris });
  assert.equal(L.target, 100); assert.deepEqual(L.marketing, { unit: 1, target: 30 });
  assert.match(susunTarget({ total: 0, buol: 0, lakea: 0, marketing: 0 }).galat, /total/);
  assert.match(susunTarget({ total: 10, buol: 9, lakea: 9, marketing: 0 }).galat, /Pos/);
  assert.match(susunTarget({ total: 100, buol: 20, lakea: 10, marketing: 80 }).galat, /70 unit/);
});
