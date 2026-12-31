// Laporan bulanan untuk atasan, dengan model file "Absen (Bulan)" milik dealer: Rekap Absen, Absen Marketing, Lembur,
// Rekap Cuti, dan List gaji. Tanpa Supabase dan tanpa React, supaya bisa diuji (laporanExcel.test.js).
// SAKTI: Jumlah kode, potongan, lembur, dan total ditulis sebagai rumus hidup beserta hasilnya, jadi atasan bisa menelusurinya.
import { PEMBAGI_IZIN, SESI, daftarTanggal, hitungBulan } from './absensi.js';
import { PENERIMAAN, POTONGAN, menitLembur, sisaCuti, upahLembur } from './gaji.js';
import { GARIS, TENGAH, huruf as hurufDasar, isi as isiDasar, isiWarna, rumus } from './insentifExcel.js';
import { kelompokJabatan } from './karyawan.js';

export const huruf = (lain) => hurufDasar({ name: 'Calibri', size: 11, ...lain });
export const isi = (ws, alamat, nilai, gaya = {}) => isiDasar(ws, alamat, nilai, { font: huruf(), ...gaya });
const TEBAL = { style: 'medium', color: { argb: 'FF000000' } };
export const ANGKA = '#,##0;-#,##0;"-"';
const W = Object.fromEntries(Object.entries({
  kuning: 'FFFFFF00', abu: 'FFBFBFBF', hadir: 'FFDAEEF3', krem: 'FFFFFFCC', merahMuda: 'FFFF99FF', ungu: 'FFFFCCFF', biru: 'FF00B0F0', merah: 'FFFF0000', oranye: 'FFFFC000',
  biruMuda: 'FFCCECFF', hijau: 'FFCCFF99', lembur: 'FF00FFFF', hitam: 'FF000000', penerimaan: 'FFFFFFCC', pengeluaran: 'FFC5D9F1', kepala: 'FFEBF1DE',
}).map(([k, v]) => [k, isiWarna(v)]));
export const WARNA_KODE = { L: 'FFFFC000', C: 'FFFF99FF', CM: 'FFFF99FF', CML: 'FFFF99FF', S: 'FF92D050', I: 'FF00B0F0', IS: 'FF00B0F0', A: 'FFFF0000', AS: 'FFFF0000', IJK: 'FFCCC0DA', PD: 'FFFFFFFF', ID: 'FFFFFFFF', LMB: 'FF00FFFF', '?': 'FFFFFF00' };

// 1 -> A, 27 -> AA
export const kolom = (n) => { let s = ''; for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s; return s; };
const POIN_KOLOM = 5.25; // lebar satu huruf Calibri 11, dalam poin

// Landscape Legal: lebar disesuaikan lewat skala (bukan "muat satu halaman") supaya pemisah halaman tetap dipakai Excel
export function lembar(buku, nama, warna, lebar, { baku = 1, potret = false } = {}) {
  const skala = Math.min(100, Math.floor((100 * (potret ? 540 : 915)) / (lebar.reduce((t, w) => t + w, 0) * POIN_KOLOM + lebar.length * 3.75)));
  const ws = buku.addWorksheet(nama, { properties: { tabColor: { argb: warna } }, pageSetup: { paperSize: 5, orientation: potret ? 'portrait' : 'landscape', scale: skala, horizontalCentered: true, margins: { left: 0.35, right: 0.35, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } } });
  lebar.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.pageSetup.printTitlesRow = `1:${baku}`;
  return { ws, tinggiHalaman: ((potret ? 950 : 554) * 100) / skala };
}
export const gabung = (ws, dari, sampai, nilai, gaya) => { if (dari !== sampai) ws.mergeCells(`${dari}:${sampai}`); isi(ws, dari, nilai, gaya); };
export const bingkai = (ws, awal, akhir, dariKolom, sampaiKolom) => {
  for (let k = dariKolom; k <= sampaiKolom; k += 1) {
    const atas = ws.getCell(awal, k), bawah = ws.getCell(akhir, k);
    atas.border = { ...atas.border, top: TEBAL }; bawah.border = { ...bawah.border, bottom: TEBAL };
  }
  for (let b = awal; b <= akhir; b += 1) {
    const kiri = ws.getCell(b, dariKolom), kanan = ws.getCell(b, sampaiKolom);
    kiri.border = { ...kiri.border, left: TEBAL }; kanan.border = { ...kanan.border, right: TEBAL };
  }
};
export const JUDUL = { alignment: { ...TENGAH, wrapText: true } };
export const catat = (ws, no, kolomAkhir, daftar) => {
  for (const [i, teks] of daftar.entries()) gabung(ws, `A${no + i}`, `${kolomAkhir}${no + i}`, teks, { border: {}, font: huruf({ bold: i === 0, color: { argb: 'FFC00000' } }), alignment: { vertical: 'middle', horizontal: 'left' } });
  return no + daftar.length;
};

