import test from 'node:test';
import assert from 'node:assert/strict';
import { bacaLaporanMesin, jamPerSesi, kodeHari, hitungRekap, jumlahHari, hariMinggu, susunAturan, hitungBulan, daftarTelat, daftarTanggal, akhirPerMesin, KODE_HARI, KODE_SESI } from './absensi.js';
import { bacaSlipGaji } from './slipGaji.js';

// Semua nama dan angka di sini karangan.
const tanggal = Array.from({ length: 31 }, (_, i) => String(i + 1));
const laporan = [
  ['Lap. Detail Absensi'],
  ['Waktu Absen', '', '2026-01-01 ~ 2026-01-31', '', 'Tabulasi', '2026-01-31'],
  tanggal,
  ['ID:', '', '7', '', 'Nama:', '', 'CONTOH', '', 'Dept.:', '', 'Perusahaan'],
  ['', '', '08:0313:1017:00', '', '8:20\n13:40\n16:50'],
  ['ID:', '', '9', '', 'Nama:', '', 'KEDUA', 'Dept.:'],
  [],
  ['ID:', '', '', '', 'Nama:', '', '', 'Dept.:'],
  ['08:00'],
];

test('laporan mesin: jam menempel dipisah, tanggal dari kolom, ID kosong dilewati', () => {
  const l = bacaLaporanMesin(laporan);
  assert.equal(l.mulai, '2026-01-01');
  assert.deepEqual(l.orang.map((o) => [o.id, o.nama]), [[7, 'CONTOH'], [9, 'KEDUA']]);
  assert.deepEqual(l.orang[0].hari, { '2026-01-03': ['08:03', '13:10', '17:00'], '2026-01-05': ['08:20', '13:40', '16:50'] });
  assert.deepEqual(l.orang[1].hari, {});
});

test('laporan periode 26–25 menyeberang bulan', () => {
  const l = bacaLaporanMesin([['2026-01-26 ~ 2026-02-25'], ['26', '27', '28', '29', '30', '31', '1', '2'], ['ID: 3', 'Nama: A'], ['08:00', '', '', '', '', '', '', '08:10']]);
  assert.deepEqual(Object.keys(l.orang[0].hari), ['2026-01-26', '2026-02-02']);
});

test('file lain ditolak', () => assert.equal(bacaLaporanMesin([['No.', 'Nama'], ['1', 'A']]), null));

test('batas jam: tepat di batas belum telat', () => {
  assert.deepEqual(jamPerSesi(['13:30', '08:15', '17:00']), { pagi: '08:15', siang: '13:30', sore: '17:00' });
  const k = (jam) => { const h = kodeHari({ jam }); return h.pagi + h.siang + h.sore; };
  assert.equal(k(['08:15', '13:30', '17:00']), '...');
  assert.equal(k(['08:16', '13:31', '16:59']), 'LLL');
  assert.equal(k(['12:05', '08:00', '17:00']), '.?.'); // keluar makan siang bukan absen siang
});

test('jam kosong tidak ditebak dan belum dipotong', () => {
  const h = kodeHari({ jam: ['08:00', '17:00'] });
  assert.equal(h.siang, '?');
  assert.ok(h.periksa);
  assert.equal(hitungRekap([h, kodeHari({})], 3000000).total, 0);
  assert.equal(hitungRekap([h, kodeHari({})], 3000000).periksa, 2);
});

test('koreksi, toleransi, cuti, dan libur', () => {
  assert.equal(kodeHari({ jam: ['09:00', '17:00'], hari: { toleransi_pagi: true, toleransi_siang: true } }).pagi, '.');
  assert.equal(kodeHari({ hari: { toleransi_pagi: true } }).pagi, '?'); // tidak masuk sama sekali tetap ditanyakan
  assert.equal(kodeHari({ cuti: 'TAHUNAN' }).pagi, 'C');
  assert.equal(kodeHari({ cuti: 'LAINNYA' }).pagi, '?');
  assert.equal(kodeHari({ jam: ['08:00', '13:00', '17:00'], cuti: 'TAHUNAN' }).pagi, '.');
  assert.equal(kodeHari({ koreksi: { kode_hari: 'A' }, jam: ['08:00'] }).pagi, 'A');
  assert.equal(kodeHari({ koreksi: { siang: 'AS' }, jam: ['08:00'] }).periksa, false);
  assert.equal(kodeHari({ hari: { libur: true }, koreksi: { kode_hari: 'A' } }).libur, true);
  assert.equal(kodeHari({ tanpaMesin: true }).sore, '.');
});

