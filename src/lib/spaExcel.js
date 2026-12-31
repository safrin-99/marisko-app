// Ekspor Data SPA dengan model Excel "Data Penjualan" dealer: tiga lembar data, rekap leasing dan poster, jualan per sales,
// laporan sales per leasing, dan DASHBOARD. Tanpa Supabase dan tanpa React, supaya bisa diuji (spaExcel.test.js).
// SAKTI: public/templat-spa.xlsx berasal dari file asli dealer (tanpa data orang), jadi warna, grafik, dan ikonnya tidak boleh dibuat ulang
// di sini. Semua angka ditulis sebagai rumus beserta hasilnya, dan rentang rumusnya selalu mengikuti jumlah baris. Di file yang
// disalin tangan rentangnya sering tertinggal, sehingga penjualan terakhir tidak ikut terhitung.
import { GALAT, bacaLembar, isiGrafik, rumus } from './lembarXml.js';
import { DAFTAR_KATEGORI } from './pilihanBastk.js';
import { TARGET_MARKETING, nomorInti } from './penjualan.js';

const I = "'DATA JUALAN INDUK'", TJM = "'TOTAL JUALAN MARKETING'", TDP = "'TOTAL DEALER+POS'", LSL = "'LAPORAN SALES PE LEASING'";
const LEMBAR = [I, "'DATA JUALAN POS BUOL'", "'DATA JUALAN POS LAKEA'"];
const KAKI = [269, 66, 55]; // baris pertama kaki (keterangan warna, lalu jumlah per leasing) di templat
const URUTAN_LEASING = ['FIF', 'ADIRA DH MANDALA', 'ADMF', 'CASH'];
const SEBUTAN_LEASING = { ADIRA: 'ADMF', MANDALA: 'ADIRA DH MANDALA' };
const NAMA_HARI = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const TANPA_SALES = 'TANPA NAMA';

// Penulisan nama motor seperti di Excel dealer; singkatan pabrik tetap huruf besar
const SINGKATAN = new Set(['CBS', 'ABS', 'ISS', 'ACC', 'SP', 'NITRO', 'CRF', 'GTR', 'MMC', 'PCX', 'ADV', 'CW', 'FI', 'CB', 'CBR', 'ICON', 'CUV', 'ROADSYNC', 'STD', 'SE']);
export const namaMotor = (x) => String(x || '').split(' ').map((k) => (SINGKATAN.has(k) || /\d|:/.test(k) ? k : k.charAt(0) + k.slice(1).toLowerCase())).join(' ').replace('ISS Delux', 'Iss Delux');
const tanggalExcel = (t) => t.split('-').reverse().join('/');
const atauStrip = (n) => (n ? Number(n) : '-');
const bulatkan = (n, d) => Number(n.toFixed(d)).toFixed(d);
const batang = (n) => '█'.repeat(Math.max(0, Math.round(n)));
// Urutan SORTBY Excel: terbanyak dulu, yang sama tetap menurut kemunculan
const terbanyak = (daftar) => { const m = new Map(); for (const x of daftar) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, z) => z[1] - a[1]); };

function isiData(ws, urut, baris) {
  const contoh = 3, merah = urut === 0 ? 67 : 0, akhir = Math.max(3, 2 + baris.length), kaki = akhir + 3, geser = kaki - KAKI[urut];
  const awal = new Map([...ws.baris].filter(([no]) => no >= KAKI[urut]));
  const gayaMerah = merah && ws.baris.get(merah);
  for (const no of [...ws.baris.keys()]) if (no > 3) ws.baris.delete(no);
  for (const [no, r] of awal) ws.baris.set(no + geser, r);
  for (let no = 4; no <= akhir; no += 1) ws.salinBaris(contoh, no);
  baris.forEach((r, i) => {
    const no = i + 3, nomor = nomorInti(r.no_bastk), asli = String(r.no_bastk).split('/')[0].trim(), cash = r.leasing === 'CASH';
    if (gayaMerah && /BELUM\b.*AMBIL INSENTIF/.test(r.keterangan || '')) ws.baris.set(no, { atribut: gayaMerah.atribut, sel: new Map([...gayaMerah.sel].map(([k, s]) => [k, { ...s }])) });
    const stor = atauStrip(r.dp_stor), gross = cash ? '-' : atauStrip(r.dp_gross);
    const nilai = [i + 1, urut === 0 && /^\d+$/.test(nomor) ? Number(nomor) : asli, r.tanggal, r.leasing, r.nik, r.pemohon, r.nama_stnk && r.nama_stnk !== r.pemohon ? r.nama_stnk : rumus(`F${no}`, r.pemohon), r.no_hp1, r.no_hp2 || '-', r.pekerjaan, r.desa, r.kecamatan, r.unit ?? 1, r.motor, r.no_rangka, r.no_mesin, r.type_motor, r.warna, Number(r.otr) || 0, stor, gross,
      atauStrip(r.tenor), atauStrip(r.angsuran), atauStrip(r.subsidi), r.sales, rumus(`IF(OR(U${no}="-",T${no}="-"),"-",U${no}-T${no})`, gross === '-' || stor === '-' ? '-' : gross - stor), r.keterangan === 'MOTOROYAKU BELUM ADA' ? 'TIDAK ADA MOTOROYAKU' : r.keterangan];
    nilai.forEach((v, k) => ws.isi(`${k < 26 ? String.fromCharCode(65 + k) : 'AA'}${no}`, v));
  });
  if (urut > 0) ws.isi('Y1', 'SALES'); // di file asli judul kolom ini kosong di lembar Pos
  const per = URUTAN_LEASING.map((l) => baris.filter((r) => r.leasing === l).length), jumlah = kaki + 2;
  // Kaki lembar Induk punya jarak satu baris antara judul dan jumlahnya, lembar Pos tidak
  const total = urut === 0 ? jumlah : kaki + 1, pertama = total + 1;
  ws.isi(`F${total}`, rumus(`SUM(F${pertama}:F${pertama + 3})`, baris.length));
  URUTAN_LEASING.forEach((l, i) => ws.isi(`F${pertama + i}`, rumus(`COUNTIF($D$3:$D$${akhir},"${l}")`, per[i])));
  ws.ubahLuar((a, z) => [
    a.replace('</sheetPr>', '<pageSetUpPr fitToPage="1"/></sheetPr>').replace(/<dimension[^>]*>/, `<dimension ref="A1:AA${pertama + 3}"/>`).replace(/<sheetView [^>]*>.*?<\/sheetView>/s, `<sheetView zoomScale="${urut === 0 ? 85 : 90}" zoomScaleNormal="${urut === 0 ? 85 : 90}" workbookViewId="0"><pane xSplit="6" ySplit="2" topLeftCell="G3" activePane="bottomRight" state="frozen"/><selection pane="bottomRight" activeCell="G3" sqref="G3"/></sheetView>`),
    z.replace(/<autoFilter.*?<\/autoFilter>/s, `<autoFilter ref="A2:AA${akhir}"/>`)
      .replace(/<pageSetup [^>]*>/, '<pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="0"/>')
      .replace(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g, (s, a1, b1, a2, b2) => (Number(b1) <= 2 ? s : Number(b1) >= KAKI[urut] ? `<mergeCell ref="${a1}${Number(b1) + geser}:${a2}${Number(b2) + geser}"/>` : ''))
      .replace(/<mergeCells count="\d+">(.*?)<\/mergeCells>/s, (_, d) => `<mergeCells count="${d.split('<mergeCell ').length - 1}">${d}</mergeCells>`),
  ]);
  return { akhir, pertama, per, area: `A1:Y${pertama + 3}` };
}

