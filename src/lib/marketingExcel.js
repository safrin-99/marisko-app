// Ekspor menu Marketing: RINGKASAN (angka utama, grafik, dan poin penting) lalu rinciannya: Rekap Absen, Canvasing, Rekapan
// Point My Hero, Jadwal Canvasing, dan JADWAL STEY FIF. Tanpa Supabase dan tanpa React, supaya bisa diuji (marketingExcel.test.js).
// SAKTI: Jumlah, potongan, reward, dan total ditulis sebagai rumus hidup beserta hasilnya, nominalnya dari marketing_aturan.
// Warna RINGKASAN mengikuti lembar DASHBOARD di Excel Data Penjualan milik dealer, supaya kedua laporan terlihat satu keluarga.
import { daftarTanggal } from './absensi.js';
import { sisipGrafik } from './grafikExcel.js';
import { TENGAH, isiWarna, rumus } from './insentifExcel.js';
import { kolom, lembar } from './laporanExcel.js';
import { TANPA_CANVASING, labelHasil } from './marketing.js';

const W = Object.fromEntries(Object.entries({
  gelap: 'FF0B1426', panel: 'FF111C33', batang: 'FF1B2A47', putih: 'FFFFFFFF', kepala: 'FF1B2A47', sub: 'FFE8EEF7', selang: 'FFF7F9FC', libur: 'FFE3E8EF',
  hijau: 'FFDCFCE7', merah: 'FFFEE2E2', kuning: 'FFFEF3C7', biru: 'FFDBEAFE', ungu: 'FFEDE9FE',
}).map(([k, v]) => [k, isiWarna(v)]));
const T = { terang: 'FFF1F5F9', redup: 'FF8EA0BC', lembut: 'FFCBD5E1', teks: 'FF1E293B', abu: 'FF64748B', pudar: 'FFB6C2D2', hijau: 'FF166534', merah: 'FFB91C1C', kuning: 'FF92400E', biru: 'FF1D4ED8', ungu: 'FF5B21B6' };
const NEON = { biru: 'FF3B82F6', hijau: 'FF22C55E', merah: 'FFEF4444', ungu: 'FFA855F7', toska: 'FF22D3EE', kuning: 'FFFACC15' };
const garis = (argb = 'FFD5DCE8', style = 'thin') => ({ style, color: { argb } });
const kotak = (argb) => { const g = garis(argb); return { top: g, bottom: g, left: g, right: g }; };
const huruf = (lain = {}) => ({ name: 'Aptos', size: 10, color: { argb: T.teks }, ...lain });
const cat = (argb, lain) => huruf({ color: { argb }, ...lain });
const KIRI = { horizontal: 'left', vertical: 'middle', indent: 1 };
const ANGKA = '#,##0;-#,##0;"-"', RUPIAH = '"Rp "#,##0;[Red]-"Rp "#,##0;"-"';

const isi = (ws, alamat, nilai, gaya = {}) => { const s = ws.getCell(alamat); if (nilai !== undefined) s.value = nilai; Object.assign(s, { font: huruf(), alignment: TENGAH, border: kotak(), ...gaya }); };
const gabung = (ws, dari, sampai, nilai, gaya) => { if (dari !== sampai) ws.mergeCells(`${dari}:${sampai}`); isi(ws, dari, nilai, gaya); };
const KEPALA = { fill: W.kepala, font: cat(T.terang, { bold: true }), alignment: { ...TENGAH, wrapText: true }, border: kotak('FF31456B') };
const SUB = { fill: W.sub, font: huruf({ bold: true, size: 9 }), alignment: { ...TENGAH, wrapText: true } };
const JUMLAH = { fill: W.kepala, font: cat(T.terang, { bold: true, size: 11 }), border: kotak('FF31456B') };

// Warna kode absen dan canvasing: lembut supaya yang perlu diperhatikan (alpa, tidak ikut, belum diputuskan) menonjol
const KODE = {
  L: ['FFFDE68A', T.kuning], A: ['FFEF4444', 'FFFFFFFF'], AS: ['FFEF4444', 'FFFFFFFF'], S: ['FFBBF7D0', T.hijau], I: ['FFBFDBFE', T.biru], IS: ['FFBFDBFE', T.biru], C: ['FFFBCFE8', 'FF9D174D'], CM: ['FFFBCFE8', 'FF9D174D'], CML: ['FFFBCFE8', 'FF9D174D'],
  IJK: ['FFDDD6FE', T.ungu], PD: ['FFDDD6FE', T.ungu], ID: ['FFDDD6FE', T.ungu], LMB: ['FFA5F3FC', 'FF155E75'], '?': ['FFFACC15', T.merah],
};
const KODE_KANVAS = { C: ['FF22C55E', 'FFFFFFFF'], CX: ['FFFDE68A', T.kuning], X: ['FFEF4444', 'FFFFFFFF'], T: ['FFDDD6FE', T.ungu], P: ['FFBBF7D0', T.hijau], PX: ['FFFED7AA', 'FF9A3412'] };
const STATUS = { CAPAI: [W.hijau, T.hijau], 'BELUM PASTI': [W.kuning, T.kuning], 'TIDAK CAPAI': [W.merah, T.merah] };
const chip = ([warna, teks] = ['FFFFFFFF', T.teks]) => ({ fill: isiWarna(warna), font: cat(teks, { bold: true }) });

const HARI = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', "JUM'AT", 'SABTU'];
const hariTanggal = (t) => `${HARI[new Date(`${t}T00:00:00Z`).getUTCDay()]}, ${t.split('-').reverse().join('/')}`;
const rp = (n) => `Rp${n.toLocaleString('id-ID')}`;
const sebutNama = (d, maks = 4) => (d.length > maks ? `${d.slice(0, maks).join(', ')}, dan ${d.length - maks} lainnya` : d.length > 1 ? `${d.slice(0, -1).join(', ')} dan ${d.at(-1)}` : d[0] || '');