test('keterangan PD, CM, CML, ID, dan IJK tidak dipotong', () => {
  for (const kode_hari of ['PD', 'CM', 'CML', 'ID', 'C', 'S']) {
    const h = kodeHari({ koreksi: { kode_hari } });
    assert.deepEqual([h.pagi, h.periksa, hitungRekap([h], 3100000).total], [kode_hari, false, 0]);
  }
  for (const kode of ['PD', 'IJK']) {
    const kosong = kodeHari({ jam: ['08:00'], koreksi: { siang: kode, sore: kode } }); // pagi absen, lalu bertugas di luar
    assert.deepEqual([kosong.pagi, kosong.siang, kosong.sore, kosong.periksa, hitungRekap([kosong], 3100000).total], ['.', kode, kode, false, 0]);
    const telat = kodeHari({ jam: ['10:00', '13:00', '17:00'], koreksi: { pagi: kode } }); // jam telatnya sudah dijelaskan
    assert.equal(hitungRekap([telat], 3100000).total, 0);
  }
  assert.equal(kodeHari({ cuti: 'MENIKAH' }).pagi, 'CM');
  assert.equal(kodeHari({ cuti: 'DUKA' }).pagi, 'ID');
  assert.deepEqual([...KODE_HARI, ...KODE_SESI].filter((k) => k.potong).map((k) => k.value), ['I', 'A', 'L', 'IS', 'AS']);
});

test('potongan sama dengan rumus Excel', () => {
  const L = { pagi: 'L', siang: 'L', sore: 'L' };
  const r = hitungRekap([L, L, { pagi: 'A', penuh: true }, { pagi: 'AS', siang: '.', sore: '.' }, { pagi: 'I', penuh: true }, { pagi: 'IS', siang: '.', sore: '.' }, { pagi: 'C', penuh: true }], 3100000);
  assert.equal(r.potTelat, 50000);
  assert.equal(r.potAlpa, 310000 + 155000);
  assert.equal(r.potIzin, 155000); // 3.100.000 / 30 x 1,5, bukan / 31
  assert.equal(r.C, 1);
  assert.equal(r.total, 50000 + 465000 + 155000);
});

const KELOMPOK = { pagi_batas: '08:30:00', pagi_potongan: 7000, siang_batas: null, siang_potongan: 5000, sore_batas: '16:30:00', sore_potongan: 3000, hanya_kontrak: false };

test('jam kerja per kelompok: sesi tanpa batas tidak ditanyakan dan tidak dipotong', () => {
  const aturan = susunAturan(KELOMPOK, 'TETAP');
  const h = kodeHari({ jam: ['08:31', '16:29'], aturan });
  assert.deepEqual([h.pagi, h.siang, h.sore, h.periksa], ['L', '', 'L', false]);
  assert.equal(kodeHari({ jam: ['08:30', '14:50', '16:30'], aturan }).siang, '');
  assert.equal(hitungRekap([h], 0, aturan).potTelat, 10000);
  assert.equal(kodeHari({ jam: [], aturan }).kosong, true); // tidak masuk seharian tetap ditanyakan
  assert.equal(kodeHari({ tanpaMesin: true, aturan }).siang, '');
});

test('potongan khusus kontrak: karyawan tetap dicatat telat tanpa dipotong', () => {
  const k = { ...KELOMPOK, hanya_kontrak: true }, h = [{ pagi: 'L', siang: '', sore: '.' }];
  const tetap = hitungRekap(h, 0, susunAturan(k, 'TETAP'));
  assert.deepEqual([tetap.pagi, tetap.potTelat], [1, 0]);
  assert.equal(hitungRekap(h, 0, susunAturan(k, 'KONTRAK')).potTelat, 7000);
});

test('jam 00:00 dari mesin bukan absen pagi', () => {
  assert.equal(kodeHari({ jam: ['00:00', '08:40', '13:00', '17:00'] }).pagi, 'L');
  assert.equal(kodeHari({ jam: ['00:00'] }).kosong, true);
});