// Empat daftar berdampingan di TOTAL JUALAN MARKETING. slot = baris nama yang tersedia di templat
const BLOK = { induk: { k: 1, slot: 11, contoh: 13 }, buol: { k: 6, slot: 8, contoh: 10 }, lakea: { k: 11, slot: 6, contoh: 8 }, marketing: { k: 16, slot: 13, contoh: 15 } };
const H = (n) => String.fromCharCode(64 + n);

function isiJualan(ws, { daftar, target, cap, data, kantor, total }) {
  const geser = {}, letak = {};
  for (const [nama, b] of Object.entries(BLOK)) {
    const isi = daftar[nama], tambah = Math.max(0, isi.length - b.slot), akhir = 2 + b.slot + tambah;
    ws.turunkan(b.k, b.k + 3, 3 + b.slot, tambah, b.contoh);
    geser[nama] = tambah; letak[nama] = akhir + 1;
    for (let i = 0; i < b.slot + tambah; i += 1) {
      const s = isi[i], no = i + 3;
      ws.isi(`${H(b.k)}${no}`, s ? i + 1 : undefined); ws.isi(`${H(b.k + 1)}${no}`, s?.nama);
      ws.isi(`${H(b.k + 2)}${no}`, s && rumus(`COUNTIF(${LEMBAR[s.lokasi]}!$Y$3:$Y$${data[s.lokasi].akhir},"${s.nama}")`, s.unit)); ws.isi(`${H(b.k + 3)}${no}`, s && (s.target || '-'));
    }
    ws.isi(`${H(b.k + 2)}${letak[nama]}`, rumus(`SUM(${H(b.k + 2)}3:${H(b.k + 2)}${akhir})`, isi.reduce((t, x) => t + x.unit, 0)));
  }
  const kotakKantor = `D${18 + geser.induk}`;
  ws.isi(kotakKantor, rumus(`COUNTIF(${I}!$Y$3:$Y$${data[0].akhir},"KANTOR")`, kantor));
  // Target dan selisih: MINES bila kurang, PLUS bila lebih
  const selisih = (sel, nilaiTarget, jumlah, selJumlah, unit) => {
    ws.isi(sel, nilaiTarget || '-');
    const kurang = nilaiTarget ? nilaiTarget - unit : 0, [, k, no] = /^([A-Z])(\d+)$/.exec(sel), label = `${H(k.charCodeAt(0) - 65)}${Number(no) + 1}`;
    ws.isi(label, kurang < 0 ? 'PLUS' : 'MINES'); ws.isi(`${k}${Number(no) + 1}`, rumus(`IFERROR(ABS(${sel}-${selJumlah}),"-")`, nilaiTarget ? Math.abs(kurang) : '-'));
  };
  const unitDari = (n) => daftar[n].reduce((t, x) => t + x.unit, 0);
  const tb = `H${13 + geser.buol}`, tl = `M${11 + geser.lakea}`, tm = `R${18 + geser.marketing}`;
  selisih(tb, target.buol, 0, `H${letak.buol}`, unitDari('buol')); selisih(tl, target.lakea, 0, `M${letak.lakea}`, unitDari('lakea')); selisih(tm, target.marketing, 0, `R${letak.marketing}`, unitDari('marketing'));
  ws.isi('U1', 'UPDATE JUALAN');
  const terakhir = (l) => `IFERROR(LOOKUP(2,1/((ISNUMBER(${l}!$C$3:$C$1000))+(IFERROR(SEARCH("/",${l}!$C$3:$C$1000),0)>0)),${l}!$C$3:$C$1000),0)`;
  const jadiTanggal = (v) => `IF(ISNUMBER(_xlpm.${v}),_xlpm.${v},IFERROR(DATE(VALUE(RIGHT(_xlpm.${v},4)),VALUE(MID(_xlpm.${v},4,2)),VALUE(LEFT(_xlpm.${v},2))),0))`;
  ws.isi('U2', rumus(`_xlfn.LET(${['a', 'b', 'c'].map((v, i) => `_xlpm.l${v},${terakhir(LEMBAR[i])}`).join(',')},_xlpm.t,MAX(${['la', 'lb', 'lc'].map(jadiTanggal).join(',')}),CHOOSE(WEEKDAY(_xlpm.t,2),"SENIN","SELASA","RABU","KAMIS","JUMAT","SABTU","MINGGU")&"/"&TEXT(_xlpm.t,"dd/mm")&"//"&TEXT(_xlpm.t,"yyyy"))`, cap, true));
  ws.isi('V5', rumus(`SUM(C${letak.induk},H${letak.buol},R${letak.marketing},${kotakKantor},M${letak.lakea})`, total));
  ws.isi('V16', target.total || '-'); ws.isi('V10', target.total && target.total < total ? 'PLUS' : 'MINES'); ws.isi('V11', rumus('IFERROR(ABS(V16-V5),"-")', target.total ? Math.abs(target.total - total) : '-'));

  const blokKolom = (k) => Object.entries(BLOK).find(([, b]) => k >= b.k && k <= b.k + 3)?.[0];
  const pindah = (huruf, no) => { const n = blokKolom(huruf.charCodeAt(0) - 64); return n && no >= 3 + BLOK[n].slot ? no + geser[n] : no; };
  ws.ubahLuar((a, z) => [
    a.replace('</sheetPr>', '<pageSetUpPr fitToPage="1"/></sheetPr>').replace(/<sheetView [^>]*>.*?<\/sheetView>/s, '<sheetView showGridLines="0" zoomScale="80" zoomScaleNormal="80" workbookViewId="0"/>').replace(/<dimension[^>]*>/, `<dimension ref="A1:X${20 + Math.max(...Object.values(geser))}"/>`),
    z.replace(/<pageSetup [^>]*>/, '<pageSetup paperSize="5" orientation="landscape" fitToWidth="1" fitToHeight="1"/>').replace(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g, (s, a1, b1, a2, b2) => (a1.length > 1 || Number(b1) > 20 || a1 > 'X' || s.includes('F16') ? '' : `<mergeCell ref="${a1}${pindah(a1, Number(b1))}:${a2}${pindah(a1, Number(b2))}"/>`))
      .replace(/<mergeCells count="\d+">(.*?)<\/mergeCells>/s, (_, d) => `<mergeCells count="${d.split('<mergeCell ').length - 1}">${d}</mergeCells>`)
      .replace(/sqref="([CHMR])3:\1(\d+)"/g, (_, k) => { const n = blokKolom(k.charCodeAt(0) - 64); return `sqref="${k}3:${k}${letak[n] - 1}"`; }),
  ]);
  return { geser, letak, kotakKantor, tb, tl, tm, blokKolom, area: `A1:X${20 + Math.max(...Object.values(geser))}` };
}

