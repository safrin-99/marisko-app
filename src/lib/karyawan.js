// Pengelompokan karyawan: jabatan, tetap/kontrak, dan yang sudah keluar. Tanpa database, supaya bisa diuji.
import { cocokCari } from './cari.js';

export const STATUS_KERJA = [{ value: 'TETAP', label: 'Tetap' }, { value: 'KONTRAK', label: 'Kontrak' }];
export const labelStatus = (s) => STATUS_KERJA.find((x) => x.value === s)?.label || 'Belum ditentukan';

// Jabatan yang sejenis disaring bersama (ADMIN H1, ADMIN CRM, ... = Admin). Jabatan lain berdiri sendiri.
const KELOMPOK = [['Marketing', /MARKETING/], ['CS', /COUNTER SALES|\bCS\b/], ['Admin', /ADMIN|KASIR/], ['Kepala', /KEPALA/]];
export const kelompokJabatan = (jabatan) => { const j = (jabatan || '').trim().toUpperCase(); return KELOMPOK.find(([, pola]) => pola.test(j))?.[0] || j || '-'; };

// Isi dropdown saringan, hanya kelompok yang ada orangnya
export function opsiJabatan(orang) {
  const jumlah = {};
  for (const o of orang) { const k = kelompokJabatan(o.jabatan); jumlah[k] = (jumlah[k] || 0) + 1; }
  const urut = (k) => { const i = KELOMPOK.findIndex(([nama]) => nama === k); return i < 0 ? KELOMPOK.length : i; };
  return [{ value: '', label: 'Semua jabatan' }, ...Object.keys(jumlah).sort((a, b) => urut(a) - urut(b) || a.localeCompare(b)).map((k) => ({ value: k, label: `${k} (${jumlah[k]})` }))];
}

export const hariIni = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD menurut jam perangkat
// Tanggal keluar = hari kerja terakhir, jadi pada tanggal itu masih aktif
export const sudahKeluar = (k, tanggal) => Boolean(k.tanggal_keluar) && k.tanggal_keluar < tanggal;

// Tabel terpisah untuk Data Karyawan dan Master Gaji. Yang belum ditentukan di atas, supaya segera dilengkapi.
// Di sini yang hari terakhirnya hari ini langsung pindah ke Tidak Aktif, supaya terlihat begitu ditandai keluar.
export function bagiKaryawan(orang, tanggal) {
  const pindah = (k) => Boolean(k.tanggal_keluar) && k.tanggal_keluar <= tanggal, aktif = orang.filter((k) => !pindah(k));
  return {
    aktif,
    kelompok: [
      { kunci: 'BELUM', judul: 'Belum Ditentukan', orang: aktif.filter((k) => !k.status_kerja) },
      { kunci: 'TETAP', judul: 'Karyawan Tetap', orang: aktif.filter((k) => k.status_kerja === 'TETAP') },
      { kunci: 'KONTRAK', judul: 'Karyawan Kontrak', orang: aktif.filter((k) => k.status_kerja === 'KONTRAK') },
    ],
    keluar: orang.filter(pindah).sort((a, b) => b.tanggal_keluar.localeCompare(a.tanggal_keluar)),
  };
}

// Saringan di atas tabel: kata di nama/jabatan dan kelompok jabatan
export const SARING_KOSONG = { cari: '', jabatan: '' };
export const cocokSaring = (saring, o) => cocokCari(saring.cari, o.nama, o.jabatan) && (!saring.jabatan || kelompokJabatan(o.jabatan) === saring.jabatan);
export const sedangMenyaring = (saring) => Boolean(saring.cari.trim() || saring.jabatan);
