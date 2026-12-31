import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

// SAKTI: Notifikasi di lonceng.
//   ADMIN      : pekerjaan yang menunggu — berkas Induk yang antri dicetak & permohonan cuti yang belum diputuskan.
//                Yang sudah ditangani otomatis hilang. Berkas POS tidak ikut karena POS mencetak antreannya sendiri.
//   Akun lain  : kabar miliknya sendiri — berkasnya selesai/dibatalkan, cutinya disetujui/ditolak, slip gajinya siap (30 hari terakhir).
//                Disaring di database oleh fungsi notifikasi_saya() (SQL 17), bukan di sini.
const JEDA_PERIKSA = 45 * 1000;
const MAKS_PER_JENIS = 10;

// Waktu (ms) notifikasi terbaru yang sudah dilihat, disimpan per perangkat dan per akun
const bacaDilihat = (kunci) => Number(localStorage.getItem(kunci)) || 0;
const tanggal = (t) => (t ? t.split('-').reverse().join('/') : '-');
const rentang = (mulai, selesai) => (mulai === selesai ? tanggal(mulai) : `${tanggal(mulai)} s/d ${tanggal(selesai)}`);

const ambilUntukAdmin = async () => {
  const [berkas, cuti] = await Promise.all([
    supabase.from('antrean_cetak').select('id, nomor_antrean, nama_pengirim_snapshot, nama_kategori_snapshot, waktu_masuk')
      .eq('status', 'ANTRI').eq('pos', 'INDUK').order('waktu_masuk', { ascending: false }).limit(MAKS_PER_JENIS),
    supabase.from('cuti_history').select('noCuti, namaPegawai, tglMulai, tglSelesai, created_at')
      .eq('status', 'DIPROSES').order('created_at', { ascending: false }).limit(MAKS_PER_JENIS),
  ]);
  if (berkas.error || cuti.error) throw berkas.error || cuti.error;
  return [
    ...berkas.data.map((r) => {
      const nama = (r.nama_pengirim_snapshot || 'Tanpa nama').toUpperCase();
      const ringkas = `Berkas #${r.nomor_antrean} ${r.nama_kategori_snapshot || ''}`.trim();
      return { id: `berkas-${r.id}`, jenis: 'berkas', utama: nama, ringkas, judul: 'Berkas baru untuk dicetak', isi: `${nama}, ${ringkas}`, waktu: Date.parse(r.waktu_masuk), tujuan: '/print/antrean' };
    }),
    ...cuti.data.map((r) => {
      const nama = (r.namaPegawai || 'Tanpa nama').toUpperCase();
      const ringkas = `Cuti ${rentang(r.tglMulai, r.tglSelesai)}`;
      // diamDi: di halaman Cuti, admin sedang memasukkan permohonan itu sendiri, jadi cukup angka di lonceng
      return { id: `cuti-${r.noCuti}`, jenis: 'cuti', utama: nama, ringkas, judul: 'Cuti menunggu keputusan', isi: `${nama}, ${ringkas}`, waktu: Date.parse(r.created_at), tujuan: `/cuti?action=${encodeURIComponent(r.noCuti)}`, diamDi: '/cuti' };
    }),
  ].sort((a, b) => b.waktu - a.waktu);
};

const JUDUL_KABAR = { SELESAI: 'Berkas selesai dicetak', BATAL: 'Berkas dibatalkan', DISETUJUI: 'Cuti disetujui', DITOLAK: 'Cuti ditolak', SIAP: 'Slip gaji sudah bisa dilihat' };
const namaBulan = (t) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const ambilUntukAkun = async (peran) => {
  const { data, error } = await supabase.rpc('notifikasi_saya');
  if (error) throw error;
  return data.map((r) => {
    const adalahBerkas = r.jenis === 'berkas', adalahSlip = r.jenis === 'slip';
    const ringkas = adalahBerkas ? `#${r.nomor} ${r.kategori || ''}`.trim() : adalahSlip ? `Slip gaji ${namaBulan(r.tgl_mulai)}` : `${r.nama}, ${rentang(r.tgl_mulai, r.tgl_selesai)}`;
    const judul = JUDUL_KABAR[r.status];
    // Halaman Cuti hanya terbuka untuk KARYAWAN; akun lain cukup membaca kabarnya
    const tujuan = adalahBerkas ? '/print/antrean' : adalahSlip ? '/saya/slip' : peran === 'KARYAWAN' ? '/cuti' : null;
    return { id: `${r.id}-${r.status}`, jenis: r.jenis, utama: judul, ringkas, judul, isi: ringkas, waktu: Date.parse(r.waktu), tujuan };
  });
};