// Kalimat terpenting bulan ini, dari yang paling butuh tindakan. jenis menentukan warnanya: baik | awas | buruk | info
export function poinPenting({ orang, aturan, poin, jadwal }) {
  const p = [], tambah = (jenis, teks) => p.push({ jenis, teks }), dapat = orang.filter((b) => b.reward.status === 'CAPAI'), tahan = orang.filter((b) => b.reward.status === 'BELUM PASTI');
  if (!orang.length) return p;
  tambah(dapat.length ? 'baik' : 'buruk', dapat.length ? `${dapat.length} dari ${orang.length} orang mendapat reward kehadiran, jumlahnya ${rp(dapat.reduce((t, b) => t + b.reward.nilai, 0))}: ${sebutNama(dapat.map((b) => b.panggil), 6)}.` : `Belum ada yang mendapat reward kehadiran dari ${orang.length} orang.`);
  const periksa = orang.reduce((t, b) => t + b.n.periksa, 0);
  if (periksa) tambah('awas', `${periksa} absen belum diputuskan${tahan.length ? ` dan menahan reward ${sebutNama(tahan.map((b) => b.panggil))}` : ''}.`);
  const nyaris = orang.filter((b) => b.reward.status === 'TIDAK CAPAI' && b.unit >= aturan.minimal_unit && !b.alpa && b.telat <= 2);
  if (nyaris.length) tambah('awas', `Nyaris dapat reward: ${sebutNama(nyaris.map((b) => `${b.panggil} (telat ${b.telat} kali)`))}. Jualannya sudah cukup.`);
  const juara = orang.reduce((a, b) => (b.unit > a.unit ? b : a)), unit = orang.reduce((t, b) => t + b.unit, 0);
  if (juara.unit) tambah('baik', `${juara.panggil} menjual paling banyak, ${juara.unit} unit atau ${Math.round((juara.unit / unit) * 100)}% dari ${unit} unit seluruh Marketing.`);
  const kurang = orang.filter((b) => b.unit < aturan.minimal_unit);
  if (kurang.length) tambah('buruk', `${kurang.length} orang belum mencapai ${aturan.minimal_unit} unit: ${sebutNama(kurang.map((b) => `${b.panggil} (${b.unit})`), 5)}.`);
  const peserta = jadwal.filter((j) => j.jenis === 'CANVASING').flatMap((j) => j.peserta.map((x) => ({ j, kode: x.hasil === 'X' && x.pengganti_hasil ? x.pengganti_hasil : x.hasil }))), turun = peserta.filter((x) => ['C', 'CX', 'P', 'PX'].includes(x.kode)), ktp = turun.filter((x) => x.kode === 'C' || x.kode === 'P');
  if (turun.length) tambah(ktp.length / turun.length >= 0.5 ? 'baik' : 'buruk', `Dari ${turun.length} kali turun canvasing, ${ktp.length ? `${ktp.length} yang dapat KTP (${Math.round((ktp.length / turun.length) * 100)}%)` : 'belum ada yang dapat KTP'}.`);
  const tempat = tempatCanvasing(jadwal).filter((t) => t.turun && !t.ktp).sort((a, b) => b.kunjungan - a.kunjungan)[0];
  if (tempat?.kunjungan > 1) tambah('awas', `${tempat.nama} sudah ${tempat.kunjungan} kali didatangi tanpa hasil KTP.`);
  const telat = orang.reduce((a, b) => (b.telat > a.telat ? b : a));
  if (telat.telat > 2) tambah('buruk', `${telat.panggil} paling sering telat, ${telat.telat} kali, dengan potongan ${rp(telat.n.potTelat)}.`);
  const sp = orang.filter((b) => b.sp);
  if (sp.length) tambah('buruk', `Alpa sudah mencapai surat peringatan: ${sebutNama(sp.map((b) => `${b.panggil} (${b.sp})`))}.`);
  const nilai = Object.values(poin), capai = nilai.filter((n) => n >= aturan.minimal_poin).length;
  if (nilai.length) tambah('info', `${capai} dari ${nilai.length} orang mencapai ${aturan.minimal_poin.toLocaleString('id-ID')} poin My Hero.`);
  return p;
}

// Hasil per tempat canvasing. Pengganti dihitung sebagai yang turun; tugas lain dan yang tidak ikut tidak dihitung
export function tempatCanvasing(jadwal) {
  const m = new Map();
  for (const j of jadwal) if (j.jenis === 'CANVASING') {
    const nama = j.tempat.trim().toUpperCase(), t = m.get(nama) || { nama, kunjungan: 0, turun: 0, ktp: 0 };
    t.kunjungan += 1;
    for (const p of j.peserta) for (const k of [p.hasil, p.pengganti_hasil]) { if (['C', 'CX', 'P', 'PX'].includes(k)) t.turun += 1; if (k === 'C' || k === 'P') t.ktp += 1; }
    m.set(nama, t);
  }
  return [...m.values()].sort((a, b) => b.ktp - a.ktp || b.turun - a.turun || a.nama.localeCompare(b.nama));
}