// Urutan seperti di Excel dealer: admin, pimpinan, koordinator, CS, teknisi, pos, lalu sisanya
const URUT = [/ADMIN|KASIR/, /KEPALA CABANG/, /KOORDINATOR/, /COUNTER SALES|\bCS\b/, /PDI/, /PEMELIHARAAN/, /MEKANIK/, /CLEANING/, /KEPALA POS/];
const urutan = (o) => { const i = URUT.findIndex((p) => p.test((o.jabatan || '').toUpperCase())); return i < 0 ? URUT.length : i; };
export const urutLaporan = (a, b) => urutan(a) - urutan(b) || a.nama.localeCompare(b.nama);

const tanggalPendek = (t) => t.split('-').reverse().join('/');
const ketKerja = (o, tgl) => [o.tanggal_masuk > tgl[0] && `MULAI ${tanggalPendek(o.tanggal_masuk)}`, o.tanggal_keluar && o.tanggal_keluar <= tgl.at(-1) && `KELUAR ${tanggalPendek(o.tanggal_keluar)}`].filter(Boolean);

function sheetAbsen(buku, { nama, warna, judul, baris, tgl, hari, lemburOrang, sisa, ket, periksa, tutup }) {
  // Tarif ditulis di judul bila sama untuk semua yang dipotong di lembar ini (yang Rp0 ditulis di KET.), seperti "Rp. 10.000" di Excel dealer
  const tarifUmum = (s) => { const t = [...new Set(baris.map(({ o }) => o.aturan[s]?.potongan).filter(Boolean))]; return t.length === 1 ? ` --- Rp. ${t[0].toLocaleString('id-ID')}` : ''; };
  const n = tgl.length, H = 4, K = (i) => kolom(H + n + i); // K(0) = kolom pertama setelah tanggal
  const { ws, tinggiHalaman } = lembar(buku, nama, warna, [5, 27, 8, ...Array(n).fill(4.6), 9, 15, 14, 14, 10, 11, 11, 11, 11, 13, 12, 12, 12, 13, 22], { baku: 2 });
  const dua = { border: { left: GARIS, right: GARIS, top: TEBAL, bottom: GARIS } };
  ws.getRow(1).height = 20; ws.getRow(2).height = 100;
  gabung(ws, 'A1', 'A2', 'No.', { ...JUDUL, ...dua }); gabung(ws, 'B1', 'C2', 'Nama', { ...JUDUL, ...dua });
  gabung(ws, 'D1', `${kolom(H + n - 1)}1`, judul, { font: huruf({ bold: true }) });
  tgl.forEach((t, i) => isi(ws, `${kolom(H + i)}2`, i + 1, { fill: hari[t].libur ? W.abu : W.kuning }));
  gabung(ws, `${K(0)}1`, `${K(1)}1`, 'CUTI', { fill: W.ungu });
  gabung(ws, `${K(2)}1`, `${K(8)}1`, 'Akumulasi Potongan', { fill: W.krem });
  gabung(ws, `${K(9)}1`, `${K(13)}1`, 'JUMLAH', {});
  gabung(ws, `${K(14)}1`, `${K(14)}2`, 'KET.', JUDUL);
  [['CUTI DIPAKAI', W.merahMuda], ['SISA CUTI DIBAYARKAN (Hari) ------- Gaji : 30 Hari x Sisa Cuti', W.ungu], ['IZIN (Ada Surat Izin) --- Gaji : 30 Hari = Pot. Perhari', W.biru], ['IZIN Setengah hari (Ada Surat Izin) --- Gaji : 30 Hari = Pot. Perhari /2', W.biru], ['ALPA --- 10% dari Gaji', W.merah], ['ALPA Setengah hari ---- 5% dari Gaji', W.merah],
    ...['pagi', 'siang', 'sore'].map((s) => [`LAMBAT ${s.toUpperCase()}${tarifUmum(s)}`, W.oranye]), ['Gaji (Rp.) / Insentif jika CS tidak target', W.biruMuda], ['Potongan Izin (Rp.)'], ['Potongan Alpa (Rp.)'], ['Potongan Lambat (Rp.)'], ['Total Potongan (Rp.)', W.hijau]]
    .forEach(([t, fill], i) => isi(ws, `${K(i)}2`, t, { ...JUDUL, ...(fill && { fill }) }));

  let no = 3, terpakai = 112;
  const total = [];
  baris.forEach(({ o, kode, n: j, dasar }, urut) => {
    const sesi = SESI.filter(({ kunci }) => o.aturan[kunci]), lembur = lemburOrang[o.id] || new Set();
    const label = [...sesi.map((s) => s.label), ...(lembur.size ? ['Lembur'] : [])];
    const awal = no, akhir = no + label.length - 1, akhirSesi = no + sesi.length - 1, tinggi = label.length * 16;
    if (terpakai + tinggi > tinggiHalaman - 30) { ws.getRow(no - 1).addPageBreak(); terpakai = 112; }
    terpakai += tinggi;
    label.forEach((l, i) => {
      const b = no + i;
      ws.getRow(b).height = 16;
      isi(ws, `C${b}`, l);
      kode.forEach((h, x) => {
        const alamat = `${kolom(H + x)}${b}`, s = sesi[i];
        if (!s) { isi(ws, alamat, lembur.has(tgl[x]) ? 'LMB' : undefined, { fill: lembur.has(tgl[x]) ? W.lembur : hari[tgl[x]].libur ? W.abu : undefined }); return; }
        if (h.libur || h.belumMasuk) { isi(ws, alamat, undefined, { fill: W.abu }); return; }
        const teks = h.penuh ? (i === 0 ? h.pagi : '') : h[s.kunci];
        const warnaKode = WARNA_KODE[h.penuh ? h.pagi : teks];
        isi(ws, alamat, teks || undefined, { fill: warnaKode ? isiWarna(warnaKode) : W.hadir, ...(teks === '?' && { font: huruf({ bold: true, color: { argb: 'FFFF0000' } }) }) });
      });
    });
    const semua = `D${awal}:${kolom(H + n - 1)}${akhirSesi}`, barisSesi = (kunci) => { const i = sesi.findIndex((s) => s.kunci === kunci); return i < 0 ? null : `D${awal + i}:${kolom(H + n - 1)}${awal + i}`; };
    const hitung = (kodeApa, daerah = semua, hasil = 0) => (daerah ? rumus(`COUNTIF(${daerah},"${kodeApa}")`, hasil) : 0);
    const bagian = (i, nilai, gaya) => gabung(ws, `${K(i)}${awal}`, `${K(i)}${akhir}`, nilai, gaya);
    const c = (i) => `${K(i)}${awal}`, tarif = (kunci) => o.aturan[kunci]?.potongan || 0;
    gabung(ws, `A${awal}`, `A${akhir}`, urut + 1, {});
    gabung(ws, `B${awal}`, `B${akhir}`, o.nama, { ...JUDUL });
    bagian(0, hitung('C', semua, j.C)); bagian(1, sisa[o.id] ?? '-', { fill: W.ungu });
    [['I', semua, j.I], ['IS', semua, j.IS], ['A', semua, j.A], ['AS', semua, j.AS], ['L', barisSesi('pagi'), j.pagi], ['L', barisSesi('siang'), j.siang], ['L', barisSesi('sore'), j.sore]].forEach((x, i) => bagian(2 + i, hitung(...x), { fill: W.krem }));
    bagian(9, dasar, { fill: W.biruMuda, numFmt: ANGKA });
    bagian(10, rumus(`ROUND(${c(9)}/${PEMBAGI_IZIN}*(${c(2)}+${c(3)}/2),0)`, j.potIzin), { numFmt: ANGKA });
    bagian(11, rumus(`ROUND(${c(9)}*(${c(4)}*10%+${c(5)}*5%),0)`, j.potAlpa), { numFmt: ANGKA });
    bagian(12, rumus(`${c(6)}*${tarif('pagi')}+${c(7)}*${tarif('siang')}+${c(8)}*${tarif('sore')}`, j.potTelat), { numFmt: ANGKA });
    bagian(13, rumus(`SUM(${c(10)}:${c(12)})`, j.total), { fill: W.hijau, numFmt: ANGKA, font: huruf({ bold: true }) });
    bagian(14, ket(o, j), { ...JUDUL, font: huruf({ size: 10 }) });
    bingkai(ws, awal, akhir, 1, H + n + 14);
    total.push(awal); no = akhir + 1;
  });
  ws.getRow(no).height = 22;
  gabung(ws, `A${no}`, `${K(9)}${no}`, 'TOTAL', { font: huruf({ bold: true }), fill: W.kuning });
  [['potIzin', 10], ['potAlpa', 11], ['potTelat', 12], ['total', 13]].forEach(([kunci, i]) => isi(ws, `${K(i)}${no}`, total.length ? rumus(`SUM(${K(i)}3:${K(i)}${no - 1})`, baris.reduce((t, b) => t + b.n[kunci], 0)) : 0, { font: huruf({ bold: true }), fill: W.kuning, numFmt: ANGKA }));
  isi(ws, `${K(14)}${no}`, undefined, { fill: W.kuning });
  bingkai(ws, no, no, 1, H + n + 14);
  no += 2;
  if (tutup < tgl.at(-1)) no = catat(ws, no, kolom(H + n - 1), [`Dihitung s/d ${tanggalPendek(tutup)} (tutup buku)`]) + 1;
  if (periksa) no = catat(ws, no, kolom(H + n - 1), ['BELUM FINAL', `${periksa} absen bertanda ? belum diputuskan dan belum dipotong.`]) + 1;
  [['* NOTE :'], ['.', 'Hadir'], ['L', 'Lambat / Pulang Cepat'], ['C', 'Cuti'], ['S', 'Sakit'], ['I / IS', 'Izin / Izin Setengah Hari'], ['A / AS', 'Alpa / Alpa Setengah Hari'], ['PD', 'Perjalanan Dinas'], ['CM', 'Cuti Menikah'], ['CML', 'Cuti Melahirkan'], ['ID', 'Izin Kedukaan'], ['IJK', 'Izin Jam Kerja'], ['LMB', 'Lembur']]
    .forEach(([k, arti], i) => gabung(ws, `A${no + i}`, `C${no + i}`, arti ? `${k} = ${arti}` : k, { border: {}, fill: W.hitam, font: huruf({ color: { argb: 'FFFFFFFF' } }), alignment: { vertical: 'middle', horizontal: 'left', indent: 1 } }));
  ws.views = [{ state: 'frozen', xSplit: 3, ySplit: 2, showGridLines: false }];
  ws.pageSetup.printArea = `A1:${K(14)}${no + 12}`;
}

