import { supabase } from './supabase';

// Nama & role diambil dari tabel profiles (bukan dari input pengguna), lalu disalin ke localStorage
// agar halaman lama (Layout, Dashboard, Cuti) tetap bisa membacanya. Hak akses sebenarnya dijaga RLS di database.
export async function loadProfile(userId) {
  const { data, error } = await supabase.from('profiles').select('nama, role').eq('id', userId).single();
  if (error || !data) return null;

  localStorage.setItem('adminName', data.nama);
  localStorage.setItem('adminRole', data.role);
  // Koordinator tetap berperan MARKETING atau CS; yang membedakannya jabatan di Data Karyawan (SQL 33)
  if (data.role === 'MARKETING' || data.role === 'CS') {
    const { data: pantau, error: gagal } = await supabase.rpc('pantauan_saya');
    if (!gagal) localStorage.setItem('adminPantau', pantau?.length ? 'YA' : '');
  } else localStorage.setItem('adminPantau', data.role === 'KEPALA POS' ? 'YA' : '');
  return data;
}

// Akun yang SEBENARNYA login di browser ini (dari sesi + tabel profiles, bukan localStorage yang bisa ditimpa tab lain)
export async function ambilAkunAktif() {
  const { data } = await supabase.auth.getSession();
  const user = data?.session?.user;
  if (!user) return null;
  const { data: profil, error } = await supabase.from('profiles').select('nama, role').eq('id', user.id).single();
  if (error || !profil) return null;
  return { id: user.id, email: user.email || '', nama: profil.nama || '', role: profil.role || '' };
}

export function clearLocalLogin() {
  localStorage.removeItem('isLoggedIn');
  localStorage.removeItem('adminName');
  localStorage.removeItem('adminRole');
  localStorage.removeItem('adminPantau');
}

// SAKTI: scope 'local' agar perangkat lain yang memakai akun yang sama tidak ikut ter-logout
export async function signOutLocal() {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  // Bila server tidak terjangkau, Supabase tidak menghapus sesi lokal; hapus manual agar tetap keluar
  if (error) {
    Object.keys(localStorage)
      .filter((key) => key.startsWith('sb-') && key.endsWith('-auth-token'))
      .forEach((key) => localStorage.removeItem(key));
  }
  clearLocalLogin();
}

// SAKTI: Akun Marketing dan CS masuk dengan nama pengguna, mis. "budi". Di database disimpan sebagai budi@marisko.internal (SQL 32).
export const emailMasuk = (teks) => { const t = teks.trim(); return t.includes('@') ? t : `${t.toLowerCase().replace(/\s+/g, '')}@marisko.internal`; };

// Mengganti kata sandi akun yang sedang login. Hasil: teks kesalahan, atau kosong bila berhasil
export async function gantiSandi(lama, baru) {
  const { error } = await supabase.rpc('ganti_sandi_saya', { p_lama: lama, p_baru: baru });
  if (error) {
    if (!navigator.onLine) return 'Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.';
    if (error.message?.includes('SANDI_LAMA_SALAH')) return 'Kata sandi lama salah.';
    if (error.message?.includes('SANDI_SAMA')) return 'Kata sandi baru harus berbeda dari yang lama.';
    if (error.message?.includes('Kata sandi')) return `${error.message}.`;
    return 'Kata sandi belum berubah. Coba lagi.';
  }
  await supabase.auth.refreshSession(); // penanda wajib ganti sandi ikut diperbarui
  return '';
}