const SATU_LEBAR = { fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
// Judul, kalimat ringkas, lalu jarak; tabel mulai baris 4
const AWAL = 4;
function kop(ws, akhir, judul, teks) {
  const polos = { fill: W.gelap, border: {} };
  gabung(ws, 'A1', `${akhir}1`, judul, { ...polos, font: cat(T.terang, { size: 18, bold: true }), alignment: KIRI });
  gabung(ws, 'A2', `${akhir}2`, teks, { ...polos, font: cat(T.redup, { size: 11 }), alignment: KIRI });
  ws.getRow(1).height = 34; ws.getRow(2).height = 22; ws.getRow(3).height = 8;
}
function keterangan(ws, no, daftar, warna, akhir) {
  gabung(ws, `A${no}`, `${akhir}${no}`, 'Arti kode', { ...SUB, alignment: KIRI });
  daftar.forEach(([k, arti], i) => { isi(ws, `A${no + 1 + i}`, k, chip(warna[k])); gabung(ws, `B${no + 1 + i}`, `${akhir}${no + 1 + i}`, arti, { alignment: KIRI }); });
  return no + daftar.length;
}

function sheetAbsen(buku, { namaBulan, orang, tgl, hari, aturan, periksa, tutup }) {
  const n = tgl.length, H = 4, K = (i) => kolom(H + n + i), akhirTgl = kolom(H + n - 1), J = AWAL, mulai = AWAL + 2;
  const { ws } = lembar(buku, 'Rekap Absen', NEON.biru, [6, 16, 7, ...Array(n).fill(4.4), 9, 8, 10, 10, 15, 14, 13, 13, 14, 14, 14, 17], { baku: AWAL + 1 });
  const dapat = orang.filter((b) => b.reward.status === 'CAPAI');
  kop(ws, K(11), `Rekap Absen Marketing ${namaBulan}`, `${orang.length} orang, dihitung sampai ${tutup}. ${dapat.length} mendapat reward kehadiran${periksa ? `. Belum final: ${periksa} absen bertanda ? belum diputuskan` : ''}.`);
  ws.getRow(J).height = 22; ws.getRow(J + 1).height = 66;
  gabung(ws, `A${J}`, `A${J + 1}`, 'No.', KEPALA); gabung(ws, `B${J}`, `C${J + 1}`, 'Nama', KEPALA); gabung(ws, `D${J}`, `${akhirTgl}${J}`, 'Tanggal', KEPALA);
  tgl.forEach((t, i) => isi(ws, `${kolom(H + i)}${J + 1}`, i + 1, { ...SUB, ...(hari[t].libur && { fill: W.libur, font: cat(T.abu, { size: 9 }) }) }));
  gabung(ws, `${K(0)}${J}`, `${K(4)}${J}`, 'Kehadiran dan jualan', KEPALA); gabung(ws, `${K(5)}${J}`, `${K(11)}${J}`, 'Yang diterima dan dipotong', KEPALA);
  ['Telat / pulang cepat', 'Alpa', 'Surat peringatan', 'Unit terjual', `Reward (min. ${aturan.minimal_unit} unit, tanpa telat dan alpa)`, 'Reward kehadiran', 'Gaji %', 'Insentif jualan', 'Uang canvasing pengganti', 'Potongan canvasing', 'Potongan telat', 'Total diterima'].forEach((t, i) => isi(ws, `${K(i)}${J + 1}`, t, SUB));
  let no = mulai;
  orang.forEach((b, urut) => {
    const a = no, z = no + 1, sesi = ['pagi', 'sore'], c = (i) => `${K(i)}${a}`, daerah = `D${a}:${akhirTgl}${z}`, baris = (i) => `D${a + i}:${akhirTgl}${a + i}`, status = b.reward.status, latar = urut % 2 ? W.selang : W.putih;
    gabung(ws, `A${a}`, `A${z}`, urut + 1, { fill: latar, font: cat(T.abu) }); gabung(ws, `B${a}`, `B${z}`, b.panggil, { fill: latar, font: huruf({ bold: true, size: 11 }), alignment: KIRI });
    sesi.forEach((s, i) => {
      ws.getRow(a + i).height = 17; isi(ws, `C${a + i}`, i ? 'Sore' : 'Pagi', { fill: latar, font: cat(T.abu, { size: 9 }) });
      b.kode.slice(0, n).forEach((h, x) => {
        const kosong = h.libur || h.belumMasuk, teks = kosong ? undefined : (h.penuh ? (i ? '' : h.pagi) : h[s]) || undefined, kode = h.penuh ? h.pagi : teks;
        isi(ws, `${kolom(H + x)}${a + i}`, teks, kosong ? { fill: W.libur } : KODE[kode] ? chip(KODE[kode]) : { fill: latar, font: cat(T.pudar) });
      });
    });
    const bagian = (i, nilai, gaya = {}) => gabung(ws, c(i), `${K(i)}${z}`, nilai, { fill: latar, ...gaya }), uang = (warna, f) => ({ numFmt: ANGKA, font: cat(warna, f) }), tarif = (s) => b.o.aturan[s]?.potongan || 0;
    bagian(0, rumus(`COUNTIF(${daerah},"L")`, b.telat), { font: cat(b.telat ? T.kuning : T.abu, { bold: b.telat > 0 }) });
    bagian(1, rumus(`COUNTIF(${daerah},"A")+COUNTIF(${daerah},"AS")`, b.alpa), { font: cat(b.alpa ? T.merah : T.abu, { bold: b.alpa > 0 }) });
    bagian(2, rumus(`IF(${c(1)}>=3,"SP "&MIN(3,INT(${c(1)}/3)),"-")`, b.sp || '-'), { font: cat(b.sp ? T.merah : T.abu, { bold: Boolean(b.sp) }) });
    bagian(3, b.unit, { font: cat(b.unit < aturan.minimal_unit ? T.merah : T.teks, { bold: true, size: 11 }) });
    bagian(4, rumus(`IF(OR(${c(0)}>0,${c(1)}>0,${c(3)}<${aturan.minimal_unit}),"TIDAK CAPAI",IF(COUNTIF(${daerah},"~?")>0,"BELUM PASTI","CAPAI"))`, status), { fill: STATUS[status][0], font: cat(STATUS[status][1], { bold: true, size: 9 }) });
    bagian(5, rumus(`IF(${c(4)}="CAPAI",${aturan.reward},0)`, b.reward.nilai), uang(T.hijau)); bagian(6, b.gajiPersen, uang(T.hijau)); bagian(7, b.insentifUnit, uang(T.hijau));
    bagian(8, rumus(`Canvasing!${b.letak.tambah}`, b.kanvas.tambah), uang(T.hijau)); bagian(9, rumus(`Canvasing!${b.letak.potong}`, b.kanvas.potong), uang(T.merah));
    bagian(10, rumus(`COUNTIF(${baris(0)},"L")*${tarif('pagi')}+COUNTIF(${baris(1)},"L")*${tarif('sore')}`, b.n.potTelat), uang(T.merah));
    bagian(11, rumus(`${c(5)}+${c(6)}+${c(7)}+${c(8)}-${c(9)}-${c(10)}`, b.total), { numFmt: RUPIAH, fill: W.sub, font: huruf({ bold: true, size: 11 }) });
    no = z + 1;
  });
  const jumlah = [(b) => b.telat, (b) => b.alpa, null, (b) => b.unit, null, (b) => b.reward.nilai, (b) => b.gajiPersen, (b) => b.insentifUnit, (b) => b.kanvas.tambah, (b) => b.kanvas.potong, (b) => b.n.potTelat, (b) => b.total];
  ws.getRow(no).height = 26; gabung(ws, `A${no}`, `${akhirTgl}${no}`, 'Jumlah', { ...JUMLAH, alignment: KIRI });
  jumlah.forEach((ambil, i) => isi(ws, `${K(i)}${no}`, ambil && orang.length ? rumus(`SUM(${K(i)}${mulai}:${K(i)}${no - 1})`, orang.reduce((t, b) => t + ambil(b), 0)) : undefined, { ...JUMLAH, numFmt: i === 11 ? '"Rp "#,##0;-"Rp "#,##0;"-"' : ANGKA }));
  const akhir = keterangan(ws, no + 2, [['L', 'Telat atau pulang cepat'], ['A', 'Alpa'], ['S', 'Sakit'], ['I', 'Izin'], ['C', 'Cuti'], ['PD', 'Perjalanan dinas'], ['?', 'Belum diputuskan']], KODE, 'M');
  ws.views = [{ state: 'frozen', xSplit: 3, ySplit: AWAL + 1, showGridLines: false, zoomScale: 90 }]; ws.pageSetup.printArea = `A1:${K(11)}${akhir}`; Object.assign(ws.pageSetup, SATU_LEBAR);
  return { sel: (i, urut) => `'Rekap Absen'!${K(i)}${mulai + urut * 2}`, total: (i) => `'Rekap Absen'!${K(i)}${no}` };
}

function sheetCanvasing(buku, { namaBulan, orang, tglKanvas, tgl, hari, aturan }) {
  const n = tglKanvas.length, H = 3, K = (i) => kolom(H + n + i), akhirTgl = kolom(H + n - 1), J = AWAL, mulai = AWAL + 2;
  const { ws } = lembar(buku, 'Canvasing', NEON.hijau, [6, 16, ...Array(n).fill(4.8), 11, 11, 11, 11, 14, 14, 14, 14, 14, 34], { baku: AWAL + 1 });
  const jml = (k) => orang.reduce((t, b) => t + b.kanvas[k], 0);
  kop(ws, K(9), `Canvasing ${namaBulan}`, `Potongan ${rp(jml('potong'))}, uang pengganti ${rp(jml('tambah'))}. Peserta yang bukan karyawan hanya tercatat di lembar Jadwal Canvasing.`);
  ws.getRow(J).height = 22; ws.getRow(J + 1).height = 66;
  gabung(ws, `A${J}`, `A${J + 1}`, 'No.', KEPALA); gabung(ws, `B${J}`, `B${J + 1}`, 'Nama', KEPALA); gabung(ws, `C${J}`, `${akhirTgl}${J}`, 'Tanggal', KEPALA);
  const libur = (t) => hari[t]?.libur, bulanIni = new Set(tgl);
  tglKanvas.forEach((t, i) => isi(ws, `${kolom(H + i)}${J + 1}`, bulanIni.has(t) ? Number(t.slice(8)) : `${t.slice(8)}/${t.slice(5, 7)}`, { ...SUB, ...(libur(t) && { fill: W.libur, font: cat(T.abu, { size: 9 }) }) }));
  gabung(ws, `${K(0)}${J}`, `${K(3)}${J}`, 'Jumlah', KEPALA); gabung(ws, `${K(4)}${J}`, `${K(8)}${J}`, 'Uang (Rp)', KEPALA); gabung(ws, `${K(9)}${J}`, `${K(9)}${J + 1}`, 'Keterangan', KEPALA);
  ['Tidak dapat KTP', 'Tidak ikut', 'Pengganti, dapat KTP', 'Pengganti, tidak dapat KTP', `Uang pengganti (${rp(aturan.tambah_pengganti)})`, `Pot. pengganti tanpa KTP (${rp(aturan.pot_tanpa_ktp)})`, `Pot. tidak ikut (${rp(aturan.pot_tidak_ikut)})`, `Pot. tidak dapat KTP (${rp(aturan.pot_tanpa_ktp)})`, 'Total potongan'].forEach((t, i) => isi(ws, `${K(i)}${J + 1}`, t, SUB));
  let no = mulai;
  orang.forEach((b, urut) => {
    const k = b.kanvas, daerah = `C${no}:${akhirTgl}${no}`, c = (i) => `${K(i)}${no}`, latar = urut % 2 ? W.selang : W.putih;
    ws.getRow(no).height = Math.max(23, k.ket.length * 12 + 4); isi(ws, `A${no}`, urut + 1, { fill: latar, font: cat(T.abu) }); isi(ws, `B${no}`, b.panggil, { fill: latar, font: huruf({ bold: true, size: 11 }), alignment: KIRI });
    tglKanvas.forEach((t, i) => { const kode = k.hari[t]; isi(ws, `${kolom(H + i)}${no}`, kode ? kode.join('/') : libur(t) ? undefined : '.', kode ? { ...chip(KODE_KANVAS[kode.at(-1)]), alignment: { ...TENGAH, shrinkToFit: true } } : { fill: libur(t) ? W.libur : latar, font: cat(T.pudar) }); });
    // Dua kode sehari ditulis "CX/P": dihitung dari hasil aplikasi, bukan COUNTIF
    const ganda = Object.values(k.hari).some((x) => x.length > 1), hitung = (kode) => (ganda ? k[kode] : rumus(`COUNTIF(${daerah},"${kode}")`, k[kode]));
    ['CX', 'X', 'P', 'PX'].forEach((kode, i) => isi(ws, c(i), hitung(kode), { fill: latar, numFmt: ANGKA, font: cat(k[kode] ? [T.kuning, T.merah, T.hijau, T.kuning][i] : T.abu, { bold: k[kode] > 0 }) }));
    isi(ws, c(4), rumus(`(${c(2)}+${c(3)})*${aturan.tambah_pengganti}`, k.tambah), { fill: latar, numFmt: ANGKA, font: cat(T.hijau) });
    [[5, 3, aturan.pot_tanpa_ktp, k.potPengganti], [6, 1, aturan.pot_tidak_ikut, k.potTidakIkut], [7, 0, aturan.pot_tanpa_ktp, k.potTanpaKtp]].forEach(([i, dari, tarif, hasil]) => isi(ws, c(i), rumus(`${c(dari)}*${tarif}`, hasil), { fill: latar, numFmt: ANGKA, font: cat(T.merah) }));
    isi(ws, c(8), rumus(`SUM(${c(5)}:${c(7)})`, k.potong), { fill: W.sub, numFmt: ANGKA, font: cat(k.potong ? T.merah : T.teks, { bold: true }) });
    isi(ws, c(9), k.ket.join('\n') || undefined, { fill: latar, font: huruf({ size: 9 }), alignment: { ...KIRI, wrapText: true } });
    no += 1;
  });
  ws.getRow(no).height = 26; gabung(ws, `A${no}`, `${akhirTgl}${no}`, 'Jumlah', { ...JUMLAH, alignment: KIRI });
  ['CX', 'X', 'P', 'PX', 'tambah', 'potPengganti', 'potTidakIkut', 'potTanpaKtp', 'potong'].forEach((kunci, i) => isi(ws, `${K(i)}${no}`, orang.length ? rumus(`SUM(${K(i)}${mulai}:${K(i)}${no - 1})`, jml(kunci)) : 0, { ...JUMLAH, numFmt: ANGKA }));
  isi(ws, `${K(9)}${no}`, undefined, JUMLAH);
  const akhir = keterangan(ws, no + 2, [['C', 'Dapat KTP'], ['CX', 'Ikut, tidak dapat KTP'], ['X', 'Tidak ikut'], ['P', 'Pengganti, dapat KTP'], ['PX', 'Pengganti, tidak dapat KTP'], ['T', 'Tugas lain, tidak dipotong']], KODE_KANVAS, 'I');
  ws.views = [{ state: 'frozen', xSplit: 2, ySplit: AWAL + 1, showGridLines: false, zoomScale: 90 }]; ws.pageSetup.printArea = `A1:${K(9)}${akhir}`; Object.assign(ws.pageSetup, SATU_LEBAR);
}

function sheetPoin(buku, { namaBulan, poin, aturan }) {
  const { ws } = lembar(buku, 'Rekapan Point My Hero', NEON.ungu, [8, 40, 16, 34, 18], { baku: AWAL, potret: true }), capai = poin.filter((p) => p.poin >= aturan.minimal_poin).length, min = aturan.minimal_poin;
  kop(ws, 'E', `Point My Hero ${namaBulan}`, `${capai} dari ${poin.length} orang mencapai batas ${min.toLocaleString('id-ID')} poin.`);
  ['No.', 'Nama', 'Poin', `Menuju ${min.toLocaleString('id-ID')} poin`, 'Status'].forEach((t, i) => isi(ws, `${'ABCDE'[i]}${AWAL}`, t, KEPALA)); ws.getRow(AWAL).height = 26;
  poin.forEach((p, i) => {
    const no = AWAL + 1 + i, ok = p.poin >= min, latar = i % 2 ? W.selang : W.putih, bar = Math.round(Math.min(p.poin / min, 1) * 24);
    ws.getRow(no).height = 28;
    isi(ws, `A${no}`, i + 1, { fill: latar, font: cat(i < 3 ? 'FFB45309' : T.abu, { bold: i < 3, size: 12 }) }); isi(ws, `B${no}`, p.nama, { fill: latar, font: huruf({ bold: true, size: 11 }), alignment: KIRI }); isi(ws, `C${no}`, p.poin, { fill: latar, numFmt: '#,##0', font: huruf({ bold: true, size: 12 }) });
    isi(ws, `D${no}`, rumus(`REPT("█",ROUND(MIN(C${no}/${min},1)*24,0))`, '█'.repeat(bar)), { fill: latar, font: cat(ok ? NEON.hijau : NEON.biru, { size: 9 }), alignment: KIRI });
    isi(ws, `E${no}`, rumus(`IF(C${no}>=${min},"CAPAI","BELUM CAPAI")`, ok ? 'CAPAI' : 'BELUM CAPAI'), { fill: ok ? W.hijau : W.libur, font: cat(ok ? T.hijau : T.abu, { bold: true }) });
  });
  if (!poin.length) gabung(ws, `A${AWAL + 1}`, `E${AWAL + 1}`, 'Belum ada poin bulan ini', { font: cat(T.abu) });
  ws.views = [{ state: 'frozen', ySplit: AWAL, showGridLines: false }]; ws.pageSetup.printArea = `A1:E${AWAL + Math.max(poin.length, 1)}`;
}

// Kotak jadwal berjajar: per baris `jajar` kotak, tiap kotak dua kolom (nama dan keterangan) dengan jarak satu kolom sempit
function sheetJadwal(buku, { nama, warna, judul, teks, jadwal, jajar, lebar, minimal, tampilNama, ket, warnaKet }) {
  const { ws, tinggiHalaman } = lembar(buku, nama, warna, Array(jajar).fill([...lebar, 2]).flat().slice(0, -1), { baku: 2 }), akhir = kolom(jajar * 3 - 1), kop0 = 64;
  kop(ws, akhir, judul, teks);
  let no = AWAL, terpakai = kop0;
  for (let i = 0; i < jadwal.length; i += jajar) {
    const deret = jadwal.slice(i, i + jajar), isiBaris = Math.max(minimal, ...deret.map((j) => j.peserta.length)), tinggi = 26 + 20 + isiBaris * 22 + 12;
    if (terpakai + tinggi > tinggiHalaman) { ws.getRow(no - 1).addPageBreak(); terpakai = kop0; }
    terpakai += tinggi;
    ws.getRow(no).height = 26; ws.getRow(no + 1).height = 20;
    for (let x = 0; x < isiBaris; x += 1) ws.getRow(no + 2 + x).height = 22;
    deret.forEach((j, k) => {
      const a = kolom(k * 3 + 1), b = kolom(k * 3 + 2);
      gabung(ws, `${a}${no}`, `${b}${no}`, j.tempat, { ...KEPALA, font: cat(T.terang, { bold: true, size: 12 }), alignment: { ...KIRI, shrinkToFit: true } });
      gabung(ws, `${a}${no + 1}`, `${b}${no + 1}`, hariTanggal(j.tanggal), { ...SUB, alignment: KIRI });
      for (let x = 0; x < isiBaris; x += 1) {
        const p = j.peserta[x], teksKet = p ? ket(p) || undefined : undefined, w = p && warnaKet(p);
        isi(ws, `${a}${no + 2 + x}`, p ? tampilNama(p) : undefined, { font: huruf({ bold: true, size: 11 }), alignment: { ...KIRI, shrinkToFit: true } });
        isi(ws, `${b}${no + 2 + x}`, teksKet, { ...(w && teksKet && { fill: w[0] }), font: cat(w && teksKet ? w[1] : T.teks, { size: 10 }), alignment: { ...TENGAH, shrinkToFit: true } });
      }
    });
    no += 2 + isiBaris; ws.getRow(no).height = 12; no += 1;
  }
  if (!jadwal.length) { gabung(ws, `A${AWAL}`, `${akhir}${AWAL}`, 'Belum ada jadwal bulan ini', { font: cat(T.abu) }); no = AWAL + 2; }
  ws.views = [{ state: 'frozen', ySplit: 2, showGridLines: false }]; ws.pageSetup.printArea = `A1:${akhir}${no - 2}`;
}

const NAMA_RINGKASAN = 'RINGKASAN';
function sheetRingkasan(ws, { namaBulan, orang, aturan, poin, jadwal, target, tutup, absen }) {
  const G = garis('FF1F3354'), latar = { fill: W.gelap, border: {} };
  [2.3, ...Array(5).fill(9.6), 2.1, ...Array(5).fill(9.6), 2.1, ...Array(5).fill(9.6), 2.1, ...Array(5).fill(9.6), 2.3].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const baris = [...orang].sort((a, b) => b.unit - a.unit || a.panggil.localeCompare(b.panggil)), tabel = 60, akhir = tabel + Math.max(baris.length, 1) + 1, kaki = akhir + 2;
  for (let r = 1; r <= kaki; r += 1) { ws.getRow(r).height = { 1: 8, 2: 34, 3: 20, 4: 8, 5: 22, 6: 40, 7: 22, 8: 10, 25: 10, 41: 10, 57: 10 }[r] || ([9, 26, 42, 58].includes(r) ? 28 : 20.5); for (let k = 1; k <= 25; k += 1) Object.assign(ws.getCell(r, k), latar); }
  const tulis = (dari, sampai, nilai, gaya) => gabung(ws, dari, sampai, nilai, { fill: W.panel, border: {}, alignment: { vertical: 'middle' }, ...gaya });
  const panel = (k1, k2, b1, b2) => { for (let r = b1; r <= b2; r += 1) for (let k = k1; k <= k2; k += 1) { const s = ws.getCell(r, k); s.fill = W.panel; s.border = { ...(r === b1 && { top: G }), ...(r === b2 && { bottom: G }), ...(k === k1 && { left: G }), ...(k === k2 && { right: G }) }; } };
  const judulPanel = (k1, k2, no, judul, sub) => { tulis(`${k1}${no}`, `${k2}${no}`, judul, { font: cat(T.terang, { size: 13, bold: true }), alignment: KIRI, border: { top: G, left: G, right: G } }); tulis(`${k1}${no + 1}`, `${k2}${no + 1}`, sub, { font: cat(T.redup, { size: 9 }), alignment: KIRI, border: { left: G, right: G } }); };
  const kepalaTabel = (daftar, no) => daftar.forEach(([dari, sampai, teks, rata = 'left']) => tulis(`${dari}${no}`, `${sampai}${no}`, teks, { font: cat(T.redup, { size: 9 }), alignment: { vertical: 'middle', horizontal: rata, ...(rata === 'left' && { indent: 1 }) }, border: { bottom: G } }));
  const jumlah = (f) => orang.reduce((t, b) => t + f(b), 0), unit = jumlah((b) => b.unit), dapat = orang.filter((b) => b.reward.status === 'CAPAI').length, potong = jumlah((b) => b.kanvas.potong + b.n.potTelat), totalTarget = jumlah((b) => target[b.o.id] || 0);

  tulis('B2', 'N2', 'Ringkasan Marketing', { ...latar, font: cat(T.terang, { name: 'Aptos Display', size: 24, bold: true }) });
  tulis('B3', 'P3', `Jualan, kehadiran, canvasing, dan poin My Hero  •  ${namaBulan}`, { ...latar, font: cat(T.redup, { size: 11 }) });
  tulis('Q2', 'X2', `Dihitung sampai ${tutup}`, { ...latar, font: cat(NEON.toska, { size: 11, bold: true }), alignment: { vertical: 'middle', horizontal: 'right' } });
  tulis('Q3', 'X3', `${orang.length} orang Marketing`, { ...latar, font: cat(T.redup), alignment: { vertical: 'middle', horizontal: 'right' } });

  // Data bantu grafik, di kolom kanan seperti di DASHBOARD
  const bantu = (alamat, nilai) => { ws.getCell(alamat).value = nilai; ws.getCell(alamat).font = cat(T.abu); };
  bantu('AO1', 'DATA BANTU GRAFIK (jangan dihapus)'); [['AO10', 'Nama'], ['AP10', 'Unit terjual'], ['AQ10', 'Target'], ['AS10', 'Hasil canvasing'], ['AT10', 'Jumlah'], ['AV10', 'Tanggal'], ['AW10', 'Dapat KTP'], ['AX10', 'Tidak dapat KTP'], ['AY10', 'Tidak ikut'], ['AZ10', 'Tugas lain'], ['BA10', 'Nama'], ['BB10', 'Poin']].forEach(([a, t]) => bantu(a, t));
  baris.forEach((b, i) => { const no = 11 + i; bantu(`AO${no}`, b.panggil); bantu(`AP${no}`, rumus(absen.sel(3, orang.indexOf(b)), b.unit)); bantu(`AQ${no}`, target[b.o.id] || 0); });
  const semuaKode = jadwal.filter((j) => j.jenis === 'CANVASING').map((j) => ({ t: j.tanggal, k: j.peserta.flatMap((p) => [p.hasil, p.pengganti_hasil]).filter(Boolean) })), hitung = (d, ...kode) => d.filter((x) => kode.includes(x)).length, seluruh = semuaKode.flatMap((x) => x.k);
  const HASIL = [['Dapat KTP', NEON.hijau, ['C', 'P']], ['Tidak dapat KTP', NEON.kuning, ['CX', 'PX']], ['Tidak ikut', NEON.merah, ['X']], ['Tugas lain', NEON.ungu, ['T']]];
  HASIL.forEach(([nama, , kode], i) => { bantu(`AS${11 + i}`, nama); bantu(`AT${11 + i}`, hitung(seluruh, ...kode)); });
  const perTanggal = [...new Set(semuaKode.map((x) => x.t))].sort().map((t) => [t, semuaKode.filter((x) => x.t === t).flatMap((x) => x.k)]);
  perTanggal.forEach(([t, k], i) => { const no = 11 + i; bantu(`AV${no}`, `${Number(t.slice(8))}/${Number(t.slice(5, 7))}`); bantu(`AW${no}`, hitung(k, 'C', 'P')); bantu(`AX${no}`, hitung(k, 'CX', 'PX')); bantu(`AY${no}`, hitung(k, 'X')); bantu(`AZ${no}`, hitung(k, 'T')); });
  const sepuluh = poin.slice(0, 10); sepuluh.forEach((p, i) => { bantu(`BA${11 + i}`, p.panggil); bantu(`BB${11 + i}`, rumus(`'Rekapan Point My Hero'!C${AWAL + 1 + i}`, p.poin)); });

  // Empat angka utama
  const turun = hitung(seluruh, 'C', 'P', 'CX', 'PX'), ktp = hitung(seluruh, 'C', 'P');
  [['B', 'F', 'UNIT TERJUAL', NEON.biru, rumus(absen.total(3), unit), '#,##0', totalTarget ? `${Math.round((unit / totalTarget) * 100)}% dari target ${totalTarget} unit` : `Rata-rata ${orang.length ? (unit / orang.length).toLocaleString('id-ID', { maximumFractionDigits: 1 }) : 0} unit per orang`],
    ['H', 'L', 'DAPAT REWARD KEHADIRAN', NEON.hijau, rumus(`COUNTIF('Rekap Absen'!${absen.sel(4, 0).split('!')[1]}:${absen.sel(4, Math.max(0, orang.length - 1)).split('!')[1]},"CAPAI")`, dapat), `0" / ${orang.length}"`, `Reward ${rp(aturan.reward)} per orang`],
    ['N', 'R', 'CANVASING DAPAT KTP', NEON.toska, rumus('IFERROR(AT11/(AT11+AT12),0)', turun ? ktp / turun : 0), '0%', `${ktp} dari ${turun} kali turun`],
    ['T', 'X', 'TOTAL POTONGAN', NEON.merah, rumus(`${absen.total(9)}+${absen.total(10)}`, potong), '"Rp "#,##0', `Telat ${rp(jumlah((b) => b.n.potTelat))}, canvasing ${rp(jumlah((b) => b.kanvas.potong))}`]].forEach(([a, z, label, warna, nilai, format, sub]) => {
    tulis(`${a}5`, `${z}5`, label, { font: cat(T.redup, { size: 9, bold: true }), alignment: KIRI, border: { top: garis(warna, 'thick'), left: G, right: G } });
    tulis(`${a}6`, `${z}6`, nilai, { font: cat(warna, { size: 28, bold: true }), numFmt: format, alignment: KIRI, border: { left: G, right: G } });
    tulis(`${a}7`, `${z}7`, sub, { font: cat(T.redup, { size: 9 }), alignment: KIRI, border: { left: G, right: G, bottom: G } });
  });

  panel(2, 12, 9, 24); judulPanel('B', 'L', 9, 'Unit terjual per orang', 'Batang biru adalah jualan, garis hijau adalah target masing-masing');
  panel(14, 24, 9, 24); judulPanel('N', 'X', 9, 'Poin penting', 'Yang perlu Anda ketahui dan putuskan bulan ini');
  // Tujuh poin, masing-masing dua baris supaya kalimat panjang tetap terbaca
  poinPenting({ orang, aturan, poin: Object.fromEntries(poin.map((p) => [p.id, p.poin])), jadwal }).slice(0, 7).forEach((p, i) => {
    const a = 11 + i * 2, warna = { baik: NEON.hijau, awas: NEON.kuning, buruk: NEON.merah, info: NEON.toska }[p.jenis];
    tulis(`N${a}`, `N${a + 1}`, '●', { font: cat(warna, { size: 13 }), alignment: TENGAH, border: { left: G } }); tulis(`O${a}`, `X${a + 1}`, p.teks, { font: cat(T.lembut), alignment: { vertical: 'middle', wrapText: true }, border: { right: G } });
  });

  panel(2, 12, 26, 40); judulPanel('B', 'L', 26, 'Hasil canvasing', 'Semua peserta dan penggantinya'); kepalaTabel([['H', 'J', 'Hasil'], ['K', 'K', 'Jumlah', 'right'], ['L', 'L', '%', 'right']], 29);
  HASIL.forEach(([nama, warna, kode], i) => {
    const no = 31 + i * 2, n = hitung(seluruh, ...kode);
    tulis(`G${no}`, `G${no}`, '●', { font: cat(warna, { size: 12 }), alignment: TENGAH }); tulis(`H${no}`, `J${no}`, nama, { font: cat(T.terang) }); tulis(`K${no}`, `K${no}`, rumus(`AT${11 + i}`, n), { font: cat(T.terang, { bold: true }), alignment: { horizontal: 'right', vertical: 'middle' } });
    tulis(`L${no}`, `L${no}`, rumus(`IFERROR(AT${11 + i}/SUM($AT$11:$AT$14),0)`, seluruh.length ? n / seluruh.length : 0), { font: cat(T.lembut), numFmt: '0%', alignment: { horizontal: 'right', vertical: 'middle' }, border: { right: G } });
  });
  panel(14, 24, 26, 40); judulPanel('N', 'X', 26, 'Canvasing per tanggal', 'Jumlah orang menurut hasilnya');

  panel(2, 12, 42, 56); judulPanel('B', 'L', 42, 'Poin My Hero', `Batas capai ${aturan.minimal_poin.toLocaleString('id-ID')} poin`);
  panel(14, 24, 42, 56); judulPanel('N', 'X', 42, 'Tempat canvasing', 'Diurutkan dari yang paling banyak menghasilkan KTP'); kepalaTabel([['N', 'Q', 'Tempat'], ['R', 'R', 'Datang', 'right'], ['T', 'V', 'Dapat KTP dari yang turun'], ['W', 'X', 'KTP', 'right']], 44);
  tempatCanvasing(jadwal).slice(0, 10).forEach((t, i) => {
    const no = 45 + i, p = t.turun ? t.ktp / t.turun : 0;
    tulis(`N${no}`, `Q${no}`, t.nama, { font: cat(T.terang), alignment: { ...KIRI, shrinkToFit: true }, border: { left: G } }); tulis(`R${no}`, `R${no}`, t.kunjungan, { font: cat(T.lembut), numFmt: '0"x"', alignment: { horizontal: 'right', vertical: 'middle' } });
    tulis(`T${no}`, `V${no}`, '█'.repeat(Math.round(p * 19)) || undefined, { fill: W.batang, font: cat(NEON.hijau, { size: 9 }) }); tulis(`W${no}`, `X${no}`, `${t.ktp} / ${t.turun}`, { font: cat(t.ktp ? T.terang : NEON.merah, { bold: true }), alignment: { horizontal: 'right', vertical: 'middle' }, border: { right: G } });
  });

  panel(2, 24, 58, akhir); judulPanel('B', 'X', 58, 'Rapor Marketing', `Reward: minimal ${aturan.minimal_unit} unit, tanpa telat, dan tanpa alpa. Total belum termasuk gaji pokok`);
  kepalaTabel([['B', 'B', '#', 'center'], ['C', 'E', 'Nama'], ['F', 'F', 'Unit', 'right'], ['H', 'K', 'Jualan'], ['L', 'L', 'Target', 'right'], ['N', 'N', 'Telat', 'center'], ['O', 'O', 'Alpa', 'center'], ['P', 'R', 'Reward', 'center'], ['T', 'U', 'Potongan', 'right'], ['V', 'X', 'Total diterima', 'right']], tabel);
  const tertinggi = Math.max(1, ...baris.map((b) => b.unit)), kanan = { horizontal: 'right', vertical: 'middle' };
  baris.forEach((b, i) => {
    const no = tabel + 1 + i, u = orang.indexOf(b), s = (k) => absen.sel(k, u), garisAtas = { top: garis('FF1A2A48') }, tulisBaris = (a, z, v, f, lain) => tulis(`${a}${no}`, `${z}${no}`, v, { font: f, border: garisAtas, ...lain }), t = target[b.o.id] || 0, warna = { CAPAI: NEON.hijau, 'BELUM PASTI': NEON.kuning, 'TIDAK CAPAI': T.redup }[b.reward.status], pot = b.kanvas.potong + b.n.potTelat;
    tulisBaris('B', 'B', i + 1, cat(i < 3 ? NEON.kuning : T.redup, { bold: i < 3 }), { alignment: TENGAH, border: { ...garisAtas, left: G } }); tulisBaris('C', 'E', b.panggil, cat(T.terang, { bold: true }), { alignment: KIRI });
    tulisBaris('F', 'F', rumus(s(3), b.unit), cat(T.terang, { bold: true }), { alignment: kanan }); tulisBaris('H', 'K', rumus(`REPT("█",ROUND(${s(3)}/MAX($AP$11:$AP$${10 + baris.length})*26,0))`, '█'.repeat(Math.round((b.unit / tertinggi) * 26))), cat(b.unit >= aturan.minimal_unit ? NEON.biru : NEON.merah, { size: 9 }), { fill: W.batang });
    tulisBaris('L', 'L', t || '-', cat(t && b.unit >= t ? NEON.hijau : T.lembut), { alignment: kanan }); tulisBaris('N', 'N', rumus(s(0), b.telat), cat(b.telat ? NEON.kuning : T.redup, { bold: b.telat > 0 }), { alignment: TENGAH }); tulisBaris('O', 'O', rumus(s(1), b.alpa), cat(b.alpa ? NEON.merah : T.redup, { bold: b.alpa > 0 }), { alignment: TENGAH });
    tulisBaris('P', 'R', rumus(s(4), b.reward.status), cat(warna, { bold: true, size: 9 }), { alignment: TENGAH }); tulisBaris('T', 'U', rumus(`${s(9)}+${s(10)}`, pot), cat(pot ? NEON.merah : T.redup), { numFmt: ANGKA, alignment: kanan });
    tulisBaris('V', 'X', rumus(s(11), b.total), cat(b.total < 0 ? NEON.merah : NEON.toska, { bold: true }), { numFmt: '"Rp "#,##0;-"Rp "#,##0;"-"', alignment: { ...kanan, indent: 1 }, border: { ...garisAtas, right: G } });
  });
  [['B', 'E', 'Jumlah', undefined, KIRI], ['F', 'F', rumus(absen.total(3), unit), '#,##0', kanan], ['N', 'N', rumus(absen.total(0), jumlah((b) => b.telat)), '0', TENGAH], ['O', 'O', rumus(absen.total(1), jumlah((b) => b.alpa)), '0', TENGAH], ['T', 'U', rumus(`${absen.total(9)}+${absen.total(10)}`, potong), ANGKA, kanan], ['V', 'X', rumus(absen.total(11), jumlah((b) => b.total)), '"Rp "#,##0;-"Rp "#,##0;"-"', { ...kanan, indent: 1 }]].forEach(([a, z, v, f, rata]) => tulis(`${a}${akhir}`, `${z}${akhir}`, v, { font: cat(T.terang, { bold: true, size: 11 }), ...(f && { numFmt: f }), alignment: rata, border: { top: G, bottom: G, ...(a === 'B' && { left: G }), ...(z === 'X' && { right: G }) } }));
  tulis(`B${kaki}`, `X${kaki}`, 'Angka terhubung ke lembar Rekap Absen, Canvasing, dan Rekapan Point My Hero. Kalimat poin penting disusun saat file dibuat.', { ...latar, font: cat(T.redup, { size: 9 }) });
  ws.views = [{ showGridLines: false, zoomScale: 100 }];
  Object.assign(ws.pageSetup, { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, printArea: `A1:Y${kaki}`, margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 } });

  const R = (k, n) => `${NAMA_RINGKASAN}!$${k}$11:$${k}$${10 + Math.max(1, n)}`, K = (k) => `${NAMA_RINGKASAN}!$${k}$10`, hex = (x) => x.slice(2), n = baris.length, d = perTanggal.length;
  return [
    ...(n ? [{ judul: 'Unit terjual per orang', jenis: 'batang', arah: 'col', dari: [1, 10], sampai: [12, 24], seri: [{ nama: K('AP'), kategori: R('AO', n), nilai: R('AP', n), warna: hex(NEON.biru), label: 'outEnd' }], garis: totalTarget ? [{ nama: K('AQ'), kategori: R('AO', n), nilai: R('AQ', n), warna: hex(NEON.hijau) }] : [] }] : []),
    ...(seluruh.length ? [{ judul: 'Hasil canvasing', jenis: 'donat', dari: [1, 27], sampai: [6, 40], kategori: R('AS', 4), nilai: R('AT', 4), warna: HASIL.map(([, w]) => hex(w)) },
      { judul: 'Canvasing per tanggal', jenis: 'batang', arah: 'col', bertumpuk: true, dari: [13, 27], sampai: [24, 40], legenda: true, seri: [['AW', NEON.hijau], ['AX', NEON.kuning], ['AY', NEON.merah], ['AZ', NEON.ungu]].map(([k, w]) => ({ nama: K(k), kategori: R('AV', d), nilai: R(k, d), warna: hex(w) })) }] : []),
    ...(sepuluh.length ? [{ judul: 'Poin My Hero', jenis: 'batang', arah: 'bar', dari: [1, 43], sampai: [12, 56], renggang: 35, seri: [{ nama: K('BB'), kategori: R('BA', sepuluh.length), nilai: R('BB', sepuluh.length), warna: hex(NEON.ungu), label: 'outEnd' }] }] : []),
  ];
}

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const tanggalPanjang = (t) => `${Number(t.slice(8))} ${NAMA_BULAN[Number(t.slice(5, 7)) - 1]} ${t.slice(0, 4)}`;

