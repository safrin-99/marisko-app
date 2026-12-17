import { supabase } from './supabase';

// SAKTI: Klien untuk Penjaga Berkas (Cloudflare Worker di depan bucket R2 privat "marisko-berkas").
// Browser tidak pernah menyentuh R2 langsung. Setiap panggilan membawa token login pengguna; Worker
// menanyakan izin ke Supabase (RLS) sebelum menyimpan/menyajikan berkas. Alamat ini publik (bukan rahasia).
export const BERKAS_URL = 'https://marisko-berkas-gateway.bountyhub99.workers.dev';

const ambilToken = async () => {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) throw new Error('Sesi login berakhir. Silakan login kembali.');
  return token;
};

// Pesan galat dari Worker (JSON {error}) dijadikan Error agar bisa ditampilkan apa adanya
const periksa = async (res) => {
  if (res.ok) return res;
  let pesan = `Gagal (${res.status})`;
  try { pesan = (await res.json()).error || pesan; } catch { /* bukan JSON */ }
  throw new Error(pesan);
};

// Simpan satu foto ke antrean; mengembalikan kunci objek (storage_path)
export async function unggahBerkas(antreanId, urutan, blob) {
  const token = await ambilToken();
  const res = await periksa(await fetch(`${BERKAS_URL}/upload?antrean=${encodeURIComponent(antreanId)}&urutan=${urutan}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': blob.type || 'image/jpeg' },
    body: blob,
  }));
  return (await res.json()).storage_path;
}

// Ambil isi berkas (Blob) untuk dicetak; hanya berhasil bila RLS mengizinkan
export async function ambilBerkas(key) {
  const token = await ambilToken();
  const res = await periksa(await fetch(`${BERKAS_URL}/file?key=${encodeURIComponent(key)}`, {
    headers: { Authorization: `Bearer ${token}` },
  }));
  return res.blob();
}

export async function hapusBerkas(key) {
  const token = await ambilToken();
  await periksa(await fetch(`${BERKAS_URL}/file?key=${encodeURIComponent(key)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  }));
}
