import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

// SAKTI: Riwayat dokumen diambil per halaman dari server (bukan 100 baris terbaru), supaya data
// berbulan-bulan lalu tetap bisa dibuka dan dicari, serta Excel/rekap bisa memuat seluruh data.
export const PER_HALAMAN = 50;
const UKURAN_UNDUH = 1000; // batas baris per permintaan di Supabase

// Tanda baca yang mengganggu filter "or" dibuang dari kata kunci
export const bersihkanKunci = (kata) => (kata || '').replace(/[,()%*\\"]/g, ' ').trim();

// Pencarian teks di beberapa kolom + filter rentang tanggal, dijalankan di server
export function terapkanFilter(query, { kolomCari = [], kunci = '', kolomTanggal = '', dari = '', sampai = '' }) {
  let q = query;
  if (kolomTanggal && dari) q = q.gte(kolomTanggal, dari);
  if (kolomTanggal && sampai) q = q.lte(kolomTanggal, sampai);
  const k = bersihkanKunci(kunci);
  if (k && kolomCari.length) q = q.or(kolomCari.map((kol) => `${kol}.ilike.%${k}%`).join(','));
  return q;
}

// Ambil SEMUA baris yang cocok (untuk Excel / rekap), per 1.000 baris. buatQuery harus mengembalikan query baru tiap dipanggil
export async function ambilSemuaBaris(buatQuery) {
  const semua = [];
  for (let dari = 0; ; dari += UKURAN_UNDUH) {
    const { data, error } = await buatQuery().range(dari, dari + UKURAN_UNDUH - 1);
    if (error) throw error;
    semua.push(...(data || []));
    if (!data || data.length < UKURAN_UNDUH) return semua;
  }
}

// Riwayat satu tabel per halaman: pencarian (debounce), filter tanggal, dan pembeda (mis. kategori) diproses di server.
//   tabel, kolomCari, kolomTanggal (opsional), kolomUrut (kolom unik, pembeda urutan antar halaman)
//   saring(query)  : filter tetap tambahan, mis. (q) => q.eq('kategori', kategori)
//   kunciSaring    : berubah => kembali ke halaman 1 dan isi lama dikosongkan
//   nomor          : { kolom, saring?, pakai(rows) } untuk usulan nomor otomatis dari 10 data terakhir (bukan dari halaman yang tampil)
//   pilih          : kolom yang diambil (bawaan '*'; boleh memuat tabel terkait, mis. '*, antrean_files(id)')
//   kolomWaktu     : kolom pengurut utama (bawaan created_at); urutNaik = true untuk yang TERLAMA dulu (mis. antrean FIFO)
export function useRiwayatHalaman({ tabel, kolomCari, kolomTanggal = '', kolomUrut, saring = (q) => q, kunciSaring = '', nomor = null, pilih = '*', kolomWaktu = 'created_at', urutNaik = false }) {
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [halaman, setHalaman] = useState(0); // halaman yang diminta
  const [halamanTampil, setHalamanTampil] = useState(0); // halaman yang isinya sudah tampil di tabel
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [cariAktif, setCariAktif] = useState(''); // kata kunci yang sudah lewat jeda ketik
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sedangUnduh, setSedangUnduh] = useState(false);
  const permintaan = useRef(0);
  const permintaanNomor = useRef(0);
  const nomorTerakhir = useRef([]);
  const terbaru = useRef(null);

  // Kategori (dsb.) berganti: kembali ke halaman 1 dan kosongkan isi lama (diatur saat render, sesuai anjuran React)
  const [kunciSebelumnya, setKunciSebelumnya] = useState(kunciSaring);
  if (kunciSebelumnya !== kunciSaring) {
    setKunciSebelumnya(kunciSaring);
    setHalaman(0);
    setRows([]);
    setIsLoading(true);
  }

  // Simpan nilai terkini agar fungsi di bawah selalu memakai filter yang berlaku, juga saat dipanggil dari pemanggil lama (mis. langganan realtime)
  useEffect(() => {
    terbaru.current = { tabel, kolomCari, kolomTanggal, kolomUrut, saring, nomor, pilih, kolomWaktu, urutNaik, halaman, cariAktif, searchTerm, startDate, endDate, jumlahBaris: rows.length };
  });

  const muat = useCallback(async () => {
    const p = terbaru.current;
    const ke = ++permintaan.current;
    setIsLoading(true);
    setGagal(false);
    const query = terapkanFilter(
      p.saring(supabase.from(p.tabel).select(p.pilih, { count: 'exact' }))
        .order(p.kolomWaktu, { ascending: p.urutNaik })
        .order(p.kolomUrut, { ascending: p.urutNaik })
        .range(p.halaman * PER_HALAMAN, p.halaman * PER_HALAMAN + PER_HALAMAN - 1),
      { kolomCari: p.kolomCari, kunci: p.cariAktif, kolomTanggal: p.kolomTanggal, dari: p.startDate, sampai: p.endDate },
    );
    const { data, count, error, status } = await query;
    if (ke !== permintaan.current) return; // ada permintaan yang lebih baru
    // Halaman yang diminta sudah tidak ada (data berkurang): kembali ke halaman pertama
    if ((status === 416 || error?.code === 'PGRST103') && p.halaman > 0) {
      setHalaman(0);
      return;
    }
    if (error) {
      setGagal(true);
      setRows([]);
      setTotal(0);
      setHalamanTampil(0);
    } else {
      setRows(data || []);
      setTotal(count || 0);
      setHalamanTampil(p.halaman);
    }
    setIsLoading(false);
  }, []);

  // Usulan nomor otomatis memakai 10 data terakhir, bukan baris pada halaman yang sedang dilihat
  const muatNomor = useCallback(async () => {
    const p = terbaru.current;
    if (!p?.nomor) return;
    const ke = ++permintaanNomor.current;
    const dasar = supabase.from(p.tabel).select(p.nomor.kolom);
    const { data } = await (p.nomor.saring ? p.nomor.saring(dasar) : dasar).order('created_at', { ascending: false }).limit(10);
    if (ke !== permintaanNomor.current || !data) return;
    nomorTerakhir.current = data;
    p.nomor.pakai(data);
  }, []);

  const segarkan = useCallback(() => { muat(); muatNomor(); }, [muat, muatNomor]);

  // Pencarian dijalankan sesaat setelah berhenti mengetik
  useEffect(() => {
    const t = setTimeout(() => { setCariAktif(searchTerm.trim()); setHalaman(0); }, 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat ulang saat halaman, filter, atau kategori berubah
    muat();
  }, [muat, halaman, cariAktif, startDate, endDate, kunciSaring]);

  useEffect(() => {
    muatNomor();
  }, [muatNomor, kunciSaring]);

  // Setelah dokumen BARU disimpan: tampilkan dari halaman pertama (yang terbaru ada di atas)
  const setelahSimpanBaru = useCallback(() => {
    muatNomor();
    if (terbaru.current.halaman > 0) setHalaman(0);
    else muat();
  }, [muat, muatNomor]);

  // Setelah menghapus: bila yang terhapus satu-satunya baris di halaman ini, mundur satu halaman
  const setelahHapus = useCallback((berhasil) => {
    muatNomor();
    const p = terbaru.current;
    if (berhasil && p.jumlahBaris === 1 && p.halaman > 0) setHalaman((h) => h - 1);
    else muat();
  }, [muat, muatNomor]);

  // Semua baris yang cocok dengan filter saat ini (untuk Excel), bukan hanya halaman yang tampil
  const unduhSemua = useCallback(async () => {
    const p = terbaru.current;
    setSedangUnduh(true);
    try {
      return await ambilSemuaBaris(() => terapkanFilter(
        p.saring(supabase.from(p.tabel).select(p.pilih))
          .order(p.kolomWaktu, { ascending: p.urutNaik })
          .order(p.kolomUrut, { ascending: p.urutNaik }),
        { kolomCari: p.kolomCari, kunci: p.searchTerm, kolomTanggal: p.kolomTanggal, dari: p.startDate, sampai: p.endDate },
      ));
    } finally {
      setSedangUnduh(false);
    }
  }, []);

  const ubahTanggalMulai = (nilai) => { setStartDate(nilai); setHalaman(0); };
  const ubahTanggalSampai = (nilai) => { setEndDate(nilai); setHalaman(0); };
  const resetFilter = () => { setSearchTerm(''); setCariAktif(''); setStartDate(''); setEndDate(''); setHalaman(0); };

  // Angka "Menampilkan x–y" mengikuti baris yang benar-benar sudah tampil, bukan halaman yang baru diminta
  const dari = total === 0 ? 0 : halamanTampil * PER_HALAMAN + 1;
  const sampai = Math.min(total, (halamanTampil + 1) * PER_HALAMAN);

  return {
    rows, total, isLoading, gagal, halaman, setHalaman,
    searchTerm, setSearchTerm, startDate, setStartDate: ubahTanggalMulai, endDate, setEndDate: ubahTanggalSampai,
    adaFilter: Boolean(searchTerm || startDate || endDate), resetFilter,
    segarkan, setelahSimpanBaru, setelahHapus, unduhSemua, sedangUnduh, nomorTerakhir,
    dari, sampai, adaSebelumnya: halaman > 0, adaBerikutnya: sampai < total,
  };
}
