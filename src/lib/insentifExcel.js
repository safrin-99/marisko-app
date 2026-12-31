// Ekspor Insentif Penjualan ke Excel dengan model tabel milik dealer: STAF, ALL MARKETING, POS BUOL, POS LAKEA, dan
// DASBORD GAJI KARYAWAN. Tanpa Supabase dan tanpa React, supaya bisa diuji (insentifExcel.test.js).
// SAKTI: Nilai, Jumlah, TOTAL, gaji %, dan dasbor ditulis sebagai rumus hidup beserta hasilnya. Jumlah baris mengikuti
// data, jadi marketing baru langsung ikut tanpa menambah tabel. Tarif cukup diubah di satu tempat: sheet HARGA.
import { bonusTingkat } from './insentif.js';

const INDUK = 'BASTK INDUK', BUOL = 'BASTK POS BUOL', LAKEA = 'BASTK POS LAKEA';
const HARGA = 'HARGA', DASBOR = 'DASBORD GAJI KARYAWAN';
const URUT_BAGIAN = ['CS', 'STAF', 'MARKETING', ''];
const rapi = (x) => String(x ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
const jumlahkan = (daftar, kunci) => daftar.reduce((t, x) => t + x[kunci], 0);

// Sebutan di bawah nama, seperti di Excel dealer
function sebutan(bagian, jabatan) {
  if (bagian === 'CS') return 'SALES';
  if (bagian === 'MARKETING') return 'MARKETING';
  if (bagian !== 'STAF') return 'BELUM DIATUR';
  return /KEPALA CABANG/i.test(jabatan) ? 'KACAB' : /PDI/i.test(jabatan) ? 'PDI' : 'ADMIN';
}

// Yang tampil walau belum menjual: punya target (sama dengan Laporan Penjualan) atau terhubung ke Data Karyawan
export const salesTanpaJual = ({ orang, sales, keluar = new Set() }) => {
  const ada = new Set(orang.flatMap((o) => o.nama)), id = new Set(orang.map((o) => o.karyawan_id).filter(Boolean));
  return sales.filter((s) => s.bagian !== 'KANTOR' && !keluar.has(s.karyawan_id) && (s.target > 0 || s.karyawan_id) && !ada.has(s.nama) && !id.has(s.karyawan_id));
};

// insentif: hasil muatInsentif; lokasiLain: { nama: kategori } untuk yang belum menjual bulan ini
export function susunRekap({ insentif, karyawan, lokasiLain = {} }) {
  const jabatan = new Map(karyawan.map((k) => [k.id, k.jabatan])), atur = new Map(insentif.sales.map((s) => [s.nama, s]));
  const unitLokasi = {};
  for (const r of insentif.baris) { const u = (unitLokasi[rapi(r.nama_sales)] ??= {}); u[r.kategori] = (u[r.kategori] || 0) + (r.unit ?? 1); }
  // Yang menjual di dua lokasi masuk ke lokasi dengan unit terbanyak, supaya namanya tidak muncul dua kali
  const lokasi = (nama) => {
    const u = {};
    for (const n of nama) for (const [k, x] of Object.entries(unitLokasi[n] || {})) u[k] = (u[k] || 0) + x;
    return Object.entries(u).sort((a, z) => z[1] - a[1])[0]?.[0] || nama.map((n) => lokasiLain[n]).find(Boolean) || INDUK;
  };
  const kosong = salesTanpaJual(insentif).map((s) => ({ nama: [s.nama], bagian: s.bagian, masa_kerja: s.masa_kerja || '', karyawan_id: s.karyawan_id, unit: 0, rincian: [], perUnit: 0, bonus: 0, total: 0, kurang: [] }));
  const orang = [...insentif.orang, ...kosong].map((o) => ({ ...o, tampil: o.nama.join(', '), lokasi: lokasi(o.nama), sebutan: sebutan(o.bagian, jabatan.get(o.karyawan_id)), target: atur.get(o.nama[0])?.target || 0 }))
    .sort((a, z) => URUT_BAGIAN.indexOf(a.bagian) - URUT_BAGIAN.indexOf(z.bagian) || z.unit - a.unit || a.tampil.localeCompare(z.tampil));
  const kantor = (lokasiKantor) => insentif.kantor.filter((k) => (k.kategori || INDUK) === lokasiKantor);
  const staf = (o) => ['CS', 'STAF'].includes(o.bagian);
  return {
    sheet: [
      { nama: 'STAF', judul: 'REKAP PENJUALAN SALES', warna: 'FFFF0000', kantor: kantor(INDUK), orang: orang.filter((o) => o.lokasi === INDUK && staf(o)) },
      { nama: 'ALL MARKETING', judul: 'REKAP PENJUALAN MARKETING', warna: 'FF92D050', orang: orang.filter((o) => o.lokasi === INDUK && !staf(o)) },
      { nama: 'POS BUOL', judul: 'REKAP PENJUALAN POS BUOL', warna: 'FF00B0F0', kantor: kantor(BUOL), orang: orang.filter((o) => o.lokasi === BUOL) },
      { nama: 'POS LAKEA', judul: 'REKAP PENJUALAN POS LAKEA', warna: 'FFFFC000', kantor: kantor(LAKEA), orang: orang.filter((o) => o.lokasi === LAKEA) },
    ],
    kelompok: [
      { jabatan: 'COUNTER SALES', bonus: 'CAPAI TARGET', orang: orang.filter((o) => o.bagian === 'CS') },
      { jabatan: 'KACAB, ADMIN & PDI MAN', bonus: 'GAJI %', orang: orang.filter((o) => o.bagian === 'STAF') },
      { jabatan: 'MARKETING', bonus: 'GAJI %', orang: orang.filter((o) => !staf(o)) },
    ].filter((k) => k.orang.length),
    unitKantor: insentif.unitKantor, tanpaNama: insentif.tanpaNama,
    catatan: orang.flatMap((o) => o.kurang.map((k) => `${o.tampil}: ${k}`)),
  };
}

// Tinggi satu halaman Legal pada skala 78% dan tinggi baris judulnya, dalam poin
const HALAMAN = 1130, KEPALA = 93;
const RP = '_-"Rp"* #,##0_-;-"Rp"* #,##0_-;_-"Rp"* "-"_-;_-@_-';
export const GARIS = { style: 'thin', color: { argb: 'FF000000' } };
const KOTAK = { left: GARIS, right: GARIS, top: GARIS, bottom: GARIS };
const SAMPING = { left: GARIS, right: GARIS };
export const isiWarna = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const GELAP = isiWarna('FF222B35'), KUNING = isiWarna('FFFFFF00'), ABU = isiWarna('FFF2F2F2');
export const TENGAH = { horizontal: 'center', vertical: 'middle' };
export const huruf = (lain) => ({ name: 'Arial', size: 12, ...lain });
export const rumus = (formula, result) => ({ formula, result });

export function isi(ws, alamat, value, gaya = {}) {
  const sel = ws.getCell(alamat);
  if (value !== undefined) sel.value = value;
  Object.assign(sel, { font: huruf(), alignment: TENGAH, border: KOTAK, ...gaya });
}
const barisGaya = (ws, no, kolom, gaya) => { for (const k of kolom) isi(ws, `${k}${no}`, undefined, gaya); };
const judulTabel = (ws, no, judul) => {
  ws.getRow(no).height = 39;
  judul.forEach((t, i) => isi(ws, `${'ABCDEFGH'[i]}${no}`, t || undefined, { font: huruf({ bold: true, color: { argb: 'FFFFFFFF' } }), fill: GELAP, alignment: { ...TENGAH, wrapText: true } }));
};
const lembar = (buku, nama, warna, lebar) => {
  const ws = buku.addWorksheet(nama, { properties: { tabColor: { argb: warna } }, pageSetup: { paperSize: 5, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  lebar.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  return ws;
};
const kepala = (ws, akhir, judul, periode) => [judul, periode].forEach((t, i) => {
  ws.mergeCells(`A${i + 1}:${akhir}${i + 1}`); ws.getRow(i + 1).height = 27;
  isi(ws, `A${i + 1}`, t, { font: huruf({ size: 18, bold: true }), border: {} });
});

// Sheet HARGA: tarif per unit dan tabel gaji %. Mengembalikan alamat tiap tabel untuk dipakai rumus.
function sheetHarga(ws, tarif, aturan) {
  const tabel = (kiri, kanan, mulai, judul, kepalaKolom, baris) => {
    ws.mergeCells(`${kiri}${mulai}:${kanan}${mulai}`);
    isi(ws, `${kiri}${mulai}`, judul, { font: huruf({ bold: true, color: { argb: 'FFFF0000' } }), border: {}, alignment: { ...TENGAH, wrapText: true } });
    [kiri, kanan].forEach((k, i) => isi(ws, `${k}${mulai + 1}`, kepalaKolom[i], { font: huruf({ bold: true }), fill: KUNING }));
    baris.forEach(([a, b], i) => { const no = mulai + 2 + i; isi(ws, `${kiri}${no}`, a, { alignment: { horizontal: typeof a === 'number' ? 'center' : 'left', vertical: 'middle' } }); isi(ws, `${kanan}${no}`, b ?? 'belum diisi', { numFmt: RP }); });
    return { alamat: `${HARGA}!$${kiri}$${mulai + 2}:$${kanan}$${mulai + 1 + Math.max(baris.length, 1)}`, lanjut: mulai + Math.max(baris.length, 1) + 3 };
  };
  ws.getRow(1).height = 34;
  const motor = (kolom) => tarif.map((t) => [rapi(t.jenis_motor), t[kolom]]);
  const naik = (k) => [...(aturan[k] || [])].sort((a, z) => a[0] - z[0]);
  const cs = tabel('A', 'B', 1, 'HARGA UNTUK CS', ['TYPE UNIT', 'HARGA'], motor('tarif_cs'));
  const marketing = tabel('D', 'E', 1, 'HARGA UNTUK MARKETING', ['TYPE UNIT', 'HARGA'], motor('tarif_marketing'));
  const bonusCs = tabel('G', 'H', 1, 'BONUS TARGET CS', ['UNIT', 'BONUS'], naik('CS'));
  const lama = tabel('G', 'H', bonusCs.lanjut, 'GAJI % 3 BULAN KE ATAS', ['UNIT', 'GAJI %'], naik('LAMA'));
  const baru = tabel('G', 'H', lama.lanjut, 'GAJI % MASA KONTRAK', ['UNIT', 'GAJI %'], naik('BARU'));
  ws.views = [{ state: 'frozen', ySplit: 2, showGridLines: false }];
  return { tarif_cs: cs.alamat, tarif_marketing: marketing.alamat, CS: bonusCs.alamat, LAMA: lama.alamat, BARU: baru.alamat };
}

// Satu sheet rekap. letak: orang -> alamat baris Jumlah-nya, untuk dibaca dasbor.
function sheetRekap(ws, { nama, judul, orang, kantor = [] }, periode, alamat, letak) {
  kepala(ws, 'G', judul, periode);
  judulTabel(ws, 3, ['NO', 'MARKETING', 'UNIT YANG TERJUAL', '', 'JUMLAH UNIT', 'NILAI', 'KET']);
  ws.mergeCells('C3:D3');
  let no = 4;
  const jumlah = [];
  // Nama yang tidak muat di sisa halaman pindah utuh ke halaman berikutnya; baris TOTAL ikut nama terakhir
  let terpakai = KEPALA;
  orang.forEach((o, i) => {
    const tinggi = (Math.max(o.rincian.length, 2) + 1) * 20 + 25;
    if (terpakai > KEPALA && terpakai + tinggi + (i === orang.length - 1 ? 50 : 0) > HALAMAN) { ws.getRow(no - 1).addPageBreak(); terpakai = KEPALA; }
    terpakai += tinggi;
    const awal = no, akhir = no + Math.max(o.rincian.length, 2), barisJumlah = akhir + 1;
    for (; no <= akhir; no += 1) {
      const m = o.rincian[no - awal];
      ws.getRow(no).height = 20;
      barisGaya(ws, no, 'ABEFG', { border: SAMPING });
      isi(ws, `C${no}`, '-', { border: { left: GARIS } });
      isi(ws, `D${no}`, m && (m.motor || 'JENIS MOTOR KOSONG'), { border: { right: GARIS }, alignment: { vertical: 'middle', shrinkToFit: true } });
      if (!m) continue;
      ws.getCell(`E${no}`).value = m.unit;
      ws.getCell(`F${no}`).value = m.kolom ? rumus(`IFERROR(VLOOKUP(D${no},${alamat[m.kolom]},2,FALSE)*E${no},0)`, m.jumlah) : 0;
      ws.getCell(`F${no}`).numFmt = RP;
    }
    ws.getCell(`A${awal}`).value = i + 1;
    isi(ws, `B${awal}`, o.tampil, { font: huruf({ bold: true }), fill: KUNING, border: SAMPING, alignment: { ...TENGAH, shrinkToFit: true } });
    ws.getCell(`B${awal + 1}`).value = `(${o.sebutan})`;
    isi(ws, `G${awal}`, rumus(`SUM(F${awal}:F${akhir})`, o.perUnit), { border: SAMPING, numFmt: RP });
    ws.getRow(no).height = 25;
    barisGaya(ws, no, 'ABCDEFG', { font: huruf({ bold: true }), fill: ABU });
    ws.mergeCells(`A${no}:D${no}`);
    ws.getCell(`A${no}`).value = 'Jumlah';
    ws.getCell(`E${no}`).value = rumus(`SUM(E${awal}:E${akhir})`, o.unit);
    ws.getCell(`F${no}`).value = rumus(`SUM(F${awal}:F${akhir})`, o.perUnit);
    ws.getCell(`F${no}`).numFmt = RP;
    letak.set(o, (kolom) => `'${nama}'!${kolom}${barisJumlah}`);
    jumlah.push(no); no += 1;
  });
  ws.getRow(no).height = 25;
  barisGaya(ws, no, 'ABCDEFG', { font: huruf({ bold: true }), fill: KUNING });
  ws.mergeCells(`A${no}:D${no}`);
  ws.getCell(`A${no}`).value = 'TOTAL';
  // Ditambah satu per satu, bukan SUM(...) berisi daftar, karena SUM dibatasi 255 isian
  const tambah = (k) => jumlah.map((n) => `${k}${n}`).join('+');
  ws.getCell(`E${no}`).value = jumlah.length ? rumus(tambah('E'), jumlahkan(orang, 'unit')) : 0;
  ws.getCell(`F${no}`).value = jumlah.length ? rumus(tambah('F'), jumlahkan(orang, 'perUnit')) : 0;
  ws.getCell(`F${no}`).numFmt = RP;
  // Penjualan kantor ditulis setelah TOTAL: unitnya ikut total penjualan, nilainya tidak ikut insentif
  if (kantor.length) {
    const tinggi = (Math.max(kantor.length, 2) + 1) * 20 + 50;
    if (orang.length && terpakai + 25 + tinggi > HALAMAN) ws.getRow(no).addPageBreak();
    const total = no, awal = no + 1, akhir = awal + Math.max(kantor.length, 2), unit = jumlahkan(kantor, 'unit');
    for (no = awal; no <= akhir; no += 1) {
      const m = kantor[no - awal];
      ws.getRow(no).height = 20;
      barisGaya(ws, no, 'ABEFG', { border: SAMPING });
      isi(ws, `C${no}`, '-', { border: { left: GARIS } });
      isi(ws, `D${no}`, m && (m.motor || 'JENIS MOTOR KOSONG'), { border: { right: GARIS }, alignment: { vertical: 'middle', shrinkToFit: true } });
      if (m) { ws.getCell(`E${no}`).value = m.unit; ws.getCell(`F${no}`).value = '-'; }
    }
    isi(ws, `B${awal}`, 'KANTOR', { font: huruf({ bold: true, color: { argb: 'FFFF0000' } }), fill: KUNING, border: SAMPING });
    ws.getCell(`G${awal}`).value = 'TANPA INSENTIF';
    const penutup = (teks, rumusUnit, hasil, fill) => {
      ws.getRow(no).height = 25;
      barisGaya(ws, no, 'ABCDEFG', { font: huruf({ bold: true }), fill });
      ws.mergeCells(`A${no}:D${no}`);
      ws.getCell(`A${no}`).value = teks; ws.getCell(`E${no}`).value = rumus(rumusUnit, hasil); ws.getCell(`F${no}`).value = '-';
    };
    penutup('Jumlah', `SUM(E${awal}:E${akhir})`, unit, ABU);
    no += 1;
    penutup('TOTAL UNIT TERMASUK KANTOR', `E${total}+E${no - 1}`, jumlahkan(orang, 'unit') + unit, KUNING);
  }
  ws.views = [{ state: 'frozen', ySplit: 3, showGridLines: false }];
  // Pemisah halaman diabaikan Excel bila memakai "muat satu halaman", jadi lebarnya diatur lewat skala
  Object.assign(ws.pageSetup, { fitToPage: false, scale: 78 });
  ws.pageSetup.printArea = `A1:G${no}`;
  ws.pageSetup.printTitlesRow = '1:3';
}

function sheetDasbor(ws, rekap, periode, alamat, aturan, letak) {
  kepala(ws, 'H', 'DATA GAJI INSENTIF & PERSEN CV. MARISKO PERKASA', periode);
  let no = 4;
  const ringkas = [];
  for (const { jabatan, bonus, orang } of rekap.kelompok) {
    judulTabel(ws, no, ['NO', 'JABATAN', 'NAMA', 'JUMLAH UNIT', 'INSENTIF PER UNIT', bonus, `INSENTIF (+) ${bonus}`, 'KETERANGAN']);
    const awal = no + 1;
    orang.forEach((o, i) => {
      no += 1;
      ws.getRow(no).height = 23;
      barisGaya(ws, no, 'ABCDEFGH', {});
      const tingkat = o.bagian === 'CS' ? 'CS' : o.masa_kerja, adaTingkat = aturan[tingkat]?.length > 0;
      const nilai = {
        A: i + 1, C: o.tampil, D: rumus(letak.get(o)('E'), o.unit), E: rumus(letak.get(o)('F'), o.perUnit),
        F: adaTingkat ? rumus(`IFERROR(VLOOKUP(D${no},${alamat[tingkat]},2,TRUE),0)`, bonusTingkat(aturan[tingkat], o.unit)) : 0,
        G: rumus(`E${no}+F${no}`, o.total),
        H: o.target > 0 ? rumus(`IF(D${no}>=${o.target},"TARGET","TIDAK TARGET")`, o.unit >= o.target ? 'TARGET' : 'TIDAK TARGET') : '-',
      };
      for (const [k, v] of Object.entries(nilai)) ws.getCell(`${k}${no}`).value = v;
      for (const k of 'EFG') ws.getCell(`${k}${no}`).numFmt = RP;
      ws.getCell(`C${no}`).alignment = { horizontal: 'left', indent: 1, vertical: 'middle' };
      ws.getCell(`H${no}`).font = huruf({ bold: true });
    });
    ws.mergeCells(`B${awal}:B${no}`);
    isi(ws, `B${awal}`, jabatan, { font: huruf({ bold: true, size: orang.length < 8 ? 10 : 12 }), alignment: { ...TENGAH, wrapText: true, ...(orang.length >= 5 && { textRotation: 90 }) } });
    ws.addConditionalFormatting({ ref: `H${awal}:H${no}`, rules: [
      { type: 'expression', priority: 1, formulae: [`H${awal}="TARGET"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFC6EFCE' } }, font: { color: { argb: 'FF006100' } } } },
      { type: 'expression', priority: 2, formulae: [`H${awal}="TIDAK TARGET"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFC7CE' } }, font: { color: { argb: 'FF9C0006' } } } },
    ] });
    const akhir = no;
    no += 1;
    ws.getRow(no).height = 25;
    barisGaya(ws, no, 'ABCDEFGH', { font: huruf({ bold: true }), fill: KUNING });
    ws.mergeCells(`A${no}:C${no}`);
    ws.getCell(`A${no}`).value = 'TOTAL';
    [['D', 'unit'], ['E', 'perUnit'], ['F', 'bonus'], ['G', 'total']].forEach(([k, kunci]) => { ws.getCell(`${k}${no}`).value = rumus(`SUM(${k}${awal}:${k}${akhir})`, jumlahkan(orang, kunci)); if (k !== 'D') ws.getCell(`${k}${no}`).numFmt = RP; });
    ringkas.push([jabatan, rumus(`D${no}`, jumlahkan(orang, 'unit')), rumus(`G${no}`, jumlahkan(orang, 'total'))]);
    no += 2;
  }

  if (rekap.unitKantor) ringkas.push(['KANTOR (TANPA INSENTIF)', rekap.unitKantor, 0]);
  if (rekap.tanpaNama) ringkas.push(['TANPA NAMA SALES', rekap.tanpaNama, 0]);
  const barisRingkas = (a, d, e, gaya) => {
    ws.getRow(no).height = 23;
    barisGaya(ws, no, 'ABCDE', gaya); ws.mergeCells(`A${no}:C${no}`);
    ws.getCell(`A${no}`).value = a; ws.getCell(`D${no}`).value = d; ws.getCell(`E${no}`).value = e; ws.getCell(`E${no}`).numFmt = RP;
    no += 1;
  };
  barisRingkas('RINGKASAN', 'UNIT', 'INSENTIF', { font: huruf({ bold: true, color: { argb: 'FFFFFFFF' } }), fill: GELAP });
  const awal = no;
  for (const r of ringkas) barisRingkas(...r, {});
  const hasil = (k) => ringkas.reduce((t, r) => t + (r[k].result ?? r[k]), 0);
  barisRingkas('TOTAL SEMUA', rumus(`SUM(D${awal}:D${no - 1})`, hasil(1)), rumus(`SUM(E${awal}:E${no - 1})`, hasil(2)), { font: huruf({ bold: true }), fill: KUNING });

  if (rekap.catatan.length) {
    no += 1;
    for (const teks of ['PERLU DILENGKAPI', ...rekap.catatan]) {
      ws.mergeCells(`A${no}:H${no}`);
      isi(ws, `A${no}`, teks, { font: huruf({ size: 11, bold: teks === 'PERLU DILENGKAPI', color: { argb: 'FFC00000' } }), border: {}, alignment: { vertical: 'middle' } });
      no += 1;
    }
  }
  ws.views = [{ state: 'frozen', ySplit: 2, showGridLines: false }];
  ws.pageSetup.printArea = `A1:H${no - 1}`;
  ws.pageSetup.fitToHeight = 1;
}

// ExcelJS dikirim dari luar karena pustakanya besar dan baru diunduh saat tombol ekspor ditekan
export function buatBuku(ExcelJS, { rekap, tarif, aturan, periode }) {
  const buku = new ExcelJS.Workbook(), letak = new Map();
  const lembarRekap = rekap.sheet.map((s) => lembar(buku, s.nama, s.warna, [6, 21, 2, 40, 13, 22, 22]));
  const dasbor = lembar(buku, DASBOR, 'FFFFFF00', [6, 14, 20, 12, 21, 21, 23, 20]);
  const alamat = sheetHarga(lembar(buku, HARGA, 'FF7F7F7F', [40, 17, 3, 40, 17, 3, 14, 19]), tarif, aturan);
  rekap.sheet.forEach((s, i) => sheetRekap(lembarRekap[i], s, periode, alamat, letak));
  sheetDasbor(dasbor, rekap, periode, alamat, aturan, letak);
  // Excel menghitung ulang semua rumus saat file dibuka
  buku.calcProperties.fullCalcOnLoad = true;
  return buku;
}

// awal: tanggal pertama, atau '31 Desember 2026' bila penjualannya dimulai dari bulan sebelumnya (setelah tutup buku)
export const teksPeriode = (labelBulan, hari, awal = '1') => `PER TANGGAL ${awal.toUpperCase()} - ${hari} ${labelBulan.toUpperCase()}`;
