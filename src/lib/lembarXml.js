// Mengisi sel di dalam file Excel tanpa menyentuh gaya, grafik, dan gambarnya. ExcelJS membuang grafik saat menyimpan,
// jadi untuk templat yang punya grafik isi lembarnya diubah langsung di XML.
export const kolom = (n) => { let s = ''; for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s; return s; };
export const nomorKolom = (huruf) => [...huruf].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const pecah = (ref) => { const [, k, b] = /^([A-Z]+)(\d+)$/.exec(ref); return [nomorKolom(k), Number(b)]; };
// eslint-disable-next-line no-control-regex -- karakter kendali membuat Excel menolak seluruh file
export const aman = (x) => String(x).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GALAT = '#N/A';
// f: rumus tanpa "="; v: hasilnya, supaya angka terlihat juga di pratinjau dan HP; larik: rumus Excel 365 (SORTBY, LET)
export const rumus = (f, v, larik = false) => ({ f, v, larik });

function isiSel({ gaya, nilai, mentah }, ref) {
  const s = gaya ? ` s="${gaya}"` : '';
  if (nilai === undefined || nilai === null || nilai === '') return mentah ? `<c r="${ref}"${s} t="inlineStr">${mentah}</c>` : `<c r="${ref}"${s}/>`;
  if (typeof nilai === 'object') {
    const { f, v, larik } = nilai, teks = typeof v === 'string', t = v === GALAT ? ' t="e"' : teks ? ' t="str"' : '';
    return `<c r="${ref}"${s}${t}${larik ? ' cm="1"' : ''}><f${larik ? ` t="array" ref="${ref}"` : ''}>${aman(f)}</f><v>${aman(v)}</v></c>`;
  }
  return typeof nilai === 'number' ? `<c r="${ref}"${s}><v>${nilai}</v></c>` : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${aman(nilai)}</t></is></c>`;
}

export function bacaLembar(xml) {
  const a = xml.indexOf('<sheetData>'), b = xml.indexOf('</sheetData>'), baris = new Map();
  for (const [, atribut, isi] of xml.slice(a, b).matchAll(/<row ([^>]*?)>(.*?)<\/row>/gs)) {
    const sel = new Map();
    for (const [, atr, dalam] of isi.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const [k] = pecah(/r="([A-Z]+\d+)"/.exec(atr)[1]);
      sel.set(k, { gaya: / s="(\d+)"/.exec(` ${atr}`)?.[1], mentah: dalam || '' });
    }
    baris.set(Number(/r="(\d+)"/.exec(atribut)[1]), { atribut: atribut.replace(/\s*r="\d+"/, ''), sel });
  }
  let awal = xml.slice(0, a), akhir = xml.slice(b + 12);
  const ambil = (no) => { if (!baris.has(no)) baris.set(no, { atribut: '', sel: new Map() }); return baris.get(no); };
  return {
    baris,
    ubahLuar: (f) => { [awal, akhir] = f(awal, akhir); },
    isi: (ref, nilai, gaya) => { const [k, no] = pecah(ref), r = ambil(no), lama = r.sel.get(k); r.sel.set(k, { gaya: gaya ?? lama?.gaya, nilai, mentah: '' }); },
    nilai: (ref) => { const [k, no] = pecah(ref), n = baris.get(no)?.sel.get(k)?.nilai; return n && typeof n === 'object' ? n.v : n; },
    gaya: (ref) => { const [k, no] = pecah(ref); return baris.get(no)?.sel.get(k)?.gaya; },
    salinBaris: (dari, ke) => { const r = baris.get(dari); baris.set(ke, { atribut: r.atribut, sel: new Map([...r.sel].map(([k, s]) => [k, { ...s }])) }); },
    // Sel di kolom k1..k2 mulai baris `dari` diturunkan `n` baris; baris yang terbuka memakai gaya baris contoh
    turunkan: (k1, k2, dari, n, contoh) => {
      if (n <= 0) return;
      for (const no of [...baris.keys()].filter((x) => x >= dari).sort((x, y) => y - x)) for (let k = k1; k <= k2; k += 1) { const r = baris.get(no), s = r.sel.get(k); r.sel.delete(k); if (s) ambil(no + n).sel.set(k, s); }
      for (let no = dari; no < dari + n; no += 1) for (let k = k1; k <= k2; k += 1) { const s = baris.get(contoh).sel.get(k); if (s) ambil(no).sel.set(k, { gaya: s.gaya, mentah: '' }); }
    },
    tulis: () => `${awal}<sheetData>${[...baris].sort((x, y) => x[0] - y[0]).map(([no, r]) => `<row r="${no}" ${r.atribut}>${[...r.sel].sort((x, y) => x[0] - y[0]).map(([k, s]) => isiSel(s, `${kolom(k)}${no}`)).join('')}</row>`).join('')}</sheetData>${akhir}`,
  };
}

// Isi simpanan grafik, supaya grafik langsung tampil sebelum Excel menghitung ulang. ambil(ref) mengembalikan nilai satu sel.
export const isiGrafik = (xml, ambil) => xml.replace(/<c:(num|str)Ref><c:f>([^<]+)<\/c:f>(.*?)<\/c:\1Ref>/gs, (_, jenis, ref) => {
  const [a, z = a] = ref.split('!')[1].replace(/\$/g, '').split(':'), [k, dari] = pecah(a), [, sampai] = pecah(z);
  const titik = Array.from({ length: sampai - dari + 1 }, (_x, i) => ambil(`${kolom(k)}${dari + i}`));
  const isi = titik.map((v, i) => (v === undefined || v === '' || v === GALAT ? '' : `<c:pt idx="${i}"><c:v>${aman(v)}</c:v></c:pt>`)).join('');
  return `<c:${jenis}Ref><c:f>${ref}</c:f><c:${jenis}Cache>${jenis === 'num' ? '<c:formatCode>General</c:formatCode>' : ''}<c:ptCount val="${titik.length}"/>${isi}</c:${jenis}Cache></c:${jenis}Ref>`;
});