const pecahanHari = (jam) => { const [j, m] = jam.split(':').map(Number); return (j * 60 + m) / 1440; };
const DURASI = '[h]" Jam, "mm" Menit"';

function sheetLembur(buku, { judul, kelompok, tgl }) {
  const { ws } = lembar(buku, 'Lembur', 'FFFFC000', [5, 34, 11, 13, 13, 19, 19, 13, 18, 30], { baku: 2 });
  ws.getRow(1).height = 24; ws.getRow(2).height = 34;
  const tebal = { font: huruf({ bold: true, size: 12 }) };
  gabung(ws, 'A1', 'H1', `LEMBUR ${judul}`, { ...tebal, fill: W.oranye });
  gabung(ws, 'I1', 'I2', 'Total Lembur yang harus dibayarkan', { ...JUDUL, ...tebal, fill: W.kuning }); gabung(ws, 'J1', 'J2', 'Keterangan', { ...JUDUL, ...tebal, fill: W.kuning });
  ['No.', 'Nama', 'Tanggal', 'Jam Masuk Lembur', 'Jam Keluar Lembur', 'Jumlah Jam Lembur', 'Total Jam Lembur', 'Harga 1 Jam'].forEach((t, i) => isi(ws, `${kolom(i + 1)}2`, t, { ...JUDUL, ...tebal, fill: W.kuning }));
  let no = 3, semua = 0;
  kelompok.forEach(({ nama, daftar }, urut) => {
    const awal = no, akhir = no + daftar.length - 1;
    daftar.forEach((l, i) => {
      const b = awal + i, bulanIni = l.tanggal >= tgl[0] && l.tanggal <= tgl.at(-1);
      ws.getRow(b).height = 19;
      isi(ws, `C${b}`, bulanIni ? Number(l.tanggal.slice(8)) : tanggalPendek(l.tanggal));
      isi(ws, `D${b}`, pecahanHari(l.mulai), { numFmt: 'hh:mm' }); isi(ws, `E${b}`, pecahanHari(l.selesai), { numFmt: 'hh:mm' });
      isi(ws, `F${b}`, rumus(`IF(E${b}>=D${b},E${b}-D${b},E${b}-D${b}+1)`, menitLembur(l.mulai, l.selesai) / 1440), { numFmt: DURASI });
      isi(ws, `H${b}`, l.tarif, { numFmt: ANGKA });
    });
    const menit = daftar.reduce((t, l) => t + menitLembur(l.mulai, l.selesai), 0), upah = daftar.reduce((t, l) => t + upahLembur(l), 0);
    gabung(ws, `A${awal}`, `A${akhir}`, urut + 1, {}); gabung(ws, `B${awal}`, `B${akhir}`, nama, JUDUL);
    gabung(ws, `G${awal}`, `G${akhir}`, rumus(`SUM(F${awal}:F${akhir})`, menit / 1440), { numFmt: DURASI, fill: isiWarna('FFE4DFEC') });
    gabung(ws, `I${awal}`, `I${akhir}`, rumus(`ROUND(SUMPRODUCT(F${awal}:F${akhir},H${awal}:H${akhir})*24,0)`, upah), { numFmt: ANGKA, fill: isiWarna('FFD8E4BC') });
    gabung(ws, `J${awal}`, `J${akhir}`, [...new Set(daftar.map((l) => l.keterangan).filter(Boolean))].join('; ') || undefined, JUDUL);
    bingkai(ws, awal, akhir, 1, 10);
    semua += upah; no = akhir + 1;
  });
  if (!kelompok.length) { gabung(ws, 'A3', 'J3', 'Tidak ada lembur bulan ini', {}); no = 4; }
  ws.getRow(no).height = 22;
  gabung(ws, `A${no}`, `H${no}`, 'TOTAL', { ...tebal, fill: W.kuning });
  isi(ws, `I${no}`, kelompok.length ? rumus(`SUM(I3:I${no - 1})`, semua) : 0, { ...tebal, fill: W.kuning, numFmt: ANGKA }); isi(ws, `J${no}`, undefined, { fill: W.kuning });
  bingkai(ws, no, no, 1, 10);
  ws.views = [{ state: 'frozen', ySplit: 2, showGridLines: false }];
  ws.pageSetup.printArea = `A1:J${no}`;
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agust', 'Sept', 'Okt', 'Nov', 'Des'];
function sheetCuti(buku, { judul, cuti, sampaiBulan }) {
  const { ws } = lembar(buku, 'Rekap Cuti', 'FFFF99FF', [5, 34, ...Array(12).fill(6), 9, 13, 13, 14, 14, 24], { baku: 2 });
  ws.getRow(1).height = 20; ws.getRow(2).height = 78;
  gabung(ws, 'A1', 'A2', 'No.', JUDUL); gabung(ws, 'B1', 'B2', 'Nama', JUDUL); gabung(ws, 'C1', 'S1', `REKAP CUTI s/d ${judul}`, { font: huruf({ bold: true }) }); gabung(ws, 'T1', 'T2', 'KET.', JUDUL);
  const selang = (i) => isiWarna(i % 2 ? 'FFFCD5B4' : 'FFFDE9D9');
  BULAN.forEach((b, i) => isi(ws, `${kolom(3 + i)}2`, b, { font: huruf({ bold: true }), fill: selang(i) }));
  [['JATAH CUTI'], ['TOTAL CUTI DIPAKAI SELAMA SETAHUN'], ['SISA CUTI DIBAYARKAN (Hari) ------- Gaji : 30 Hari x sisa cuti', W.ungu], ['Gaji Pokok', W.biruMuda], ['Total Cuti yg Dibayarkan', isiWarna('FFCCFF33')]].forEach(([t, fill], i) => isi(ws, `${kolom(15 + i)}2`, t, { ...JUDUL, ...(fill && { fill }) }));
  let no = 3;
  cuti.forEach((o, urut) => {
    ws.getRow(no).height = 22;
    isi(ws, `A${no}`, urut + 1); isi(ws, `B${no}`, o.nama, { alignment: { vertical: 'middle', horizontal: 'left', indent: 1, shrinkToFit: true } });
    BULAN.forEach((_, i) => isi(ws, `${kolom(3 + i)}${no}`, i < sampaiBulan ? o.perBulan[i] : undefined, { fill: selang(i) }));
    const dipakai = o.perBulan.slice(0, sampaiBulan).reduce((t, x) => t + x, 0) + o.dipakai_lain, { sisa, dibayar } = sisaCuti({ jatah: o.jatah, dipakai, gaji: o.gaji });
    isi(ws, `O${no}`, o.jatah); isi(ws, `P${no}`, rumus(`SUM(C${no}:N${no})${o.dipakai_lain ? `+${o.dipakai_lain}` : ''}`, dipakai));
    isi(ws, `Q${no}`, rumus(`O${no}-P${no}`, sisa), { fill: W.ungu }); isi(ws, `R${no}`, o.gaji, { fill: W.biruMuda, numFmt: ANGKA });
    isi(ws, `S${no}`, rumus(`ROUND(MAX(Q${no},0)*R${no}/30,0)`, dibayar), { fill: isiWarna('FFCCFF33'), numFmt: ANGKA });
    isi(ws, `T${no}`, [o.dipakai_lain && `${o.dipakai_lain} hari dipakai di luar aplikasi`, o.keterangan].filter(Boolean).join(', ') || undefined, { alignment: { ...TENGAH, shrinkToFit: true } });
    bingkai(ws, no, no, 1, 20);
    no += 1;
  });
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 2, showGridLines: false }];
  ws.pageSetup.printArea = `A1:T${no - 1}`;
}

