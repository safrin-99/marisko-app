// Ekspor menu Marketing dengan model Excel "ABSEN MARKETING" dealer: Rekap Absen, Canvasing, Rekapan Point My Hero,
// Jadwal Canvasing, dan JADWAL STEY FIF. Tanpa Supabase dan tanpa React, supaya bisa diuji (marketingExcel.test.js).
// SAKTI: Jumlah, potongan, reward, dan total ditulis sebagai rumus hidup beserta hasilnya, nominalnya dari marketing_aturan.
import { daftarTanggal } from './absensi.js';
import { TENGAH, isiWarna, rumus } from './insentifExcel.js';
import { ANGKA, JUDUL, WARNA_KODE, bingkai, catat, gabung, huruf, isi, kolom, lembar } from './laporanExcel.js';
import { TANPA_CANVASING, labelHasil } from './marketing.js';

const W = Object.fromEntries(Object.entries({ kuning: 'FFFFFF00', abu: 'FFBFBFBF', hadir: 'FFDAEEF3', krem: 'FFFFFFCC', kulit: 'FFFDE9D9', oranye: 'FFFFC000', merah: 'FFFF0000', biruMuda: 'FFCCECFF', lime: 'FFCCFF66', hijau: 'FF99FF33', hijauTua: 'FF92D050', capai: 'FF33CC66', gagal: 'FFFFC7CE', tunda: 'FFFFEB9C', toska: 'FF00FFFF', ungu: 'FFE4DFEC', hitam: 'FF000000', putih: 'FFFFFFFF', poinJudul: 'FF1F78C8', poinKepala: 'FFE26B0A', langit: 'FF66CCFF' }).map(([k, v]) => [k, isiWarna(v)]));
const MERAH = { color: { argb: 'FFFF0000' } }, PUTIH = { color: { argb: 'FFFFFFFF' } };
const WARNA_CANVASING = { C: 'FFFFFFFF', CX: 'FFFFC000', X: 'FFFF0000', T: 'FFCCC0DA', P: 'FF92D050', PX: 'FF00B050' };
const HARI = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', "JUM'AT", 'SABTU'];
const hariTanggal = (t) => `${HARI[new Date(`${t}T00:00:00Z`).getUTCDay()]}, ${t.split('-').reverse().join('/')}`;
const rp = (n) => n.toLocaleString('id-ID');
const catatanKode = (ws, no, daftar, akhir) => [['* NOTE :'], ...daftar].forEach(([k, arti], i) => gabung(ws, `A${no + i}`, `${akhir}${no + i}`, arti ? `${k} = ${arti}` : k, { border: {}, fill: W.hitam, font: huruf(PUTIH), alignment: { vertical: 'middle', horizontal: 'left', indent: 1 } }));