function isiLaporan(ws, { kelompok, data, bulan }) {
  const mulai = 6, kaki = new Map([...ws.baris].filter(([no]) => no === 38)), contoh = { satu: ws.baris.get(37), pertama: ws.baris.get(6), tengah: ws.baris.get(7), akhir: ws.baris.get(10) };
  for (const no of [...ws.baris.keys()]) if (no >= mulai) ws.baris.delete(no);
  const gabung = [], jumlah = [0, 0, 0, 0], hasil = [];
  let no = mulai;
  for (const { judul, isi } of kelompok) {
    isi.forEach((s, i) => {
      const r = isi.length === 1 ? contoh.satu : i === 0 ? contoh.pertama : i === isi.length - 1 ? contoh.akhir : contoh.tengah;
      ws.baris.set(no, { atribut: r.atribut, sel: new Map([...r.sel].filter(([k]) => k <= 8).map(([k, x]) => [k, { ...x }])) });
      const nama = s.nama === 'KANTOR' ? 'KANTOR (DEALER)' : s.nama;
      ws.isi(`A${no}`, no - mulai + 1); ws.isi(`B${no}`, i ? undefined : isi.length === 1 ? judul.replace('MKT POS LAKEA', 'MKT LAKEA').replace(/^KACAB.*/, 'STAF').replace(/ +/g, ' ') : judul, contoh[isi.length === 1 ? 'satu' : 'pertama'].sel.get(2)?.gaya); ws.isi(`C${no}`, nama);
      ['FIF', 'ADMF', 'ADIRA DH MANDALA', 'CASH'].forEach((l, k) => {
        const sh = LEMBAR[s.lokasi], z = data[s.lokasi].akhir, n = s.leasing[l] || 0; jumlah[k] += n;
        ws.isi(`${'DEFG'[k]}${no}`, rumus(`COUNTIFS(${sh}!$D$3:$D$${z},"${l}",${sh}!$Y$3:$Y$${z},"${s.nama}")`, n));
      });
      ws.isi(`H${no}`, rumus(`SUM(D${no}:G${no})`, s.unit)); hasil.push([nama, s.unit]); no += 1;
    });
    if (isi.length > 1) gabung.push(`B${no - isi.length}:B${no - 1}`);
  }
  const akhir = no - 1; ws.baris.set(no, kaki.get(38));
  jumlah.forEach((n, k) => ws.isi(`${'DEFG'[k]}${no}`, rumus(`SUM(${'DEFG'[k]}${mulai}:${'DEFG'[k]}${akhir})`, n)));
  ws.isi(`H${no}`, rumus(`SUM(H${mulai}:H${akhir})`, jumlah.reduce((a, b) => a + b, 0))); gabung.push(`A${no}:C${no}`);
  const [t, b] = bulan.split('-').map(Number);
  ws.isi('A2', `BULAN ${NAMA_BULAN[b - 1].toUpperCase()} ${t}`);
  ws.ubahLuar((a, z) => [
    a.replace(/<sheetView [^>]*>.*?<\/sheetView>/s, '<sheetView showGridLines="0" zoomScale="100" zoomScaleNormal="100" workbookViewId="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A6" sqref="A6"/></sheetView>').replace(/<dimension[^>]*>/, `<dimension ref="A1:H${no}"/>`),
    z.replace(/<mergeCells.*?<\/mergeCells>/s, (d) => { const semua = [...d.matchAll(/ref="([A-Z]+(\d+):[A-Z]+\d+)"/g)].filter((m) => Number(m[2]) < mulai).map((m) => m[1]).concat(gabung); return `<mergeCells count="${semua.length}">${semua.map((x) => `<mergeCell ref="${x}"/>`).join('')}</mergeCells>`; }),
  ]);
  return { mulai, akhir, hasil, total: jumlah.reduce((a, b) => a + b, 0), geser: no - 38 };
}