function sheetGaji(buku, { judul, baris, orang, tgl, peringatan, terkunci }) {
  const semua = [...PENERIMAAN, ...POTONGAN], nK = 4 + semua.length + 4, T = (i) => kolom(4 + semua.length + 1 + i);
  const { ws, tinggiHalaman } = lembar(buku, 'List (Bulan)', 'FF92D050', [5, 36, 22, 10, ...semua.map(() => 12), 14, 14, 15, 24], { baku: 3 });
  ws.getRow(1).height = 20; ws.getRow(2).height = 62; ws.getRow(3).height = 14;
  const tebal = { font: huruf({ bold: true }) };
  ['No.', 'Nama Karyawan', 'Jabatan', 'Status Karyawan'].forEach((t, i) => gabung(ws, `${kolom(i + 1)}1`, `${kolom(i + 1)}2`, t, { ...JUDUL, ...tebal, fill: W.kepala }));
  const akhirTerima = 4 + PENERIMAAN.length, akhirPotong = akhirTerima + POTONGAN.length;
  gabung(ws, 'E1', `${kolom(akhirTerima)}1`, `PENERIMAAN ${judul}`, { ...tebal, fill: W.penerimaan });
  gabung(ws, `${kolom(akhirTerima + 1)}1`, `${kolom(akhirPotong)}1`, 'PENGELUARAN', { ...tebal, fill: W.pengeluaran });
  semua.forEach((k, i) => isi(ws, `${kolom(5 + i)}2`, k.label.replace('Potongan', 'Pot.'), { ...JUDUL, ...tebal, fill: i < PENERIMAAN.length ? W.penerimaan : W.pengeluaran }));
  gabung(ws, `${T(0)}1`, `${T(2)}1`, 'TOTAL PERORANG', { ...tebal, fill: W.kuning });
  ['PENERIMAAN', 'POTONGAN', 'DITERIMA'].forEach((t, i) => isi(ws, `${T(i)}2`, t, { ...JUDUL, ...tebal, fill: W.kuning })); gabung(ws, `${T(3)}1`, `${T(3)}2`, 'KET.', JUDUL);
  for (let i = 1; i <= nK; i += 1) isi(ws, `${kolom(i)}3`, i, { font: huruf({ italic: true, size: 8 }), fill: W.kepala });
  let no = 4, terpakai = 96;
  const jumlahBaris = [], byId = new Map(orang.map((o) => [o.id, o]));
  const barisJumlah = (teks, rumusnya, isiBaris, fill) => {
    ws.getRow(no).height = 21;
    gabung(ws, `A${no}`, `D${no}`, teks, { ...tebal, fill });
    [...semua.map((k) => k.kunci), 'terima', 'potong', 'bersih'].forEach((kunci, i) => isi(ws, `${kolom(5 + i)}${no}`, rumus(rumusnya(kolom(5 + i)), isiBaris.reduce((t, b) => t + (b[kunci] || 0), 0)), { ...tebal, fill, numFmt: ANGKA }));
    isi(ws, `${T(3)}${no}`, undefined, { fill }); bingkai(ws, no, no, 1, nK); no += 1;
  };
  for (const [status, teks] of [['TETAP', 'KARYAWAN TETAP'], ['KONTRAK', 'KARYAWAN KONTRAK']]) {
    const bagian = baris.filter((b) => (b.status_kerja === 'KONTRAK' ? 'KONTRAK' : 'TETAP') === status).sort(urutLaporan);
    if (!bagian.length) continue;
    ws.getRow(no).height = 19;
    gabung(ws, `A${no}`, `${T(3)}${no}`, teks, { ...tebal, fill: W.oranye, alignment: { vertical: 'middle', horizontal: 'left', indent: 1 } });
    no += 1; terpakai += 40;
    const awal = no;
    bagian.forEach((b, i) => {
      if (terpakai + 60 > tinggiHalaman) { ws.getRow(no - 1).addPageBreak(); terpakai = 96; }
      ws.getRow(no).height = 18; terpakai += 18;
      const kiri = { alignment: { vertical: 'middle', horizontal: 'left', indent: 1, shrinkToFit: true } }, o = byId.get(b.karyawan_id);
      isi(ws, `A${no}`, i + 1); isi(ws, `B${no}`, b.nama, kiri); isi(ws, `C${no}`, b.jabatan, kiri); isi(ws, `D${no}`, status === 'TETAP' ? 'Tetap' : 'Kontrak');
      semua.forEach((k, x) => isi(ws, `${kolom(5 + x)}${no}`, b[k.kunci] || 0, { numFmt: ANGKA, fill: x < PENERIMAAN.length ? W.penerimaan : W.pengeluaran }));
      isi(ws, `${T(0)}${no}`, rumus(`SUM(E${no}:${kolom(akhirTerima)}${no})`, b.terima), { numFmt: ANGKA }); isi(ws, `${T(1)}${no}`, rumus(`SUM(${kolom(akhirTerima + 1)}${no}:${kolom(akhirPotong)}${no})`, b.potong), { numFmt: ANGKA });
      isi(ws, `${T(2)}${no}`, rumus(`${T(0)}${no}-${T(1)}${no}`, b.bersih), { numFmt: ANGKA, ...tebal });
      isi(ws, `${T(3)}${no}`, (o ? ketKerja(o, tgl) : []).join(', ') || undefined, { alignment: { ...TENGAH, shrinkToFit: true } });
      no += 1;
    });
    const akhir = no - 1;
    jumlahBaris.push(no);
    barisJumlah(`JUMLAH ${teks}`, (k) => `SUM(${k}${awal}:${k}${akhir})`, bagian, W.kepala);
  }
  if (jumlahBaris.length) barisJumlah('TOTAL', (k) => jumlahBaris.map((x) => `${k}${x}`).join('+'), baris, W.kuning);
  else { gabung(ws, `A${no}`, `${T(3)}${no}`, 'Belum ada gaji yang bisa dihitung', {}); no += 1; }
  if (!terkunci) no = catat(ws, no + 1, kolom(16), ['BELUM FINAL: gaji bulan ini belum dikunci', ...peringatan.map((p) => p.teks)]);
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 3, showGridLines: false }];
  ws.pageSetup.printArea = `A1:${T(3)}${no}`;
}

