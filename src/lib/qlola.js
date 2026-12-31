// Ekspor gaji ke format unggah payroll QLola. Tanpa Supabase dan tanpa React, supaya bisa diuji (qlola.test.js).
// SAKTI: Format QLola tidak boleh berubah. public/templat-qlola.xlsx berasal dari file asli dealer (tanpa data orang); di sini hanya
// baris datanya yang diisi, langsung ke isi file, jadi judul, warna, lebar kolom, dan format sel tetap seperti aslinya. Tanpa rumus.
import { PENERIMAAN, POTONGAN } from './gaji.js';

const BPJS_KESEHATAN = 30000; // sisanya BPJS Ketenagakerjaan. Rp82.000 = 30.000 + 52.000
export const PANJANG_REKENING = 15;
export const rekeningSah = (r) => new RegExp(`^\\d{${PANJANG_REKENING}}$`).test(r || '');

const jumlahSelain = (kolom, b, terpisah) => kolom.reduce((t, { kunci }) => t + (terpisah.includes(kunci) ? 0 : b[kunci] || 0), 0);

// b: satu baris gaji terkunci; bank: { id_qlola, nama, jabatan, email, rekening }. Hasil: 16 nilai, urutannya sama dengan kolom A-P
export function barisQlola(b, bank) {
  const lainnya = jumlahSelain(PENERIMAAN, b, ['gaji_pokok', 'lembur']), potongan = jumlahSelain(POTONGAN, b, ['pot_pph21', 'pot_bpjs']);
  const kesehatan = Math.min(b.pot_bpjs || 0, BPJS_KESEHATAN);
  const nilai = [Number(bank.id_qlola) || 0, bank.nama, bank.jabatan, bank.email, bank.rekening, b.gaji_pokok || 0, b.lembur || 0, 0, 0, lainnya, 'insentif penjualan', b.pot_pph21 || 0, kesehatan, (b.pot_bpjs || 0) - kesehatan, potongan, 'potongan lain'];
  const terima = nilai[5] + nilai[6] + nilai[9], potong = nilai[11] + nilai[12] + nilai[13] + nilai[14];
  if (terima - potong !== b.bersih) throw new Error(`Jumlah ${bank.nama} tidak sama dengan slip`);
  return nilai;
}

// Yang masuk file dan yang tidak, beserta alasannya. bank dan tahan: { karyawan_id: ... }
export function bagiQlola(baris, bank, tahan) {
  const masuk = [], tidak = [];
  for (const b of baris) {
    const alasan = tahan[b.karyawan_id] ? { jenis: 'tahan', teks: `Ditahan: ${tahan[b.karyawan_id].alasan}` }
      : b.bersih < 0 ? { jenis: 'mines', teks: 'Gajinya mines' }
        : b.bersih === 0 ? { jenis: 'nol', teks: 'Gajinya nol' }
          : !bank[b.karyawan_id] ? { jenis: 'rekening', teks: 'Data rekening belum diisi' } : null;
    if (alasan) tidak.push({ ...b, alasan }); else masuk.push(b);
  }
  return { masuk, tidak };
}

const xml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HURUF = 'ABCDEFGHIJKLMNOP';
// Nomor gaya sel di templat: teks biasa, email, rekening (format Teks supaya nol di depan tidak hilang), angka
const GAYA = [6, 6, 6, 17, 18, ...Array(11).fill(19)];

// templat: isi public/templat-qlola.xlsx; daftar: hasil barisQlola. Hasil: isi file .xlsx
export async function isiTemplat(JSZip, templat, daftar) {
  const zip = await JSZip.loadAsync(templat), L = 'xl/worksheets/sheet1.xml', T = 'xl/sharedStrings.xml';
  const lembar = await zip.file(L).async('string'), teks = await zip.file(T).async('string');
  const kamus = new Map(), awal = (teks.match(/<si>/g) || []).length;
  let pakai = awal;
  const nomor = (t) => { pakai += 1; if (!kamus.has(t)) kamus.set(t, awal + kamus.size); return kamus.get(t); };
  const baris = daftar.map((nilai, i) => {
    const r = i + 2;
    return `<row r="${r}" spans="1:16" x14ac:dyDescent="0.25">${nilai.map((v, k) => `<c r="${HURUF[k]}${r}" s="${GAYA[k]}"${typeof v === 'number' ? `><v>${v}</v>` : ` t="s"><v>${nomor(v)}</v>`}</c>`).join('')}</row>`;
  }).join('');
  zip.file(L, lembar.replace('</sheetData>', `${baris}</sheetData>`).replace('<dimension ref="A1:P1"/>', `<dimension ref="A1:P${daftar.length + 1}"/>`));
  zip.file(T, teks.replace(/count="\d+" uniqueCount="\d+"/, `count="${pakai}" uniqueCount="${awal + kamus.size}"`).replace('</sst>', `${[...kamus.keys()].map((t) => `<si><t xml:space="preserve">${xml(t)}</t></si>`).join('')}</sst>`));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

// ---------- Membaca data rekening dari file QLola lama ----------
const isi = (v) => String(v ?? '').trim();
// Hasil: [{ id_qlola, nama, jabatan, email, rekening }] atau null bila bukan file QLola
export function bacaQlola(daftarSheet) {
  for (const { nilai } of daftarSheet) {
    const j = (nilai[0] || []).map((v) => isi(v).toLowerCase());
    if (!j[0]?.startsWith('id karyawan') || j[1] !== 'nama lengkap' || j[4] !== 'no rekening') continue;
    return nilai.slice(1).filter((b) => isi(b[1])).map((b) => ({ id_qlola: isi(b[0]).replace(/\D/g, '') || '0', nama: isi(b[1]), jabatan: isi(b[2]), email: isi(b[3]), rekening: isi(b[4]).replace(/[\s.-]/g, '') }));
  }
  return null;
}

// "ANI, S.E" = "Ani": gelar setelah koma, titik, dan huruf bertanda diabaikan
const rapi = (nama) => nama.split(',')[0].normalize('NFD').toUpperCase().replace(/Ł/g, 'L').replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim();
// Hanya nama yang sama yang dipilih otomatis. Yang mirip disebutkan saja: salah pilih berarti gaji masuk ke rekening orang lain
export function cocokkan(nama, karyawan) {
  const sama = karyawan.filter((k) => rapi(k.nama) === rapi(nama));
  if (sama.length === 1) return { id: sama[0].id };
  const mirip = karyawan.filter((k) => rapi(k.nama).startsWith(`${rapi(nama)} `) || rapi(nama).startsWith(`${rapi(k.nama)} `));
  return { id: '', mirip: mirip.map((k) => k.nama).join(' atau ') };
}