// data: hasil muatMarketing (payroll.js). Hasil: buku ExcelJS dan daftar grafik untuk lembar RINGKASAN
export function buatMarketing(ExcelJS, { data, bulan }) {
  const buku = new ExcelJS.Workbook(), { aturan, hari, periode, panggilan, target = {} } = data, namaBulan = `${NAMA_BULAN[Number(bulan.slice(5)) - 1]} ${bulan.slice(0, 4)}`;
  const semuaTgl = daftarTanggal(bulan), tgl = semuaTgl.filter((t) => t <= periode.tutup), tutup = tanggalPanjang(periode.tutup);
  const orangKe = new Map(data.karyawan.map((k) => [k.id, k])), namaPanggil = (id) => panggilan[id] || (orangKe.get(id)?.nama || '-').split(' ')[0];
  // Canvasing setelah tutup buku bulan lalu punya kolom sendiri di depan
  const susulan = [...new Set(data.jadwal.filter((j) => j.jenis === 'CANVASING' && j.tanggal < semuaTgl[0]).map((j) => j.tanggal))].sort(), tglKanvas = [...susulan, ...tgl], n = tglKanvas.length;
  const urut = [...data.baris].sort((a, b) => namaPanggil(a.o.id).localeCompare(namaPanggil(b.o.id)));
  // Bukan jabatan MARKETING tetapi ikut canvasing (mis. koordinator): tetap tercatat di lembar Canvasing
  const lain = Object.keys(data.kanvas).filter((id) => !urut.some((b) => b.o.id === id)).map((id) => ({ o: { id }, panggil: namaPanggil(id), kanvas: data.kanvas[id] }));
  const orang = urut.map((b, i) => ({ ...b, kanvas: b.kanvas || TANPA_CANVASING, panggil: namaPanggil(b.o.id), letak: { tambah: `${kolom(3 + n + 4)}${i + AWAL + 2}`, potong: `${kolom(3 + n + 8)}${i + AWAL + 2}` } }));
  const tampilNama = (p) => [p.karyawan_id ? namaPanggil(p.karyawan_id) : p.nama_lain, p.pengganti_id && namaPanggil(p.pengganti_id)].filter(Boolean).join(' / ');
  const pilih = (jenis) => data.jadwal.filter((j) => j.jenis === jenis), canvasing = pilih('CANVASING'), stay = pilih('STAY');
  const poin = Object.entries(data.poin).map(([id, p]) => ({ id, nama: orangKe.get(id)?.nama || '-', panggil: namaPanggil(id), poin: p })).sort((a, b) => b.poin - a.poin || a.nama.localeCompare(b.nama));

  const ringkas = buku.addWorksheet(NAMA_RINGKASAN, { properties: { tabColor: { argb: NEON.biru } } });
  const absen = sheetAbsen(buku, { namaBulan, orang, tgl, hari, aturan, tutup, periksa: orang.reduce((t, b) => t + b.n.periksa, 0) });
  sheetCanvasing(buku, { namaBulan, orang: [...orang, ...lain], tglKanvas, tgl, hari, aturan });
  sheetPoin(buku, { namaBulan, aturan, poin });
  const tempat = new Set(canvasing.map((j) => j.tempat.trim().toUpperCase())).size, kodeAkhir = (p) => (p.hasil === 'X' && p.pengganti_hasil) || p.hasil;
  sheetJadwal(buku, { nama: 'Jadwal Canvasing', warna: NEON.kuning, judul: `Jadwal Canvasing Pasar ${namaBulan}`, teks: `${canvasing.length} jadwal di ${tempat} tempat`, jadwal: canvasing, jajar: 3, lebar: [24, 32], minimal: 3, tampilNama, ket: (p) => labelHasil(p).toUpperCase(), warnaKet: (p) => ({ C: [W.hijau, T.hijau], P: [W.hijau, T.hijau], CX: [W.kuning, T.kuning], PX: [W.kuning, T.kuning], X: [W.merah, T.merah], T: [W.ungu, T.ungu] })[kodeAkhir(p)] });
  sheetJadwal(buku, { nama: 'JADWAL STEY FIF', warna: NEON.toska, judul: `Jadwal Stey Kantor FIF ${namaBulan}`, teks: `${stay.length} jadwal`, jadwal: stay, jajar: 4, lebar: [22, 20], minimal: 2, tampilNama, ket: (p) => p.keterangan.toUpperCase(), warnaKet: () => [W.biru, T.biru] });
  const grafik = sheetRingkasan(ringkas, { namaBulan, orang, aturan, poin, jadwal: data.jadwal, target, tutup, absen });
  buku.calcProperties.fullCalcOnLoad = true;
  return { buku, grafik };
}

// Isi file .xlsx yang siap diunduh, lengkap dengan grafiknya
export async function berkasMarketing(ExcelJS, JSZip, pilihan) {
  const { buku, grafik } = buatMarketing(ExcelJS, pilihan), isiFile = await buku.xlsx.writeBuffer(), ws = buku.getWorksheet(NAMA_RINGKASAN);
  if (!grafik.length) return isiFile;
  return sisipGrafik(JSZip, isiFile, { lembar: 1, grafik, ambil: (ref) => { const v = ws.getCell(ref).value; return v && typeof v === 'object' ? v.result ?? 0 : v ?? undefined; } });
}