function sheetAbsen(buku, { judul, orang, tgl, hari, aturan, periksa }) {
  const n = tgl.length, H = 4, K = (i) => kolom(H + n + i), akhirTgl = kolom(H + n - 1);
  const { ws } = lembar(buku, 'Rekap Absen', 'FF00B0F0', [5, 16, 8, ...Array(n).fill(4.6), 10, 9, 11, 15, 15, 14, 14, 14, 14, 13, 13, 17], { baku: 2 });
  ws.getRow(1).height = 22; ws.getRow(2).height = 98;
  gabung(ws, 'A1', 'A2', 'No.', JUDUL); gabung(ws, 'B1', 'C2', 'Nama', JUDUL);
  gabung(ws, 'D1', `${akhirTgl}1`, judul, { font: huruf({ bold: true }) });
  tgl.forEach((t, i) => isi(ws, `${kolom(H + i)}2`, i + 1, { fill: hari[t].libur ? W.abu : W.kuning }));
  gabung(ws, `${K(0)}1`, `${K(4)}1`, 'AKUMULASI', { fill: W.kulit, font: huruf({ bold: true }) }); gabung(ws, `${K(5)}1`, `${K(11)}1`, 'JUMLAH', { font: huruf({ bold: true }) });
  [['TOTAL LAMBAT', W.oranye], ['ALPA', W.merah, PUTIH], ['3x ALPA = SP 1, dst.', W.biruMuda], [`Jumlah Jualan (>=${aturan.minimal_unit} & tanpa lambat/alpa dapat Reward Kehadiran)`, W.kulit], ['KET.', W.kulit], ['REWARD KEHADIRAN', W.lime], ['Gapok %', W.hijau], ['Insentif Jualan', W.hijau], ['Uang Tambahan Canvasing Pengganti', W.lime], ['Potongan Canvasing', undefined, MERAH], ['Potongan Terlambat', undefined, MERAH], ['TOTAL DITERIMA', W.toska, { bold: true }]]
    .forEach(([t, fill, f], i) => isi(ws, `${K(i)}2`, t, { ...JUDUL, ...(fill && { fill }), font: huruf(f) }));
  let no = 3;
  orang.forEach((b, urut) => {
    const a = no, z = no + 1, sesi = ['pagi', 'sore'], c = (i) => `${K(i)}${a}`, daerah = `D${a}:${akhirTgl}${z}`, baris = (i) => `D${a + i}:${akhirTgl}${a + i}`;
    const status = b.reward.status, warna = status === 'CAPAI' ? W.capai : status === 'BELUM PASTI' ? W.tunda : undefined;
    gabung(ws, `A${a}`, `A${z}`, urut + 1, {}); gabung(ws, `B${a}`, `B${z}`, b.panggil, { ...JUDUL, font: huruf({ bold: true }), ...(warna && { fill: warna }) });
    sesi.forEach((s, i) => {
      ws.getRow(a + i).height = 17; isi(ws, `C${a + i}`, i ? 'Sore' : 'Pagi');
      b.kode.slice(0, n).forEach((h, x) => {
        const teks = h.penuh ? (i ? '' : h.pagi) : h[s], kode = h.penuh ? h.pagi : teks;
        isi(ws, `${kolom(H + x)}${a + i}`, h.libur || h.belumMasuk ? undefined : teks || undefined, { fill: h.libur || h.belumMasuk ? W.abu : WARNA_KODE[kode] ? isiWarna(WARNA_KODE[kode]) : W.hadir, ...(teks === '?' && { font: huruf({ bold: true, ...MERAH }) }) });
      });
    });
    const bagian = (i, nilai, gaya) => gabung(ws, c(i), `${K(i)}${z}`, nilai, gaya), uang = (fill, f) => ({ numFmt: ANGKA, ...(fill && { fill }), font: huruf(f) });
    const tarif = (s) => b.o.aturan[s]?.potongan || 0;
    bagian(0, rumus(`COUNTIF(${daerah},"L")`, b.telat), { fill: W.krem });
    bagian(1, rumus(`COUNTIF(${daerah},"A")+COUNTIF(${daerah},"AS")`, b.alpa), { fill: W.gagal });
    bagian(2, rumus(`IF(${c(1)}>=3,"SP "&MIN(3,INT(${c(1)}/3)),"-")`, b.sp || '-'), { fill: W.biruMuda });
    bagian(3, b.unit, { fill: W.kulit });
    bagian(4, rumus(`IF(OR(${c(0)}>0,${c(1)}>0,${c(3)}<${aturan.minimal_unit}),"TIDAK CAPAI",IF(COUNTIF(${daerah},"~?")>0,"BELUM PASTI","CAPAI"))`, status), { ...JUDUL, fill: warna || W.gagal, font: huruf({ bold: true }) });
    bagian(5, rumus(`IF(${c(4)}="CAPAI",${aturan.reward},0)`, b.reward.nilai), uang(W.lime));
    bagian(6, b.gajiPersen, uang(W.hijau)); bagian(7, b.insentifUnit, uang(W.hijau));
    bagian(8, rumus(`Canvasing!${b.letak.tambah}`, b.kanvas.tambah), uang(W.lime));
    bagian(9, rumus(`Canvasing!${b.letak.potong}`, b.kanvas.potong), uang(undefined, MERAH));
    bagian(10, rumus(`COUNTIF(${baris(0)},"L")*${tarif('pagi')}+COUNTIF(${baris(1)},"L")*${tarif('sore')}`, b.n.potTelat), uang(undefined, MERAH));
    bagian(11, rumus(`${c(5)}+${c(6)}+${c(7)}+${c(8)}-${c(9)}-${c(10)}`, b.total), uang(W.toska, { bold: true, ...(b.total < 0 && MERAH) }));
    bingkai(ws, a, z, 1, H + n + 11); no = z + 1;
  });
  const jumlah = [null, null, null, (b) => b.unit, null, (b) => b.reward.nilai, (b) => b.gajiPersen, (b) => b.insentifUnit, (b) => b.kanvas.tambah, (b) => b.kanvas.potong, (b) => b.n.potTelat, (b) => b.total];
  ws.getRow(no).height = 24;
  gabung(ws, `A${no}`, `${K(2)}${no}`, 'TOTAL', { fill: W.kuning, font: huruf({ bold: true }) });
  jumlah.forEach((ambil, i) => { if (i > 2) isi(ws, `${K(i)}${no}`, ambil && orang.length ? rumus(`SUM(${K(i)}3:${K(i)}${no - 1})`, orang.reduce((t, b) => t + ambil(b), 0)) : undefined, { fill: W.kuning, numFmt: ANGKA, font: huruf({ bold: true }) }); });
  bingkai(ws, no, no, 1, H + n + 11); no += 2;
  if (periksa) no = catat(ws, no, akhirTgl, ['BELUM FINAL', `${periksa} absen bertanda ? belum diputuskan. Reward yang BELUM PASTI belum dihitung.`]) + 1;
  catatanKode(ws, no, [['L', 'Lambat / Pulang Cepat'], ['A', 'Alpa'], ['S', 'Sakit'], ['I', 'Izin'], ['C', 'Cuti'], ['PD', 'Perjalanan Dinas']], 'D');
  ws.views = [{ state: 'frozen', xSplit: 3, ySplit: 2, showGridLines: false }];
  ws.pageSetup.printArea = `A1:${K(11)}${no + 6}`;
}

