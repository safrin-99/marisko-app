// Perhitungan gaji bulanan. Semua fungsi di sini murni (tanpa database) supaya bisa diuji: npm test
export const TARIF_LEMBUR = 20000; // rupiah per jam
export const JATAH_CUTI = 12; // hari per tahun
const HARI_CUTI_DIBAYAR = 30; // sisa cuti dibayar gaji / 30 per hari

// Urutan dan nama kolom sama dengan slip gaji Excel Desember 2026 milik dealer. `sumber`: angkanya otomatis; isian admin menimpanya.
export const PENERIMAAN = [
  { kunci: 'gaji_pokok', label: 'Gaji Pokok', sumber: 'Master Gaji' },
  { kunci: 'lembur', label: 'Gaji Lembur', sumber: 'Lembur', terkunci: true },
  { kunci: 'insentif_stnk', label: 'Gaji Pendaftaran STNK' },
  { kunci: 'insentif_penjualan', label: 'Gaji Penjualan Unit', sumber: 'menu Insentif' },
  { kunci: 'uang_canvasing', label: 'Uang Canvasing Pengganti Mkt', sumber: 'menu Marketing' },
  { kunci: 'bonus_makeup', label: 'Gaji Make Up / Sepatu CS & Mkt' },
  { kunci: 'reward_kehadiran', label: 'Gaji Kehadiran Mkt', sumber: 'menu Marketing' },
  { kunci: 'sisa_cuti', label: 'Gaji Sisa Cuti', sumber: 'Rekap Cuti', terkunci: true },
  { kunci: 'terima_lain', label: 'Gaji Lain-lain' },
];
export const POTONGAN = [
  { kunci: 'cashbon', label: 'Cashbon Opa' },
  { kunci: 'pot_bpjs', label: 'Potongan BPJS', sumber: 'Master Gaji' },
  { kunci: 'pot_pph21', label: 'Potongan PPh 21' },
  { kunci: 'pot_lain', label: 'Potongan Lain-lain', sumber: 'menu Marketing (potongan canvasing)' },
  { kunci: 'pot_izin', label: 'Potongan Izin', sumber: 'Rekap Absen' },
  { kunci: 'pot_alpa', label: 'Potongan Alpa', sumber: 'Rekap Absen' },
  { kunci: 'pot_telat', label: 'Potongan Terlambat', sumber: 'Rekap Absen' },
];
export const KOLOM_ISIAN = [...PENERIMAAN, ...POTONGAN].filter((k) => !k.terkunci);

const menit = (jam) => { const [j, m] = jam.split(':').map(Number); return j * 60 + m; };
// Selesai lebih awal dari mulai = lewat tengah malam
export const menitLembur = (mulai, selesai) => (menit(selesai) - menit(mulai) + 1440) % 1440;
export const upahLembur = ({ mulai, selesai, tarif }) => Math.round((menitLembur(mulai, selesai) * tarif) / 60);
export const labelDurasi = (m) => [m >= 60 && `${Math.floor(m / 60)} jam`, m % 60 && `${m % 60} menit`].filter(Boolean).join(' ') || '0 jam';

// otomatis & isian: { kunci kolom: angka }. Isian kosong (null) = pakai angka otomatis; isian 0 = benar-benar nol.
export function hitungGaji(otomatis, isian = {}) {
  const angka = Object.fromEntries([...PENERIMAAN, ...POTONGAN].map(({ kunci, terkunci }) => [kunci, (terkunci ? null : isian[kunci]) ?? otomatis[kunci] ?? 0]));
  const jumlah = (kolom) => kolom.reduce((t, { kunci }) => t + angka[kunci], 0);
  const terima = jumlah(PENERIMAAN), potong = jumlah(POTONGAN);
  return { ...angka, terima, potong, bersih: terima - potong };
}

// Mulai atau berhenti kerja di tengah bulan: gaji pokok dibayar per hari kalender selama bekerja. Tanggal keluar = hari kerja terakhir, ikut dibayar.
export function gajiSejakMasuk(gaji, tanggal, masuk, keluar) {
  const hari = tanggal.filter((t) => !(t < masuk) && !(keluar && t > keluar)).length;
  return { gaji: Math.round((gaji * hari) / tanggal.length), hari, sebulan: tanggal.length };
}

export const sisaCuti = ({ jatah, dipakai, gaji }) => {
  const sisa = jatah - dipakai;
  return { sisa, dibayar: Math.round((gaji / HARI_CUTI_DIBAYAR) * Math.max(sisa, 0)) };
};
