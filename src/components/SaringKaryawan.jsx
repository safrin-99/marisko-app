import React from 'react';
import KolomCari from './KolomCari';
import PilihanDropdown from './PilihanDropdown';
import { opsiJabatan } from '../lib/karyawan';

// Saringan daftar karyawan: nama dan kelompok jabatan. orang = semua yang bisa tampil, untuk isi dan jumlah di pilihan
export default function SaringKaryawan({ saring, onChange, orang }) {
  const opsi = opsiJabatan(orang);
  // Kelompok yang sedang dipilih bisa hilang setelah ganti bulan: tetap ditulis supaya jelas kenapa daftarnya kosong
  if (!opsi.some((o) => o.value === saring.jabatan)) opsi.push({ value: saring.jabatan, label: `${saring.jabatan} (0)` });
  return (
    <div className="flex gap-2 w-full sm:w-auto">
      <KolomCari value={saring.cari} onChange={(cari) => onChange({ ...saring, cari })} placeholder="Cari nama / jabatan..." label="Cari karyawan" className="flex-1 min-w-0 sm:flex-none sm:w-64" />
      <PilihanDropdown ukuran="filter" bisaDihapus label="Saring jabatan" value={saring.jabatan} onChange={(jabatan) => onChange({ ...saring, jabatan })} options={opsi} className="w-40 shrink-0 sm:w-52" />
    </div>
  );
}