function sheetCanvasing(buku, { judul, orang, tglKanvas, tgl, hari, aturan }) {
  const n = tglKanvas.length, H = 3, K = (i) => kolom(H + n + i), akhirTgl = kolom(H + n - 1);
  const { ws } = lembar(buku, 'Canvasing', 'FF92D050', [5, 16, ...Array(n).fill(4.8), 13, 13, 14, 14, 14, 14, 13, 13, 13, 30], { baku: 2 });
  ws.getRow(1).height = 22; ws.getRow(2).height = 88;
  gabung(ws, 'A1', 'A2', 'No.', JUDUL); gabung(ws, 'B1', 'B2', 'Nama', JUDUL); gabung(ws, 'C1', `${akhirTgl}1`, judul, { font: huruf({ bold: true }) });
  const libur = (t) => hari[t]?.libur, bulanIni = new Set(tgl);
  tglKanvas.forEach((t, i) => isi(ws, `${kolom(H + i)}2`, bulanIni.has(t) ? Number(t.slice(8)) : `${t.slice(8)}/${t.slice(5, 7)}`, { ...JUDUL, fill: libur(t) ? W.abu : W.kuning }));
  gabung(ws, `${K(0)}1`, `${K(3)}1`, 'JUMLAH', { fill: W.oranye, font: huruf({ bold: true }) }); gabung(ws, `${K(4)}1`, `${K(4)}2`, 'Uang Tambahan Canvasing Pengganti', { ...JUDUL, fill: W.ungu });
  gabung(ws, `${K(5)}1`, `${K(8)}1`, 'POTONGAN (Rp.)', { fill: W.oranye, font: huruf({ bold: true }) }); gabung(ws, `${K(9)}1`, `${K(9)}2`, 'KET.', JUDUL);
  [[0, `Tdk dapat KTP Deal saat Canvasing (Pot. ${rp(aturan.pot_tanpa_ktp)})`, W.kulit, MERAH], [1, `TIDAK IKUT Canvasing (Pot. ${rp(aturan.pot_tidak_ikut)})`, W.merah, PUTIH], [2, `Canvasing PENGGANTI dapat KTP Deal (Tmbh ${rp(aturan.tambah_pengganti)})`, W.lime], [3, `Canvasing PENGGANTI tdk dapat KTP (Tmbh ${rp(aturan.tambah_pengganti)}, Pot. ${rp(aturan.pot_tanpa_ktp)})`, W.hijauTua], [5, 'Potongan Canvasing PENGGANTI tdk dapat KTP', W.kulit, MERAH], [6, 'Potongan tdk ikut Canvasing', W.kulit, MERAH], [7, 'Potongan tdk dapat KTP Deal', W.kulit, MERAH], [8, 'Total Potongan Canvasing', W.toska, { bold: true }]]
    .forEach(([i, t, fill, f]) => isi(ws, `${K(i)}2`, t, { ...JUDUL, fill, font: huruf(f) }));
  let no = 3;
  orang.forEach((b, urut) => {
    const k = b.kanvas, daerah = `C${no}:${akhirTgl}${no}`, c = (i) => `${K(i)}${no}`;
    ws.getRow(no).height = 21; isi(ws, `A${no}`, urut + 1); isi(ws, `B${no}`, b.panggil, { font: huruf({ bold: true }) });
    tglKanvas.forEach((t, i) => { const kode = k.hari[t]; isi(ws, `${kolom(H + i)}${no}`, kode ? kode.join('/') : libur(t) ? undefined : '.', { fill: kode ? isiWarna(WARNA_CANVASING[kode.at(-1)]) : libur(t) ? W.abu : W.hadir, ...(kode && { font: huruf({ bold: true, ...(kode.at(-1) === 'X' && PUTIH) }) }) }); });
    // Dua kode sehari ditulis "CX/P": dihitung dari hasil aplikasi, bukan COUNTIF
    const ganda = Object.values(k.hari).some((x) => x.length > 1), hitung = (kode) => (ganda ? k[kode] : rumus(`COUNTIF(${daerah},"${kode}")`, k[kode]));
    [['CX', W.kulit], ['X', W.gagal], ['P', W.lime], ['PX', W.hijauTua]].forEach(([kode, fill], i) => isi(ws, c(i), hitung(kode), { fill }));
    isi(ws, c(4), rumus(`(${c(2)}+${c(3)})*${aturan.tambah_pengganti}`, k.tambah), { fill: W.ungu, numFmt: ANGKA });
    [[5, 3, aturan.pot_tanpa_ktp, k.potPengganti], [6, 1, aturan.pot_tidak_ikut, k.potTidakIkut], [7, 0, aturan.pot_tanpa_ktp, k.potTanpaKtp]].forEach(([i, dari, tarif, hasil]) => isi(ws, c(i), rumus(`${c(dari)}*${tarif}`, hasil), { fill: W.kulit, numFmt: ANGKA, font: huruf(MERAH) }));
    isi(ws, c(8), rumus(`SUM(${c(5)}:${c(7)})`, k.potong), { fill: W.toska, numFmt: ANGKA, font: huruf({ bold: true, ...MERAH }) });
    isi(ws, c(9), k.ket.join('; ') || undefined, { alignment: { ...TENGAH, shrinkToFit: true } });
    bingkai(ws, no, no, 1, H + n + 9); no += 1;
  });
  ws.getRow(no).height = 24;
  gabung(ws, `A${no}`, `${akhirTgl}${no}`, 'TOTAL', { fill: W.kuning, font: huruf({ bold: true }) });
  ['CX', 'X', 'P', 'PX', 'tambah', 'potPengganti', 'potTidakIkut', 'potTanpaKtp', 'potong'].forEach((kunci, i) => isi(ws, `${K(i)}${no}`, orang.length ? rumus(`SUM(${K(i)}3:${K(i)}${no - 1})`, orang.reduce((t, b) => t + b.kanvas[kunci], 0)) : 0, { fill: W.kuning, numFmt: ANGKA, font: huruf({ bold: true }) }));
  isi(ws, `${K(9)}${no}`, undefined, { fill: W.kuning }); bingkai(ws, no, no, 1, H + n + 9); no += 2;
  catatanKode(ws, no, [['C', 'Canv. Dapat KTP'], ['CX', 'Ikut Canv. Tapi tdk dapat KTP'], ['X', 'Tdk ikut Canv.'], ['P', 'Pengganti dapat KTP'], ['PX', 'Pengganti tdk dapat KTP'], ['T', 'Tugas lain, tidak dipotong']], 'I');
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 2, showGridLines: false }];
  ws.pageSetup.printArea = `A1:${K(9)}${no + 6}`;
}

