import { supabase } from './supabase';

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const labelBulan = (bulan) => { const [t, b] = bulan.split('-'); return `${NAMA_BULAN[Number(b) - 1]} ${t}`; };
export const labelTanggal = (tanggal) => new Date(`${tanggal}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const geserBulan = (bulan, langkah) => { const [t, b] = bulan.split('-').map(Number); return new Date(Date.UTC(t, b - 1 + langkah, 1)).toISOString().slice(0, 7); };

// Bulan yang dipilih diingat selama tab terbuka, supaya sama di semua halaman Payroll
export const bulanTersimpan = () => {
  const b = sessionStorage.getItem('payrollBulan');
  if (/^\d{4}-\d{2}$/.test(b || '')) return b;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const simpanBulan = (bulan) => sessionStorage.setItem('payrollBulan', bulan);

// SAKTI: Supabase membatasi 1.000 baris per permintaan; absen sebulan bisa lebih, jadi diambil sampai habis.
export async function ambilSemua(buatQuery) {
  const semua = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await buatQuery().range(dari, dari + 999);
    if (error) throw error;
    semua.push(...data);
    if (data.length < 1000) return semua;
  }
}

export const pesanGagal = (error, cadangan) => {
  if (!navigator.onLine) return 'Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.';
  if (error?.code === '23505') return 'Ada nama karyawan yang sudah terdaftar. Pilih nama yang sudah ada, jangan ditambah sebagai karyawan baru.';
  return cadangan;
};

export const muatKaryawan = () => ambilSemua(() => supabase.from('karyawan').select('id, nama, jabatan').order('nama').order('id'));
