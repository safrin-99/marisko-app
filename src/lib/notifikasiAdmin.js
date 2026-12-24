import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

// SAKTI: Notifikasi khusus ADMIN — pekerjaan yang menunggu ditangani: berkas Induk yang antri dicetak dan
// permohonan cuti yang belum diputuskan. Yang sudah dicetak/diputuskan otomatis hilang dari daftar.
// Tidak ada tabel baru: isinya dibaca dari antrean_cetak & cuti_history (tetap dibatasi aturan akses database).
// Berkas POS tidak ikut karena POS mencetak antreannya sendiri.
const KUNCI_DILIHAT = 'notifAdminDilihat'; // waktu (ms) notifikasi terbaru yang sudah dilihat di perangkat ini
const JEDA_PERIKSA = 45 * 1000;
const MAKS_PER_JENIS = 10;

const bacaDilihat = () => Number(localStorage.getItem(KUNCI_DILIHAT)) || 0;
const tanggal = (t) => (t ? t.split('-').reverse().join('/') : '-');

const ambilNotifikasi = async () => {
  const [berkas, cuti] = await Promise.all([
    supabase.from('antrean_cetak').select('id, nomor_antrean, nama_pengirim_snapshot, nama_kategori_snapshot, waktu_masuk')
      .eq('status', 'ANTRI').eq('pos', 'INDUK').order('waktu_masuk', { ascending: false }).limit(MAKS_PER_JENIS),
    supabase.from('cuti_history').select('noCuti, namaPegawai, tglMulai, tglSelesai, created_at')
      .eq('status', 'DIPROSES').order('created_at', { ascending: false }).limit(MAKS_PER_JENIS),
  ]);
  if (berkas.error || cuti.error) throw berkas.error || cuti.error;
  return [
    ...berkas.data.map((r) => ({
      id: `berkas-${r.id}`, jenis: 'berkas', judul: 'Berkas baru untuk dicetak', nama: r.nama_pengirim_snapshot || 'Tanpa nama',
      ringkas: `Berkas #${r.nomor_antrean} ${r.nama_kategori_snapshot || ''}`.trim(), waktu: Date.parse(r.waktu_masuk), tujuan: '/print/antrean',
    })),
    ...cuti.data.map((r) => ({
      id: `cuti-${r.noCuti}`, jenis: 'cuti', judul: 'Cuti menunggu keputusan', nama: r.namaPegawai || 'Tanpa nama',
      ringkas: `Cuti ${r.tglMulai === r.tglSelesai ? tanggal(r.tglMulai) : `${tanggal(r.tglMulai)} s/d ${tanggal(r.tglSelesai)}`}`,
      waktu: Date.parse(r.created_at), tujuan: `/cuti?action=${encodeURIComponent(r.noCuti)}`,
    })),
  ].sort((a, b) => b.waktu - a.waktu);
};

export function useNotifikasiAdmin(aktif) {
  const [daftar, setDaftar] = useState(null); // null = belum pernah termuat
  const [gagal, setGagal] = useState(false);
  const [dilihat, setDilihat] = useState(bacaDilihat);
  const [masuk, setMasuk] = useState(null); // notifikasi yang baru tiba saat aplikasi terbuka: { item, lainnya }
  const dikenal = useRef(null); // id yang sudah pernah termuat; null sebelum pemuatan pertama
  const permintaan = useRef(0);

  const periksa = useCallback(async () => {
    const ke = ++permintaan.current;
    try {
      const baru = await ambilNotifikasi();
      if (ke !== permintaan.current) return; // jawaban lama tidak menimpa yang lebih baru
      // Pemuatan pertama hanya mengisi angka di lonceng; yang datang sesudahnya dimunculkan
      const tiba = dikenal.current ? baru.filter((n) => !dikenal.current.has(n.id)) : [];
      dikenal.current = new Set([...(dikenal.current || []), ...baru.map((n) => n.id)]);
      setDaftar(baru);
      setGagal(false);
      if (tiba.length > 0) setMasuk({ item: tiba[0], lainnya: tiba.length - 1 });
    } catch {
      if (ke === permintaan.current) setGagal(true);
    }
  }, []);

  useEffect(() => {
    if (!aktif) return undefined;
    const saatTerlihat = () => { if (document.visibilityState === 'visible') periksa(); };
    const awal = setTimeout(periksa, 0);
    const pewaktu = setInterval(saatTerlihat, JEDA_PERIKSA);
    document.addEventListener('visibilitychange', saatTerlihat);
    window.addEventListener('online', periksa);
    // Siaran langsung bila tabelnya terdaftar di Supabase Realtime; bila tidak, pemeriksaan berkala di atas tetap berjalan.
    // Saluran dipisah agar satu tabel yang belum terdaftar tidak mematikan yang lain.
    const saluran = ['antrean_cetak', 'cuti_history'].map((table) => supabase
      .channel(`notif-admin-${table}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, () => periksa())
      .subscribe());
    return () => {
      clearTimeout(awal);
      clearInterval(pewaktu);
      document.removeEventListener('visibilitychange', saatTerlihat);
      window.removeEventListener('online', periksa);
      saluran.forEach((s) => supabase.removeChannel(s));
    };
  }, [aktif, periksa]);

  const tandaiDilihat = useCallback(() => {
    const terbaru = Math.max(dilihat, ...(daftar || []).map((n) => n.waktu));
    localStorage.setItem(KUNCI_DILIHAT, String(terbaru));
    setDilihat(terbaru);
  }, [daftar, dilihat]);
  const tutupMasuk = useCallback(() => setMasuk(null), []);

  return {
    daftar, gagal, dilihat, masuk, tutupMasuk, periksa, tandaiDilihat,
    jumlahBaru: (daftar || []).filter((n) => n.waktu > dilihat).length,
  };
}