function isiDasbor(ws, { perLembar, data, jualan, laporan, target, bulan, cap, hariAkhir }) {
  const isi = (ref, f, v, larik) => ws.isi(ref, rumus(f, v, larik)), V = (ref) => ws.nilai(ref);
  const [thn, bln] = bulan.split('-').map(Number), jumlahHari = new Date(Date.UTC(thn, bln, 0)).getUTCDate(), semua = perLembar.flat(), total = semua.length, ada = (n) => typeof n === 'number' && n > 0;
  const J = (sel) => `${TJM}!$${sel.replace(/(\d)/, '$$$1')}`, sasaran = target.total || '-', bagi = (a, b) => (ada(b) ? a / b : '-');

  isi('AP3', `${TJM}!$U$2`, cap); isi('AP4', 'VALUE(MID(AP3,FIND("/",AP3,FIND("/",AP3)+1)+1,2))', bln); isi('AP5', 'VALUE(RIGHT(AP3,4))', thn);
  isi('AP6', 'VALUE(MID(AP3,FIND("/",AP3)+1,2))', hariAkhir); isi('AP7', 'DAY(EOMONTH(DATE(AP5,AP4,1),0))', jumlahHari); isi('AP8', J('V16'), sasaran);

  // Daftar bantu: jenis motor, kecamatan, desa, dan OTR dari ketiga lembar, sepanjang datanya
  let no = 3;
  perLembar.forEach((baris, u) => baris.forEach((r, i) => {
    const s = LEMBAR[u], b = i + 3, atas = (x) => String(x || '').trim().toUpperCase();
    r.kec = atas(r.kecamatan); r.dk = `${atas(r.desa)}, ${r.kec}`;
    isi(`BJ${no}`, `IF(${s}!N${b}="","",TRIM(${s}!N${b}))`, r.motor || ''); isi(`BK${no}`, `IF(${s}!C${b}="","",UPPER(TRIM(${s}!L${b})))`, r.kec);
    isi(`BL${no}`, `IF(${s}!C${b}="","",UPPER(TRIM(${s}!K${b}))&", "&UPPER(TRIM(${s}!L${b})))`, r.dk); isi(`BM${no}`, `IF(${s}!C${b}="",0,IFERROR(--${s}!S${b},0))`, Number(r.otr) || 0);
    no += 1;
  }));
  const Z = no - 1, D = (k) => `$${k}$3:$${k}$${Z}`;
  const peringkat = (k, mulai, kolomIni, ke) => { const d = D(k), u = `_xlfn.UNIQUE(_xlfn._xlws.FILTER(${d},${d}<>""))`; return `IFERROR(INDEX(_xlfn.SORTBY(${u},COUNTIF(${d},${u}),-1),ROWS(${kolomIni}$${mulai}:${kolomIni}${ke})),"")`; };

  // Harian
  let kumulatif = 0, puncak = [0, 1];
  for (let h = 1; h <= 31; h += 1) {
    const b = h + 10, ok = h <= jumlahHari, dd = String(h).padStart(2, '0'), n = perLembar.map((x) => x.filter((r) => r.tanggal.startsWith(`${dd}/`)).length), t = n[0] + n[1] + n[2];
    kumulatif += ok ? t : 0; if (ok && t > puncak[0]) puncak = [t, h];
    isi(`AO${b}`, `IF(ROWS($AO$11:AO${b})<=$AP$7,ROWS($AO$11:AO${b}),"")`, ok ? h : ''); isi(`AP${b}`, `IF(AO${b}="","",TEXT(AO${b},"00")&"/"&TEXT($AP$4,"00")&"/*")`, ok ? `${dd}/${String(bln).padStart(2, '0')}/*` : '');
    ['AQ', 'AR', 'AS'].forEach((k, i) => isi(`${k}${b}`, `IF($AO${b}="",NA(),COUNTIF(${LEMBAR[i]}!$C$3:$C$${data[i].akhir},$AP${b}))`, ok ? n[i] : GALAT));
    isi(`AT${b}`, `IF($AO${b}="",NA(),SUM(AQ${b}:AS${b}))`, ok ? t : GALAT); isi(`AU${b}`, `IF($AO${b}="",NA(),IF($AO${b}>$AP$6,NA(),SUM(AT$11:AT${b})))`, ok && h <= hariAkhir ? kumulatif : GALAT);
    isi(`AV${b}`, `IF($AO${b}="",NA(),IFERROR($AP$8*AO${b}/$AP$7,NA()))`, ok && ada(sasaran) ? (sasaran * h) / jumlahHari : GALAT);
  }

  // Leasing dan lokasi
  const perLeasing = URUTAN_LEASING.map((l) => semua.filter((r) => r.leasing === l).length), jl = perLeasing.reduce((a, b) => a + b, 0);
  perLeasing.forEach((n, i) => {
    isi(`AY${11 + i}`, `${TDP}!$D$${2 + i}`, n); isi(`AZ${11 + i}`, `IFERROR(AY${11 + i}/SUM($AY$11:$AY$14),0)`, jl ? n / jl : 0);
    const b = 30 + i * 2; isi(`H${b}`, `$AX$${11 + i}`, ['FIF', 'ADIRA (DH MANDALA)', 'ADMF', 'CASH'][i]); isi(`K${b}`, `$AY$${11 + i}`, n); isi(`L${b}`, `$AZ$${11 + i}`, jl ? n / jl : 0);
  });
  isi('K38', 'SUM($AY$11:$AY$14)', jl); isi('L38', 'SUM($AZ$11:$AZ$14)', jl ? 1 : 0);
  const sum = (d) => d.reduce((t, x) => t + x.unit, 0), { letak, kotakKantor, tb, tl, tm } = jualan, counter = sum(jualan.daftar.induk) + jualan.kantor, sisaTarget = ada(sasaran) && target.buol && target.lakea ? sasaran - (target.marketing || 0) - target.buol - target.lakea : '-';
  [[18, 'Counter & Kantor', `${J(`C${letak.induk}`)}+${J(kotakKantor)}`, counter, `IFERROR(${J('V16')}-N(${J(tm)})-${J(tb)}-${J(tl)},"-")`, sisaTarget],
    [19, 'Marketing Induk', J(`R${letak.marketing}`), sum(jualan.daftar.marketing), J(tm), target.marketing || '-'],
    [20, 'POS Buol', J(`H${letak.buol}`), sum(jualan.daftar.buol), J(tb), target.buol || '-'],
    [21, 'POS Lakea', J(`M${letak.lakea}`), sum(jualan.daftar.lakea), J(tl), target.lakea || '-'],
    [22, 'Total Dealer + POS', J('V5'), total, J('V16'), sasaran]].forEach(([b, nama, f1, v1, f2, v2], i) => {
    const p = ada(v2) ? v1 / v2 : 0, x = 46 + i * 2;
    isi(`AY${b}`, f1, v1); isi(`AZ${b}`, f2, v2); isi(`BA${b}`, `IFERROR(AY${b}/AZ${b},0)`, p);
    isi(`N${x}`, `$AX$${b}`, nama); isi(`Q${x}`, `$AY$${b}&" / "&$AZ$${b}`, `${v1} / ${v2}`); isi(`T${x}`, `REPT("█",ROUND(MIN($BA$${b},1)*22,0))`, batang(Math.min(p, 1) * 22)); isi(`X${x}`, `IF(ISNUMBER($AZ$${b}),$BA$${b},"-")`, ada(v2) ? p : '-');
  });

  // Motor terlaris, OTR, dan peringkat sales
  const motor = terbanyak(semua.map((r) => r.motor)), otr = semua.reduce((t, r) => t + (Number(r.otr) || 0), 0);
  for (let i = 0; i < 8; i += 1) { const b = 26 + i; isi(`AX${b}`, peringkat('BJ', 26, 'AX', b), motor[i]?.[0] || '', true); isi(`AY${b}`, `IF(AX${b}="",0,COUNTIF(${D('BJ')},AX${b}))`, motor[i]?.[1] || 0); }
  isi('AY36', `SUM(${LEMBAR.map((s, i) => `${s}!$S$3:$S$${data[i].akhir}`).join(',')})`, otr); isi('AY37', `IFERROR(AY36/${TJM}!$V$5,0)`, total ? otr / total : 0);
  isi('AY38', `${J(`C${letak.induk}`)}+${J(kotakKantor)}+${J(`R${letak.marketing}`)}`, perLembar[0].length); isi('AY50', `${LEMBAR[0]}!$A$${data[0].akhir}`, perLembar[0].length);
  const C = `${LSL}!$C$${laporan.mulai}:$C$${laporan.akhir}`, HH = `${LSL}!$H$${laporan.mulai}:$H$${laporan.akhir}`, sales = laporan.hasil.map((x, i) => [...x, i]).sort((a, z) => z[1] - a[1] || a[2] - z[2]);
  for (let i = 0; i < 8; i += 1) {
    const b = 41 + i, x = 61 + i, [nama = '', n = ''] = sales[i] || [], ke = `ROWS(AX$41:AX${b})`;
    isi(`AX${b}`, `IFERROR(INDEX(_xlfn.SORTBY(${C},${HH},-1),${ke}),"")`, nama, true); isi(`AY${b}`, `IFERROR(INDEX(_xlfn.SORTBY(${HH},${HH},-1),${ke}),"")`, n, true);
    ws.isi(`B${x}`, i + 1); isi(`C${x}`, `$AX$${b}`, nama); isi(`F${x}`, `$AY$${b}`, n);
    isi(`H${x}`, `IF($AY$${b}="","",REPT("█",ROUND($AY$${b}/MAX($AY$41:$AY$48)*20,0)))`, n === '' ? '' : batang((n / sales[0][1]) * 20)); isi(`L${x}`, `IF($AY$${b}="","",$AY$${b}/$AY$22)`, n === '' || !total ? '' : n / total);
  }
  // Tujuh penjualan terakhir Dealer Induk
  for (let i = 0; i < 7; i += 1) {
    const x = 61 + i, r = perLembar[0][perLembar[0].length - 1 - i], ambil = (k) => `IFERROR(IF($AY$50-${i}<1,"",INDEX(${I}!$${k}$3:$${k}$${data[0].akhir},$AY$50-${i})),"")`;
    isi(`N${x}`, ambil('C'), r?.tanggal || ''); isi(`P${x}`, ambil('N'), r?.motor || ''); isi(`T${x}`, ambil('D'), r?.leasing || ''); isi(`W${x}`, ambil('Y'), r?.sales || '');
  }

  // Kartu dan ringkasan
  const rata = total / hariAkhir, sisaHari = jumlahHari - hariAkhir, perkiraan = Math.round(rata * jumlahHari), kurang = ada(sasaran) ? sasaran - total : '-', perlu = ada(sasaran) && sisaHari ? Math.max(0, kurang) / sisaHari : 0;
  ws.isi('B2', 'Ringkasan Penjualan Motor'); isi('R2', '"Diperbarui: "&$AP$3', `Diperbarui: ${cap}`); isi('R3', '"Tanggal data terakhir: "&$AP$6&" dari "&$AP$7&" hari"', `Tanggal data terakhir: ${hariAkhir} dari ${jumlahHari} hari`);
  isi('B3', `"Ringkasan penjualan Dealer Induk, POS Buol & POS Lakea  •  "&CHOOSE($AP$4,${NAMA_BULAN.map((x) => `"${x}"`).join(',')})&" "&$AP$5`, `Ringkasan penjualan Dealer Induk, POS Buol & POS Lakea  •  ${NAMA_BULAN[bln - 1]} ${thn}`);
  isi('B6', '$AY$22', total); isi('H6', 'IFERROR($AY$22/$AZ$22,"-")', bagi(total, sasaran)); isi('N6', 'IFERROR(MAX(0,$AZ$22-$AY$22),"-")', ada(sasaran) ? Math.max(0, kurang) : '-'); isi('T6', '$AY$22/$AP$6', rata);
  isi('B7', '"s/d tanggal "&$AP$6&" • "&TEXT($AY$22/$AP$6,"0.0")&" unit/hari"', `s/d tanggal ${hariAkhir} • ${bulatkan(rata, 1)} unit/hari`);
  isi('H7', 'IF(ISNUMBER($AZ$22),"Sasaran bulan ini: "&$AZ$22&" unit","Sasaran belum diatur")', ada(sasaran) ? `Sasaran bulan ini: ${sasaran} unit` : 'Sasaran belum diatur');
  isi('N7', '"Perlu "&TEXT(IFERROR(MAX(0,$AZ$22-$AY$22)/($AP$7-$AP$6),0),"0.0")&" unit/hari • sisa "&($AP$7-$AP$6)&" hari"', `Perlu ${bulatkan(perlu, 1)} unit/hari • sisa ${sisaHari} hari`);
  isi('T7', '"Perkiraan akhir bulan: "&ROUND($AY$22/$AP$6*$AP$7,0)&" unit"', `Perkiraan akhir bulan: ${perkiraan} unit`);
  isi('V12', '$AY$22', total); isi('V13', '$AZ$22', sasaran); isi('V14', 'IFERROR(MAX(0,$AZ$22-$AY$22),"-")', ada(sasaran) ? Math.max(0, kurang) : '-'); isi('V15', 'IFERROR($AY$22/$AZ$22,"-")', bagi(total, sasaran)); isi('V16', '$AY$22/$AP$6', rata);
  isi('V17', 'IFERROR(MAX(0,$AZ$22-$AY$22)/($AP$7-$AP$6),0)', perlu); isi('V18', 'ROUND($AY$22/$AP$6*$AP$7,0)', perkiraan); isi('V19', '$AY$36', otr); isi('V20', '$AY$37', total ? otr / total : 0);
  isi('N21', '"Penjualan Terbanyak (tgl "&INDEX($AO$11:$AO$41,MATCH(_xlfn.AGGREGATE(14,6,$AT$11:$AT$41,1),$AT$11:$AT$41,0))&")"', `Penjualan Terbanyak (tgl ${puncak[1]})`); isi('V21', '_xlfn.AGGREGATE(14,6,$AT$11:$AT$41,1)', puncak[0]);
  isi('V22', '$AP$7-$AP$6', sisaHari); isi('V23', 'IFERROR($V$18-$V$13,"-")', ada(sasaran) ? perkiraan - sasaran : '-');
  isi('V24', 'IF(ISNUMBER($V$23),IF($V$23>=0,"Perkiraan mencapai sasaran","Perlu percepatan"),"Sasaran belum diatur")', !ada(sasaran) ? 'Sasaran belum diatur' : perkiraan >= sasaran ? 'Perkiraan mencapai sasaran' : 'Perlu percepatan');

  // Kecamatan dan desa. Di file asli bagian ini rusak (#REF!) karena ada baris data yang dihapus
  for (const [k, ambil, no0, nm, u, uang, bt, ps] of [['BK', (r) => r.kec, 'B', 'C', 'F', 'H', 'I', 'L'], ['BL', (r) => r.dk, 'N', 'O', 'R', 'T', 'U', 'X']]) {
    const d = terbanyak(semua.map(ambil)); let u8 = 0, o8 = 0;
    for (let i = 0; i < 8; i += 1) {
      const b = 75 + i, [nama = '', n = ''] = d[i] || [], nilai = nama ? semua.filter((r) => ambil(r) === nama).reduce((t, r) => t + (Number(r.otr) || 0), 0) : ''; u8 += n || 0; o8 += nilai || 0;
      isi(`${no0}${b}`, `ROWS(${no0}$75:${no0}${b})`, i + 1); isi(`${nm}${b}`, peringkat(k, 75, nm, b), nama, true); isi(`${u}${b}`, `IF(${nm}${b}="","",COUNTIF(${D(k)},${nm}${b}))`, n); isi(`${uang}${b}`, `IF(${nm}${b}="","",SUMIF(${D(k)},${nm}${b},${D('BM')}))`, nilai);
      isi(`${bt}${b}`, `IF(${u}${b}="","",REPT("█",ROUND(${u}${b}/MAX($${u}$75:$${u}$82)*20,0)))`, n === '' ? '' : batang((n / d[0][1]) * 20)); isi(`${ps}${b}`, `IF(${u}${b}="","",${u}${b}/$${u}$84)`, n === '' ? '' : n / total);
    }
    isi(`${u}83`, `SUM(${u}75:${u}82)`, u8); isi(`${uang}83`, `SUM(${uang}75:${uang}82)`, o8); isi(`${ps}83`, `IF($${u}$84=0,"",${u}83/$${u}$84)`, u8 / total);
    isi(`${u}84`, `COUNTIF(${D(k)},"?*")`, total); isi(`${uang}84`, `SUM(${D('BM')})`, otr); isi(`${ps}84`, `IF($${u}$84=0,"",${u}84/$${u}$84)`, 1);
  }
  ws.ubahLuar((a, z) => [a.replace(/<sheetView [^>]*>.*?<\/sheetView>/s, '<sheetView showGridLines="0" tabSelected="1" zoomScale="100" zoomScaleNormal="100" workbookViewId="0"/>').replace(/<dimension[^>]*>/, `<dimension ref="A1:BM${Math.max(86, Z)}"/>`), z.replace(/<pageSetup [^>]*>/, '<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/>')]);
  return (ref) => (V(ref) === undefined ? ws.baris.get(Number(/\d+/.exec(ref)[0]))?.sel && { AX11: 'FIF', AX12: 'ADIRA (DH MANDALA)', AX13: 'ADMF', AX14: 'CASH', AU10: 'Kumulatif', AV10: 'Sasaran sampai Tanggal', AQ10: 'Dealer Induk', AR10: 'POS Buol', AS10: 'POS Lakea', AY10: 'Unit', AY25: 'Unit' }[ref] : V(ref));
}