const A = (lain) => ({ name: 'Arial', size: 14, ...lain });
function sheetPoin(buku, { namaBulan, poin, aturan }) {
  const { ws } = lembar(buku, 'Rekapan Point My Hero', 'FF1F78C8', [8, 48, 18, 24], { baku: 3, potret: true });
  gabung(ws, 'A1', 'D2', `REKAPAN PENCAPAIAN POINT MY HERO BULAN ${namaBulan}`, { fill: W.poinJudul, font: A({ size: 18, bold: true, ...PUTIH }), alignment: { ...TENGAH, wrapText: true } });
  ws.getRow(1).height = 36; ws.getRow(2).height = 36; ws.getRow(3).height = 28;
  ['NO', 'NAMA', 'POINT', 'KET'].forEach((t, i) => isi(ws, `${'ABCD'[i]}3`, t, { fill: W.poinKepala, font: A({ bold: true, italic: true, ...PUTIH }) }));
  poin.forEach((p, i) => {
    const no = i + 4, capai = p.poin >= aturan.minimal_poin, gaya = { font: A(), fill: capai ? W.kuning : W.putih };
    ws.getRow(no).height = 32;
    isi(ws, `A${no}`, i + 1, gaya); isi(ws, `B${no}`, p.nama, gaya); isi(ws, `C${no}`, p.poin, { ...gaya, numFmt: '#,##0' }); isi(ws, `D${no}`, rumus(`IF(C${no}>=${aturan.minimal_poin},"CAPAI","BELUM CAPAI")`, capai ? 'CAPAI' : 'BELUM CAPAI'), gaya);
  });
  if (!poin.length) gabung(ws, 'A4', 'D4', 'Belum ada poin bulan ini', { font: A() });
  bingkai(ws, 1, Math.max(poin.length + 3, 4), 1, 4);
  ws.views = [{ state: 'frozen', ySplit: 3, showGridLines: false }]; ws.pageSetup.printArea = `A1:D${Math.max(poin.length + 3, 4)}`;
}