const ambilKunci = async (peran) => {
  if (peran === 'ADMIN') return 'notifAdminDilihat';
  const { data } = await supabase.auth.getSession();
  return `notifDilihat-${data?.session?.user?.id || ''}`;
};

export function useNotifikasi(peran) {
  const [daftar, setDaftar] = useState(null); // null = belum pernah termuat
  const [gagal, setGagal] = useState(false);
  const [dilihat, setDilihat] = useState(0);
  const [masuk, setMasuk] = useState(null); // notifikasi yang baru tiba saat aplikasi terbuka: { item, lainnya }
  const dikenal = useRef(null); // id yang sudah pernah termuat; null sebelum pemuatan pertama
  const permintaan = useRef(0);
  const kunci = useRef('');

  const periksa = useCallback(async () => {
    const ke = ++permintaan.current;
    try {
      const [kunciAkun, baru] = await Promise.all([ambilKunci(peran), peran === 'ADMIN' ? ambilUntukAdmin() : ambilUntukAkun(peran)]);
      if (ke !== permintaan.current) return; // jawaban lama tidak menimpa yang lebih baru
      // Pemuatan pertama hanya mengisi angka di lonceng; yang datang sesudahnya dimunculkan
      const tiba = dikenal.current ? baru.filter((n) => !dikenal.current.has(n.id)) : [];
      dikenal.current = new Set([...(dikenal.current || []), ...baru.map((n) => n.id)]);
      kunci.current = kunciAkun;
      setDilihat(bacaDilihat(kunciAkun));
      setDaftar(baru);
      setGagal(false);
      if (tiba.length > 0) setMasuk({ item: tiba[0], lainnya: tiba.length - 1 });
    } catch {
      if (ke === permintaan.current) setGagal(true);
    }
  }, [peran]);

  useEffect(() => {
    if (!peran) return undefined;
    const saatTerlihat = () => { if (document.visibilityState === 'visible') periksa(); };
    const awal = setTimeout(periksa, 0);
    const pewaktu = setInterval(saatTerlihat, JEDA_PERIKSA);
    document.addEventListener('visibilitychange', saatTerlihat);
    window.addEventListener('online', periksa);
    // Siaran langsung bila tabelnya terdaftar di Supabase Realtime; bila tidak, pemeriksaan berkala di atas tetap berjalan.
    // Saluran dipisah agar satu tabel yang belum terdaftar tidak mematikan yang lain.
    const saluran = ['antrean_cetak', 'cuti_history'].map((table) => supabase
      .channel(`notif-${table}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, () => periksa())
      .subscribe());
    return () => {
      clearTimeout(awal);
      clearInterval(pewaktu);
      document.removeEventListener('visibilitychange', saatTerlihat);
      window.removeEventListener('online', periksa);
      saluran.forEach((s) => supabase.removeChannel(s));
    };
  }, [peran, periksa]);

  const tandaiDilihat = useCallback(() => {
    if (!daftar) return;
    const terbaru = Math.max(dilihat, ...daftar.map((n) => n.waktu));
    localStorage.setItem(kunci.current, String(terbaru));
    setDilihat(terbaru);
  }, [daftar, dilihat]);
  const tutupMasuk = useCallback(() => setMasuk(null), []);

  return {
    daftar, gagal, dilihat, masuk, tutupMasuk, periksa, tandaiDilihat,
    jumlahBaru: (daftar || []).filter((n) => n.waktu > dilihat).length,
  };
}