// data: hasil muatLaporan (payroll.js). judul: 'DESEMBER 2026'
export function buatLaporan(ExcelJS, { data, bulan, judul }) {
  const buku = new ExcelJS.Workbook(), tgl = daftarTanggal(bulan), { absen, gaji, lembur, cuti, insentif } = data;
  const orang = absen.orang.filter((o) => !o.keluar && (o.punyaGaji || !o.tanpaMesin)).sort(urutLaporan);
  const { hari, baris } = hitungBulan(absen, bulan, orang);
  const nama = new Map(absen.orang.map((o) => [o.id, o])), lemburOrang = {}, kelompokLembur = new Map(), sampaiBulan = Number(bulan.slice(5));
  for (const l of lembur) {
    (lemburOrang[l.karyawan_id] ??= new Set()).add(l.tanggal);
    if (!kelompokLembur.has(l.karyawan_id)) kelompokLembur.set(l.karyawan_id, []);
    kelompokLembur.get(l.karyawan_id).push(l);
  }
  const sisa = Object.fromEntries(cuti.map((c) => [c.id, c.jatah - c.dipakai_lain - c.perBulan.slice(0, sampaiBulan).reduce((t, x) => t + x, 0)]));
  const ket = (o, n) => {
    const bebas = SESI.filter(({ kunci }) => n[kunci] && !o.aturan[kunci]?.potongan).map(({ kunci }) => kunci.toUpperCase());
    const jual = insentif.perKaryawan[o.id], target = kelompokJabatan(o.jabatan) === 'CS' && jual?.bagian === 'CS' && (jual.bonus > 0 ? 'TARGET' : 'TIDAK TARGET');
    return [target, absen.dasar[o.id]?.keterangan, ...ketKerja(o, tgl), o.tanpaMesin && 'TANPA MESIN ABSEN', bebas.length && `TELAT ${bebas.join(' & ')} TIDAK DIPOTONG`].filter(Boolean).join(', ') || undefined;
  };
  // Marketing punya hitungan sendiri, jadi tidak dicampur dengan rekap utama. Koordinatornya ikut rekap utama seperti di Excel dealer.
  const marketing = ({ o }) => /^MARKETING/.test((o.jabatan || '').toUpperCase());
  const umum = { tutup: absen.tutup, judul, tgl, hari, lemburOrang, sisa, ket }, hitungPeriksa = (b) => b.reduce((t, x) => t + x.kode.filter((h) => h.periksa).length, 0);
  const utama = baris.filter((b) => !marketing(b)), mkt = baris.filter(marketing);
  sheetAbsen(buku, { ...umum, nama: 'Rekap Absen', warna: 'FFFF0000', baris: utama, periksa: hitungPeriksa(utama) });
  if (mkt.length) sheetAbsen(buku, { ...umum, nama: 'Absen Marketing', warna: 'FF00B0F0', baris: mkt, periksa: hitungPeriksa(mkt) });
  sheetLembur(buku, { judul, tgl, kelompok: [...kelompokLembur].map(([id, daftar]) => ({ nama: nama.get(id)?.nama || '-', jabatan: nama.get(id)?.jabatan, daftar })).sort(urutLaporan) });
  sheetCuti(buku, { judul, cuti: [...cuti].filter((c) => c.punyaGaji || !c.tanpaMesin).sort(urutLaporan), sampaiBulan });
  sheetGaji(buku, { judul, baris: gaji.baris, orang: absen.orang, tgl, peringatan: gaji.peringatan, terkunci: Boolean(gaji.kunci) });
  buku.calcProperties.fullCalcOnLoad = true;
  return buku;
}