// baris: Data SPA sebulan (kolom tabel spa_penjualan). sales: [{ nama, bagian, target, karyawan_id }]. target: { [kategori]: unit }.
// Target Marketing Induk yang belum diatur memakai jumlah target per orangnya.
// lokasiSales: { nama: kategori } untuk sales yang belum menjual bulan ini.
export function susunSpa({ baris, sales, target, lokasiSales = {} }) {
  const atur = new Map(sales.map((s) => [s.nama, s]));
  const rapi = baris.map((r) => ({ ...r, tanggal: tanggalExcel(r.tanggal_bastk), leasing: SEBUTAN_LEASING[r.leasing] || r.leasing || '', motor: namaMotor(r.jenis_motor), sales: String(r.nama_sales || '').trim().toUpperCase() || TANPA_SALES }));
  const perLembar = DAFTAR_KATEGORI.map((k) => rapi.filter((r) => r.kategori === k).sort((a, z) => nomorInti(a.no_bastk).localeCompare(nomorInti(z.no_bastk), 'id', { numeric: true })));
  // Satu orang bisa menjual di dua lokasi: ia tampil di kedua daftar, jadi jumlahnya selalu sama dengan total unit
  const orang = perLembar.flatMap((d, lokasi) => [...new Set(d.map((r) => r.sales))].map((nama) => { const isi = d.filter((r) => r.sales === nama), a = atur.get(nama); return { nama, lokasi, unit: isi.length, leasing: Object.fromEntries(URUTAN_LEASING.map((l) => [l, isi.filter((r) => r.leasing === l).length])), bagian: a?.bagian || '', target: a?.target || 0 }; }));
  for (const s of sales) if (s.target > 0 && s.karyawan_id && !orang.some((o) => o.nama === s.nama)) orang.push({ nama: s.nama, lokasi: Math.max(0, DAFTAR_KATEGORI.indexOf(lokasiSales[s.nama])), unit: 0, leasing: {}, bagian: s.bagian, target: s.target });
  orang.sort((a, z) => (z.target > 0) - (a.target > 0) || z.unit - a.unit || a.nama.localeCompare(z.nama));
  const pilih = (f) => orang.filter(f), kantor = orang.find((o) => o.nama === 'KANTOR' && o.lokasi === 0), biasa = (o) => o !== kantor;
  const daftar = { induk: pilih((o) => o.lokasi === 0 && biasa(o) && o.bagian !== 'MARKETING'), buol: pilih((o) => o.lokasi === 1), lakea: pilih((o) => o.lokasi === 2), marketing: pilih((o) => o.lokasi === 0 && o.bagian === 'MARKETING') };
  const kelompok = [
    { judul: 'COUNTER    SALES', isi: pilih((o) => o.bagian === 'CS') },
    { judul: 'MARKETING INDUK', isi: pilih((o) => o.bagian === 'MARKETING' && o.lokasi === 0) },
    { judul: 'MKT POS', isi: pilih((o) => o.bagian === 'MARKETING' && o.lokasi === 1) },
    { judul: 'MKT POS LAKEA', isi: pilih((o) => o.bagian === 'MARKETING' && o.lokasi === 2) },
    { judul: 'KACAB, ADMIN, PDI MAN', isi: pilih((o) => !['CS', 'MARKETING'].includes(o.bagian) && o.nama !== 'KANTOR') },
    { judul: 'KEHIDUPAN', isi: pilih((o) => o.nama === 'KANTOR') },
  ].filter((k) => k.isi.length);
  const [ti, tb, tl] = DAFTAR_KATEGORI.map((k) => target[k] || 0);
  return { perLembar, daftar, kelompok, kantor: kantor?.unit || 0, total: rapi.length, target: { total: ti + tb + tl, buol: tb, lakea: tl, marketing: target[TARGET_MARKETING] || daftar.marketing.reduce((t, s) => t + s.target, 0) } };
}