// Data satu bulan: jam yang sama untuk semua orang pada tanggal yang disebut
const bulanUji = (jumlah, perTanggal, hari = {}, mesin = () => 'INDUK') => {
  const orang = Array.from({ length: jumlah }, (_, i) => ({ id: `o${i}`, gaji: 0 })), jam = {};
  for (const [t, isi] of Object.entries(perTanggal)) orang.forEach((o, i) => { const j = isi(i); if (j) jam[`${o.id}|2026-06-${t}`] = j; });
  const mesinOrang = Object.fromEntries(orang.map((o, i) => [o.id, [mesin(i)]]));
  const akhirMesin = akhirPerMesin(Object.entries(jam).map(([k, j]) => ({ mesin: mesinOrang[k.split('|')[0]][0], tanggal: k.split('|')[1], jam: j })));
  const data = { jam, koreksi: {}, hari, cuti: {}, dasar: {}, mesinOrang, akhirMesin };
  return { data, orang, hasil: hitungBulan(data, '2026-06', orang) };
};
const TEPAT = ['08:00', '13:00', '17:00'];

test('satu orang absen di tanggal merah tidak menjadikannya hari kerja', () => {
  const isi = { '01': () => TEPAT, '02': (i) => (i === 0 ? ['10:03', '15:44'] : null), '03': () => TEPAT };
  const { hasil } = bulanUji(20, isi);
  assert.equal(hasil.hari['2026-06-02'].libur, true);
  assert.deepEqual(hasil.catatan.liburOtomatis, [{ tanggal: '2026-06-02', jumlah: 1 }]);
  assert.equal(hasil.baris[0].n.periksa + hasil.baris[1].n.periksa + hasil.baris[0].n.potTelat, 0);
  const paksa = bulanUji(20, isi, { '2026-06-02': { libur: false } }).hasil; // admin menetapkan hari kerja
  assert.equal(paksa.baris[1].n.periksa, 1);
  assert.equal(paksa.catatan.liburOtomatis.length, 0);
});

test('absen yang ditarik sebelum jam pulang: telat tetap terbaca, yang belum ada tidak ditanyakan', () => {
  const { hasil } = bulanUji(10, { '01': () => TEPAT, '02': (i) => (i === 0 ? ['08:30', '13:00'] : i === 1 ? null : ['08:00']) });
  assert.deepEqual(hasil.catatan.belumLengkap, [{ mesin: 'INDUK', tanggal: '2026-06-02', sore: false }]);
  assert.equal(hasil.baris[0].n.pagi, 1);
  assert.equal(hasil.baris.reduce((t, b) => t + b.n.periksa, 0), 0);
  assert.equal(hasil.catatan.belumAda[0], '2026-06-03');
  assert.deepEqual(bulanUji(10, { '01': () => TEPAT }).hasil.catatan.belumLengkap, []);
});