// Kotak jadwal berjajar: per baris `jajar` kotak, tiap kotak dua kolom (nama dan keterangan)
function sheetJadwal(buku, { nama, warna, judul, jadwal, jajar, lebar, minimal, tampilNama, ket }) {
  const { ws, tinggiHalaman } = lembar(buku, nama, warna, Array(jajar).fill(lebar).flat(), { baku: 2 }), akhir = kolom(jajar * 2);
  gabung(ws, 'A1', `${akhir}2`, judul, { fill: W.kuning, font: A({ size: 26, bold: true }), alignment: { ...TENGAH, wrapText: true } });
  ws.getRow(1).height = 34; ws.getRow(2).height = 34;
  let no = 3, terpakai = 68;
  for (let i = 0; i < jadwal.length; i += jajar) {
    const deret = jadwal.slice(i, i + jajar), isiBaris = Math.max(minimal, ...deret.map((j) => j.peserta.length)), tinggi = 28 + 24 + isiBaris * 24 + 14;
    if (terpakai + tinggi > tinggiHalaman) { ws.getRow(no - 1).addPageBreak(); terpakai = 68; }
    terpakai += tinggi;
    ws.getRow(no).height = 28; ws.getRow(no + 1).height = 24;
    for (let x = 0; x < isiBaris; x += 1) ws.getRow(no + 2 + x).height = 24;
    deret.forEach((j, k) => {
      const a = kolom(k * 2 + 1), b = kolom(k * 2 + 2);
      gabung(ws, `${a}${no}`, `${b}${no}`, j.tempat, { fill: W.langit, font: A({ bold: true, italic: true }), alignment: { ...TENGAH, shrinkToFit: true } });
      gabung(ws, `${a}${no + 1}`, `${b}${no + 1}`, hariTanggal(j.tanggal), { font: A({ size: 13, bold: true }) });
      for (let x = 0; x < isiBaris; x += 1) {
        const p = j.peserta[x];
        isi(ws, `${a}${no + 2 + x}`, p ? tampilNama(p) : undefined, { font: A({ size: 13 }), alignment: { ...TENGAH, shrinkToFit: true } });
        isi(ws, `${b}${no + 2 + x}`, p ? ket(p) || undefined : undefined, { font: A({ size: 12 }), alignment: { ...TENGAH, shrinkToFit: true } });
      }
      bingkai(ws, no, no + 1 + isiBaris, k * 2 + 1, k * 2 + 2);
    });
    no += 2 + isiBaris; ws.getRow(no).height = 14; no += 1;
  }
  if (!jadwal.length) { gabung(ws, 'A3', `${akhir}3`, 'Belum ada jadwal bulan ini', { font: A() }); no = 5; }
  ws.views = [{ state: 'frozen', ySplit: 2, showGridLines: false }]; ws.pageSetup.printArea = `A1:${akhir}${no - 2}`;
}