// templat: isi public/templat-spa.xlsx. Hasil: isi file .xlsx
export async function buatSpa(JSZip, templat, { baris, sales, target, lokasiSales, bulan }) {
  const zip = await JSZip.loadAsync(templat), L = (i) => `xl/worksheets/sheet${i}.xml`, ws = {};
  for (let i = 1; i <= 7; i += 1) ws[i] = bacaLembar(await zip.file(L(i)).async('string'));
  const S = susunSpa({ baris, sales, target, lokasiSales }), { perLembar } = S;
  // Tanggal data terakhir = baris terakhir tiap lembar, sama dengan rumus stempelnya
  const terakhir = perLembar.map((d) => d.at(-1)?.tanggal_bastk || '').reduce((a, b) => (b > a ? b : a), ''), [t, b, h] = terakhir.split('-');
  const cap = `${NAMA_HARI[new Date(`${terakhir}T00:00:00Z`).getUTCDay()]}/${h}/${b}//${t}`;

  const data = perLembar.map((d, i) => isiData(ws[i + 1], i, d));
  const letakTotal = data.map((d) => d.pertama);
  ws[4].isi('D1', rumus('SUM(D2:D5)', S.total)); ws[4].isi('A2', rumus(`"update jualan MARISKO PERKASA  "&${TJM}!$U$2`, `update jualan MARISKO PERKASA  ${cap}`));
  URUTAN_LEASING.forEach((l, i) => ws[4].isi(`D${2 + i}`, rumus(LEMBAR.map((s, u) => `${s}!F${letakTotal[u] + i}`).join('+'), data.reduce((n, d) => n + d.per[i], 0))));
  ws[4].ubahLuar((a, z) => [a.replace(/<sheetView [^>]*>.*?<\/sheetView>/s, '<sheetView showGridLines="0" zoomScale="60" zoomScaleNormal="60" workbookViewId="0"/>'), z]);
  const jualan = { ...isiJualan(ws[5], { ...S, data, cap }), daftar: S.daftar, kantor: S.kantor };
  const laporan = isiLaporan(ws[6], { ...S, data, bulan });
  const ambil = isiDasbor(ws[7], { ...S, data, jualan, laporan, bulan, cap, hariAkhir: Number(h) });

  for (let i = 1; i <= 7; i += 1) zip.file(L(i), ws[i].tulis());
  for (let i = 1; i <= 4; i += 1) { const p = `xl/charts/chart${i}.xml`; zip.file(p, isiGrafik(await zip.file(p).async('string'), ambil)); }
  const ubah = async (p, f) => zip.file(p, f(await zip.file(p).async('string')));
  const geserBaris = (teks, n) => teks.replace(/<xdr:row>(\d+)<\/xdr:row>/g, (_, x) => `<xdr:row>${Number(x) + n}</xdr:row>`);
  await ubah('xl/drawings/drawing2.xml', (x) => x.replace(/<xdr:(twoCell|oneCell)Anchor.*?<\/xdr:\1Anchor>/gs, (a) => { const k = Number(/<xdr:col>(\d+)</.exec(a)[1]) + 1, r = Number(/<xdr:row>(\d+)</.exec(a)[1]), n = jualan.blokKolom(k); return n && r >= 2 ? geserBaris(a, jualan.geser[n]) : a; }));
  await ubah('xl/drawings/drawing3.xml', (x) => geserBaris(x, laporan.geser));
  // Angka di poster langsung terisi; Excel memperbaruinya sendiri bila data diubah
  const poster = { Total: S.total, FIF: ws[4].nilai('D2'), MANDALA: ws[4].nilai('D3'), ADMF: ws[4].nilai('D4'), CASH: ws[4].nilai('D5'), Tanggal: cap };
  await ubah('xl/drawings/drawing1.xml', (x) => x.replace(/<a:t>\[(\w+)\]<\/a:t>/g, (_, k) => `<a:t>${poster[k]}</a:t>`));
  const area = [...data.map((d) => d.area), 'A1:D5', jualan.area, '', 'A1:Y86'];
  await ubah('xl/workbook.xml', (x) => x.replace('<definedNames/>', `<definedNames>${data.map((d, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${LEMBAR[i]}!$A$2:$AA$${d.akhir}</definedName>`).join('')}${area.map((a, i) => (a ? `<definedName name="_xlnm.Print_Area" localSheetId="${i}">${[...LEMBAR, TDP, TJM, LSL, 'DASHBOARD'][i]}!${a.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>` : '')).join('')}${data.map((_, i) => `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${LEMBAR[i]}!$1:$2</definedName>`).join('')}</definedNames>`));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