test('dua mesin yang ditarik di waktu berbeda tidak saling mengganggu', () => {
  const mesin = (i) => (i < 6 ? 'INDUK' : 'POS');
  // Tanggal 2: Induk ditarik siang, Pos sudah lengkap. Tanggal 3: baru ada dari Pos, dan orang ke-9 tidak masuk
  const { hasil } = bulanUji(10, { '01': () => TEPAT, '02': (i) => (i < 6 ? ['08:00'] : TEPAT), '03': (i) => (i < 6 || i === 9 ? null : TEPAT) }, {}, mesin);
  assert.deepEqual(hasil.baris.map((b) => b.n.periksa), [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(hasil.catatan.belumLengkap, [{ mesin: 'INDUK', tanggal: '2026-06-02', sore: false }]);
  // Mesin yang filenya belum diunggah sama sekali: belum dihitung, bukan dianggap bolos
  const tanpaPos = bulanUji(10, { '01': (i) => (i < 6 ? TEPAT : null) }, {}, mesin).hasil;
  assert.equal(tanpaPos.baris[9].n.periksa, 0);
});

test('daftar telat: menit, telat bersama, dan yang hampir selalu lewat batas', () => {
  const hari = Object.fromEntries(['01', '02', '03', '04', '05'].map((t) => [t, (i) => (i === 0 ? ['08:00', '14:40', '17:00'] : t === '05' && i < 6 ? ['09:15', '13:00', '17:00'] : TEPAT)]));
  const { data, hasil } = bulanUji(10, hari);
  const d = daftarTelat(hasil, '2026-06', data.jam);
  assert.deepEqual(d.orang[0].selalu, ['siang']);
  assert.equal(d.orang[0].menit, 70 * 5);
  assert.deepEqual(d.orang[1].rincian, [{ tanggal: '2026-06-05', kunci: 'pagi', jam: '09:15', batas: '08:15', menit: 60, potongan: 10000 }]);
  assert.deepEqual(d.bersama, [{ tanggal: '2026-06-05', kunci: 'pagi', telat: 5, hadir: 10 }]);
});

test('hari sebelum mulai kerja tidak dihitung kosong, kecuali ternyata ada sidik jari', () => {
  const isi = (i) => (i === 9 ? null : TEPAT);
  const { data, orang } = bulanUji(10, { '01': isi, '02': isi, '03': (i) => (i === 9 ? ['17:45'] : TEPAT), '04': isi });
  const kode = (tanggal_masuk) => hitungBulan(data, '2026-06', orang.map((o) => (o.id === 'o9' ? { ...o, tanggal_masuk } : o))).baris[9];
  assert.equal(kode(null).n.periksa, 5); // tanggal 1, 2, 4 kosong; tanggal 3 pagi dan siang
  const baru = kode('2026-06-03');
  assert.deepEqual([baru.kode[0].belumMasuk, baru.kode[1].belumMasuk, baru.n.periksa], [true, true, 3]);
  assert.equal(kode('2026-06-04').n.periksa, 3); // sidik jari tanggal 3 tetap terbaca
  assert.equal(kodeHari({ hari: { belumMasuk: true }, tanpaMesin: true }).pagi, '');
});

test('kalender', () => { assert.equal(jumlahHari('2028-02'), 29); assert.equal(hariMinggu('2026-01-04'), true); });

test('slip gaji: baris nomor kolom, baris kosong, dan TOTAL dilewati', () => {
  const s = bacaSlipGaji([
    { nilai: [['No.', 'Nama Karyawan', 'Jabatan', 'Status Karyawan', 'PENERIMAAN'], ['', '', '', '', 'Gaji Pokok', 'Pot. BPJS'], [1, 2, 3, 4, 5, 6], [1, 'budi  contoh', 'Kasir', 'Tetap', 2000000, 82000], [2, 'Ani', 'Marketing', 'Kontrak', 0, 0], [3, '', 'Marketing', 'Kontrak', '#REF!', 0], ['TOTAL', '', '', '', 2000000]] },
    { nilai: [['', 'Buol, Januari 2024']] },
  ]);
  assert.equal(s.periode, 'Januari 2024');
  assert.deepEqual(s.baris.map((b) => [b.nama, b.status_kerja, b.gaji_pokok, b.pot_bpjs]), [['BUDI CONTOH', 'TETAP', 2000000, 82000], ['ANI', 'KONTRAK', 0, 0]]);
});

test('sesi tanpa potongan: absen tetap wajib, telat tidak dipotong dan tidak diperingatkan', () => {
  const bebas = { pagi: { batas: '08:15', potongan: 0 }, siang: { batas: '13:30', potongan: 0 }, sore: { batas: '17:00', potongan: 10000 } };
  const tgl = daftarTanggal('2026-12'), jam = Object.fromEntries(tgl.map((t, i) => [`a|${t}`, i === 1 ? ['08:05', '17:00'] : ['08:05', '14:40', '17:00']]));
  const hasil = hitungBulan({ jam, koreksi: {}, hari: {}, cuti: {}, dasar: {}, mesinOrang: { a: ['INDUK'] }, akhirMesin: { INDUK: { tanggal: '2026-12-31', sore: true } } }, '2026-12', [{ id: 'a', gaji: 0, aturan: bebas }]), { n, kode } = hasil.baris[0];
  assert.equal(kode[1].siang, '?'); // tidak absen siang tetap ditanyakan
  assert.deepEqual([n.siang > 20, n.potTelat, n.periksa], [true, 0, 1]);
  assert.deepEqual(daftarTelat(hasil, '2026-12', jam).orang[0].selalu, []);
});
