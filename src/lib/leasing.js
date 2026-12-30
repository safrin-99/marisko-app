import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

// SAKTI: `kode` adalah nilai yang tersimpan di BASTK dan Data SPA, jadi tidak pernah diubah. Yang boleh berganti hanya nama tampilnya:
//   nama = Input & Data SPA, singkat = laporan, nama_bastk = surat BASTK (nama resmi perusahaan).
// Daftar di bawah dipakai selama tabel `leasing` belum terbaca, supaya BASTK tetap bisa dibuat saat koneksi buruk.
const BAWAAN = [
  { kode: 'CASH', nama: 'CASH (MARISKO PERKASA)', singkat: 'CASH', nama_bastk: 'CASH (MARISKO PERKASA)', aktif: true },
  { kode: 'ADIRA', nama: 'PT. ADIRA MULTI FINANCE', singkat: 'ADMF', nama_bastk: 'PT. ADIRA MULTI FINANCE', aktif: true },
  { kode: 'FIF', nama: 'PT. FEDERAL INTERNATIONAL FINANCE', singkat: 'FIF', nama_bastk: 'PT. FEDERAL INTERNATIONAL FINANCE', aktif: true },
  { kode: 'MANDALA', nama: 'ADIRA DH MANDALA', singkat: 'ADIRA DH MANDALA', nama_bastk: 'PT. 1204 ADIRA SYARIEF MANSYUR', aktif: true },
];
let terakhir = BAWAAN;

export function useLeasing() {
  const [daftar, setDaftar] = useState(terakhir);
  const [gagal, setGagal] = useState(false);
  const muatUlang = useCallback(async () => {
    const { data, error } = await supabase.from('leasing').select('kode, nama, singkat, nama_bastk, aktif').order('urutan').order('kode');
    setGagal(Boolean(error || !data?.length));
    if (!error && data?.length) { terakhir = data; setDaftar(data); }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- hasil baru dipasang setelah server menjawab
  useEffect(() => { muatUlang(); }, [muatUlang]);

  // Kode lama dari Excel yang tidak ada di daftar (mis. MMF) tampil apa adanya
  const sebut = (kode, kolom = 'nama') => daftar.find((l) => l.kode === kode)?.[kolom] || kode || '-';
  // terpakai: kode yang sedang terisi, supaya tetap terlihat walau leasingnya sudah disembunyikan
  const opsi = (kolom = 'nama', terpakai = '') => daftar.filter((l) => l.aktif || l.kode === terpakai).map((l) => ({ value: l.kode, label: l[kolom] }));
  return { daftar, gagal, muatUlang, sebut, opsi };
}