// data: hasil muatMarketing (payroll.js); judul: 'DESEMBER 2026'
export function buatMarketing(ExcelJS, { data, bulan, judul }) {
  const buku = new ExcelJS.Workbook(), { aturan, hari, periode, panggilan } = data;
  const semuaTgl = daftarTanggal(bulan), tgl = semuaTgl.filter((t) => t <= periode.tutup);
  const orangKe = new Map(data.karyawan.map((k) => [k.id, k])), namaPanggil = (id) => panggilan[id] || (orangKe.get(id)?.nama || '-').split(' ')[0];
  // Canvasing setelah tutup buku bulan lalu punya kolom sendiri di depan
  const susulan = [...new Set(data.jadwal.filter((j) => j.jenis === 'CANVASING' && j.tanggal < semuaTgl[0]).map((j) => j.tanggal))].sort(), tglKanvas = [...susulan, ...tgl], n = tglKanvas.length;
  const urut = [...data.baris].sort((a, b) => namaPanggil(a.o.id).localeCompare(namaPanggil(b.o.id)));
  // Bukan jabatan MARKETING tetapi ikut canvasing (mis. koordinator): tetap tercatat di lembar Canvasing
  const lain = Object.keys(data.kanvas).filter((id) => !urut.some((b) => b.o.id === id)).map((id) => ({ o: { id }, panggil: namaPanggil(id), kanvas: data.kanvas[id] }));
  const orang = urut.map((b, i) => ({ ...b, kanvas: b.kanvas || TANPA_CANVASING, panggil: namaPanggil(b.o.id), letak: { tambah: `${kolom(3 + n + 4)}${i + 3}`, potong: `${kolom(3 + n + 8)}${i + 3}` } }));
  const tampilNama = (p) => [p.karyawan_id ? namaPanggil(p.karyawan_id) : p.nama_lain, p.pengganti_id && namaPanggil(p.pengganti_id)].filter(Boolean).join(' / ');
  const pilih = (jenis) => data.jadwal.filter((j) => j.jenis === jenis);
  sheetAbsen(buku, { judul, orang, tgl, hari, aturan, periksa: orang.reduce((t, b) => t + b.n.periksa, 0) });
  sheetCanvasing(buku, { judul, orang: [...orang, ...lain], tglKanvas, tgl, hari, aturan });
  const namaBulan = judul.replace(/ (\d{4})$/, ' TAHUN $1');
  sheetPoin(buku, { namaBulan, aturan, poin: Object.entries(data.poin).map(([id, poin]) => ({ nama: orangKe.get(id)?.nama || '-', poin })).sort((a, b) => b.poin - a.poin || a.nama.localeCompare(b.nama)) });
  sheetJadwal(buku, { nama: 'Jadwal Canvasing', warna: 'FFFFFF00', judul: `JADWAL CANVASING PASAR BULAN ${namaBulan}`, jadwal: pilih('CANVASING'), jajar: 3, lebar: [24, 32], minimal: 3, tampilNama, ket: (p) => labelHasil(p).toUpperCase() });
  sheetJadwal(buku, { nama: 'JADWAL STEY FIF', warna: 'FF66CCFF', judul: `JADWAL STEY KANTOR FIF BULAN ${namaBulan}`, jadwal: pilih('STAY'), jajar: 4, lebar: [22, 20], minimal: 2, tampilNama, ket: (p) => p.keterangan.toUpperCase() });
  buku.calcProperties.fullCalcOnLoad = true;
  return buku;
}
