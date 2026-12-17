// =====================================================================
// SAKTI: Form data pengajuan leasing yang ikut TERCETAK bersama susunan KTP
// (meniru dokumen Word dealer: label Leasing/CMO & Sales di samping kartu,
// tipe motor + tabel OTR/STOR/GROOS/TENOR/ANGSURAN/NO HP di bawah kartu).
//
//   KTP Susunan 3           -> 1 KTP diulang 3×, data LENGKAP
//   KTP Susunan 4           -> 1 KTP diulang 4×, data RINGKAS (motor + NO HP)
//   Pemohon dan STNK (ADIRA)-> KTP STNK di kartu 1,2,4 + KTP Pemohon di kartu 3, data LENGKAP
// Murni (tanpa DOM) agar bisa diuji unit; dipakai halaman Kirim Berkas & pembuat PDF.
//   Suami Istri             -> tanpa form; 2 foto berlabel (KTP Suami di atas, KTP Istri di bawah)
// =====================================================================

export const KOLOM_FORM = [
  { kunci: 'leasing', label: 'Leasing / CMO', contoh: 'ADIRA/RIKO', jenis: 'teks' },
  { kunci: 'sales', label: 'Nama Sales', contoh: 'WIDYA', jenis: 'teks' },
  { kunci: 'motor', label: 'Tipe Motor / Warna', contoh: 'BEAT SPORTY CBS / BLACK', jenis: 'teks', wajib: true, lebar: true },
  { kunci: 'otr', label: 'OTR', contoh: '21.507.000', jenis: 'rupiah', lengkapSaja: true },
  { kunci: 'stor', label: 'STOR', contoh: '500.000', jenis: 'rupiah', lengkapSaja: true },
  { kunci: 'groos', label: 'GROOS', contoh: '2.200.000', jenis: 'rupiah', lengkapSaja: true },
  { kunci: 'tenor', label: 'TENOR', contoh: '36', jenis: 'angka', lengkapSaja: true, satuan: 'bulan' },
  { kunci: 'angsuran', label: 'ANGSURAN', contoh: '949.000', jenis: 'rupiah', lengkapSaja: true },
  { kunci: 'no_hp', label: 'NO HP', contoh: '08xxxxxxxxxx', jenis: 'hp', wajib: true },
];

// Kolom yang tercetak sebagai LABEL/JUDUL (bukan baris tabel)
const BUKAN_BARIS = ['leasing', 'sales', 'motor'];

// foto = label tiap foto sesuai urutan unggah (jumlahnya = jumlah foto yang dibutuhkan)
export const SUSUNAN_FORM = {
  layout_ktp_3: { form: 'lengkap', ulang: 3, foto: ['KTP'] },
  layout_ktp_4: { form: 'ringkas', ulang: 4, foto: ['KTP'] },
  layout_pemohon_stnk: { form: 'lengkap', foto: ['KTP Pemohon', 'KTP STNK/BPKB'] },
  layout_suami_istri: { form: null, foto: ['KTP Suami', 'KTP Istri'] }, // tanpa form, hanya 2 foto berlabel
};

export const infoSusunan = (kodeLayout) => SUSUNAN_FORM[kodeLayout] || null;

export function kolomUntuk(kodeLayout) {
  const info = infoSusunan(kodeLayout);
  if (!info || !info.form) return [];
  return KOLOM_FORM.filter((k) => info.form === 'lengkap' || !k.lengkapSaja);
}

export const hanyaAngka = (s) => String(s ?? '').replace(/\D/g, '');

// 21507000 -> "21.507.000" (pemisah ribuan titik, seperti di dokumen dealer)
export function formatRibuan(s) {
  const d = hanyaAngka(s).replace(/^0+(?=\d)/, '');
  return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
}

// Rapikan satu nilai sesuai jenis kolom (dipakai saat mengetik & sebelum disimpan)
export function rapikanNilai(kolom, nilai) {
  const v = String(nilai ?? '').trim();
  if (kolom.jenis === 'rupiah') return formatRibuan(v);
  if (kolom.jenis === 'angka') return hanyaAngka(v).replace(/^0+(?=\d)/, '');
  if (kolom.jenis === 'hp') return v.replace(/[^\d+]/g, '');
  return v.replace(/\s+/g, ' ').toUpperCase();
}

// Nilai bersih yang disimpan ke antrean_cetak.data_form (kosong = tidak disimpan). null bila jenis tanpa form.
export function bersihkanForm(kodeLayout, nilai) {
  const kolom = kolomUntuk(kodeLayout);
  if (kolom.length === 0) return null;
  const hasil = {};
  kolom.forEach((k) => {
    const v = rapikanNilai(k, nilai?.[k.kunci]);
    if (v) hasil[k.kunci] = v.slice(0, 80);
  });
  return hasil;
}

// Pesan galat (Bahasa Indonesia) atau null bila sudah lengkap
export function periksaForm(kodeLayout, nilai) {
  const bersih = bersihkanForm(kodeLayout, nilai);
  if (!bersih) return null;
  const kurang = kolomUntuk(kodeLayout).filter((k) => k.wajib && !bersih[k.kunci]).map((k) => k.label);
  if (kurang.length) return `Lengkapi dulu: ${kurang.join(', ')}.`;
  if (bersih.no_hp && hanyaAngka(bersih.no_hp).length < 9) return 'NO HP terlalu pendek. Periksa kembali.';
  return null;
}

// Baris tabel yang dicetak di bawah kartu: [[label, nilai], ...] sesuai urutan, hanya yang terisi
export function barisCetak(kodeLayout, data) {
  return kolomUntuk(kodeLayout)
    .filter((k) => !BUKAN_BARIS.includes(k.kunci) && data?.[k.kunci])
    .map((k) => [k.label, String(data[k.kunci])]);
}
