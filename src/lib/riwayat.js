import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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

// Penyaring yang sama dengan terapkanFilter, dijalankan di browser atas baris yang sudah pernah dimuat
export function saringLokal(baris, { kolomCari = [], kunci = '', kolomTanggal = '', dari = '', sampai = '' }) {
  const k = bersihkanKunci(kunci).toLowerCase();
  return baris.filter((r) => {
    if (kolomTanggal && dari && !(String(r[kolomTanggal] ?? '') >= dari)) return false;
    if (kolomTanggal && sampai && !(r[kolomTanggal] && String(r[kolomTanggal]) <= sampai)) return false;
    return !k || kolomCari.length === 0 || kolomCari.some((kol) => String(r[kol] ?? '').toLowerCase().includes(k));
  });
}

const TAMPILAN_KOSONG = { rows: [], total: 0, halaman: 0 };
const SEMUA_MAKS = 5000; // tabel lebih besar dari ini tetap dicari di server
const UMUR_SEMUA_MS = 60000; // data lebih lama dari ini diperbarui diam-diam saat mencari
const SIMPANAN_MAKS = 40; // jumlah tampilan (tab / kata kunci / halaman) yang diingat
const buatKunci = (kunciSaring, cari, dari, sampai, halaman) => JSON.stringify([kunciSaring, cari, dari, sampai, halaman]);
const uraikanKunci = (kunci) => { const [kunciSaring, cari, dari, sampai, halaman] = JSON.parse(kunci); return { kunciSaring, cari, dari, sampai, halaman }; };
const simpanHasil = (lama, kunci, isi) => {
  const sisa = Object.entries(lama).filter(([k]) => k !== kunci).slice(-(SIMPANAN_MAKS - 1));
  return { ...Object.fromEntries(sisa), [kunci]: isi };
};

// Riwayat satu tabel per halaman: pencarian (debounce), filter tanggal, dan pembeda (mis. kategori) diproses di server.
// SAKTI: tabel TIDAK pernah dikosongkan/dipudarkan selama ada yang bisa ditampilkan. Setiap hasil diingat, jadi:
//   - mengetik di pencarian langsung menyaring baris yang sudah dimuat, lalu hasil server menyusul diam-diam
//   - tab/kata kunci/halaman yang pernah dibuka tampil seketika, lalu diperbarui diam-diam
//   - segarkan() (realtime, layar dibuka lagi, sesudah menyimpan) tidak terlihat; hanya tombol Refresh yang berputar
//   tabel, kolomCari, kolomTanggal (opsional), kolomUrut (kolom unik, pembeda urutan antar halaman)
//   saring(query)  : filter tetap tambahan, mis. (q) => q.eq('kategori', kategori)
//   kunciSaring    : berubah => kembali ke halaman 1 (harus berbeda untuk setiap isi `saring` yang berbeda)
//   nomor          : { kolom, saring?, pakai(rows) } untuk usulan nomor otomatis dari 10 data terakhir (bukan dari halaman yang tampil)
//   pilih          : kolom yang diambil (bawaan '*'; boleh memuat tabel terkait, mis. '*, antrean_files(id)')
//   kolomWaktu     : kolom pengurut utama (bawaan created_at); urutNaik = true untuk yang TERLAMA dulu (mis. antrean FIFO)
//   muatSemua      : true = seluruh daftar dimuat sekali di latar; pencarian, filter tanggal, dan pindah halaman lalu
//                    berjalan di browser tanpa menunggu internet (untuk tabel sampai SEMUA_MAKS baris)
//   praMuat        : [{ kunciSaring, saring, urutNaik }] tab lain yang dimuat lebih dulu di latar agar tampil seketika saat dibuka
export function useRiwayatHalaman({ tabel, kolomCari, kolomTanggal = '', kolomUrut, saring = (q) => q, kunciSaring = '', nomor = null, pilih = '*', kolomWaktu = 'created_at', urutNaik = false, praMuat = [], muatSemua = false }) {
  const [simpanan, setSimpanan] = useState({}); // kunci tampilan -> { rows, total }
  const [semua, setSemua] = useState({}); // kunciSaring -> { rows, waktu } seluruh daftar (bila muatSemua)
  const [kunciTerakhir, setKunciTerakhir] = useState(''); // hasil server terakhir yang masuk
  const [halaman, setHalaman] = useState(0); // halaman yang diminta
  const [gagal, setGagal] = useState(false);
  const [sedangSegarkan, setSedangSegarkan] = useState(false); // hanya untuk tombol Refresh
  const [searchTerm, setSearchTerm] = useState('');
  const [cariAktif, setCariAktif] = useState(''); // kata kunci yang sudah lewat jeda ketik
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sedangUnduh, setSedangUnduh] = useState(false);
  const permintaan = useRef(0);
  const permintaanNomor = useRef(0);
  const nomorTerakhir = useRef([]);
  const terbaru = useRef(null);

  // Kategori (dsb.) berganti: kembali ke halaman 1 (diatur saat render, sesuai anjuran React)
  const [kunciSebelumnya, setKunciSebelumnya] = useState(kunciSaring);
  if (kunciSebelumnya !== kunciSaring) {
    setKunciSebelumnya(kunciSaring);
    setHalaman(0);
    setGagal(false);
  }

  // Yang ditampilkan SEKARANG: hasil server bila sudah ada; bila belum, saring dulu baris yang sudah pernah dimuat
  const cari = searchTerm.trim();
  const kunciTampil = buatKunci(kunciSaring, cari, startDate, endDate, halaman);
  const tampil = useMemo(() => {
    if (semua[kunciSaring]) {
      const cocok = saringLokal(semua[kunciSaring].rows, { kolomCari, kunci: cari, kolomTanggal, dari: startDate, sampai: endDate });
      const hal = Math.min(halaman, Math.max(0, Math.ceil(cocok.length / PER_HALAMAN) - 1)); // data berkurang: halaman terakhir yang ada
      return { rows: cocok.slice(hal * PER_HALAMAN, (hal + 1) * PER_HALAMAN), total: cocok.length, halaman: hal, pasti: true };
    }
    const hasil = simpanan[kunciTampil];
    if (hasil) return { ...hasil, halaman, pasti: true };
    const sejenis = Object.entries(simpanan).map(([k, isi]) => ({ ...uraikanKunci(k), ...isi })).filter((s) => s.kunciSaring === kunciSaring);
    if (halaman > 0) {
      // Pindah halaman: isi sebelumnya bertahan sampai halaman baru datang
      const lama = simpanan[kunciTerakhir];
      const u = lama && uraikanKunci(kunciTerakhir);
      return lama && u.kunciSaring === kunciSaring ? { ...lama, halaman: u.halaman, pasti: false } : { rows: [], total: 0, halaman: 0, pasti: false };
    }
    const unik = new Map();
    sejenis.forEach((s) => s.rows.forEach((r) => unik.set(r[kolomUrut], r)));
    const arah = urutNaik ? 1 : -1;
    const banding = (x, y) => (x === y ? 0 : (x ?? '') > (y ?? '') ? 1 : -1);
    const cocok = saringLokal([...unik.values()], { kolomCari, kunci: cari, kolomTanggal, dari: startDate, sampai: endDate })
      .sort((x, y) => arah * (banding(x[kolomWaktu], y[kolomWaktu]) || banding(x[kolomUrut], y[kolomUrut])));
    // Semua data tab ini sudah ada di browser: hasil saringan lokal sudah lengkap, tidak perlu menunggu server
    const lengkap = sejenis.some((s) => !s.cari && !s.dari && !s.sampai && s.halaman === 0 && s.total <= s.rows.length);
    return { rows: cocok.slice(0, PER_HALAMAN), total: cocok.length, halaman: 0, pasti: lengkap };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- kolomCari dkk. tetap selama halaman terbuka (literal baru tiap render)
  }, [simpanan, semua, kunciTampil, kunciTerakhir, urutNaik]);
  const { rows, total, halaman: halamanTampil } = gagal ? TAMPILAN_KOSONG : tampil;
  // "Memuat data..." hanya bila benar-benar belum ada yang bisa ditampilkan
  const isLoading = !tampil.pasti && !gagal && rows.length === 0;

  // Simpan nilai terkini agar fungsi di bawah selalu memakai filter yang berlaku, juga saat dipanggil dari pemanggil lama (mis. langganan realtime)
  useEffect(() => {
    terbaru.current = { tabel, kolomCari, kolomTanggal, kolomUrut, saring, kunciSaring, nomor, pilih, kolomWaktu, urutNaik, halaman, cariAktif, searchTerm, startDate, endDate, jumlahBaris: rows.length, total, praMuat, simpanan, muatSemua, semua };
  });

  // Seluruh daftar satu kunciSaring, dengan urutan yang sama seperti server
  const permintaanSemua = useRef({});
  const muatSeluruh = useCallback(async () => {
    const p = terbaru.current;
    const ke = (permintaanSemua.current[p.kunciSaring] || 0) + 1;
    permintaanSemua.current[p.kunciSaring] = ke;
    try {
      const baris = await ambilSemuaBaris(() => p.saring(supabase.from(p.tabel).select(p.pilih))
        .order(p.kolomWaktu, { ascending: p.urutNaik })
        .order(p.kolomUrut, { ascending: p.urutNaik }));
      if (permintaanSemua.current[p.kunciSaring] !== ke) return true;
      setSemua((lama) => ({ ...lama, [p.kunciSaring]: { rows: baris, waktu: Date.now() } }));
      setGagal(false);
      return true;
    } catch {
      return false; // pencarian tetap berjalan lewat server / data yang sudah ada
    }
  }, []);

  const muat = useCallback(async () => {
    const p = terbaru.current;
    if (p.semua[p.kunciSaring]) return muatSeluruh();
    const ke = ++permintaan.current;
    const kunci = buatKunci(p.kunciSaring, p.cariAktif, p.startDate, p.endDate, p.halaman);
    const query = terapkanFilter(
      p.saring(supabase.from(p.tabel).select(p.pilih, { count: 'exact' }))
        .order(p.kolomWaktu, { ascending: p.urutNaik })
        .order(p.kolomUrut, { ascending: p.urutNaik })
        .range(p.halaman * PER_HALAMAN, p.halaman * PER_HALAMAN + PER_HALAMAN - 1),
      { kolomCari: p.kolomCari, kunci: p.cariAktif, kolomTanggal: p.kolomTanggal, dari: p.startDate, sampai: p.endDate },
    );
    const { data, count, error, status } = await query;
    if (ke !== permintaan.current) return true; // ada permintaan yang lebih baru
    // Halaman yang diminta sudah tidak ada (data berkurang): kembali ke halaman pertama
    if ((status === 416 || error?.code === 'PGRST103') && p.halaman > 0) {
      setHalaman(0);
      return true;
    }
    if (error) {
      // Penyegaran diam-diam yang gagal tidak menghapus isi yang sudah tampil; akan dicoba lagi pada pemicu berikutnya
      if (!terbaru.current.simpanan[kunci]) setGagal(true);
      return false;
    }
    setGagal(false);
    setSimpanan((lama) => simpanHasil(lama, kunci, { rows: data || [], total: count || 0 }));
    setKunciTerakhir(kunci);
    if (p.muatSemua && (count || 0) <= SEMUA_MAKS && !terbaru.current.semua[p.kunciSaring]) muatSeluruh();
    return true;
  }, [muatSeluruh]);

  // Tab lain dimuat sekali di latar setelah tab ini tampil
  const sudahPraMuat = useRef(new Set());
  const siapPraMuat = tampil.pasti;
  const daftarPraMuat = praMuat.map((t) => t.kunciSaring).join('\n');
  useEffect(() => {
    if (!siapPraMuat) return;
    const p = terbaru.current;
    p.praMuat.forEach(async (t) => {
      const kunci = buatKunci(t.kunciSaring, '', '', '', 0);
      if (sudahPraMuat.current.has(kunci) || p.simpanan[kunci]) return;
      sudahPraMuat.current.add(kunci);
      const { data, count, error } = await t.saring(supabase.from(p.tabel).select(p.pilih, { count: 'exact' }))
        .order(p.kolomWaktu, { ascending: t.urutNaik })
        .order(p.kolomUrut, { ascending: t.urutNaik })
        .range(0, PER_HALAMAN - 1);
      if (error) { sudahPraMuat.current.delete(kunci); return; }
      setSimpanan((lama) => (lama[kunci] ? lama : simpanHasil(lama, kunci, { rows: data || [], total: count || 0 })));
    });
  }, [siapPraMuat, daftarPraMuat]);

  // Ubah isi yang tersimpan tanpa menunggu server (mis. antrean yang baru dicetak langsung pindah tab).
  // ubah(isi, { kunciSaring, cari, dari, sampai, halaman }) mengembalikan { rows, total } baru.
  const ubahSimpanan = useCallback((ubah) => {
    permintaan.current++; // jawaban yang masih di jalan memuat keadaan lama: abaikan
    setSimpanan((lama) => Object.fromEntries(Object.entries(lama).map(([k, isi]) => [k, ubah(isi, uraikanKunci(k))])));
  }, []);

  // Data berubah (simpan/hapus): lupakan tampilan lain agar data lama tidak muncul lagi di sana
  const lupakanLainnya = useCallback(() => {
    const p = terbaru.current;
    const kunci = buatKunci(p.kunciSaring, p.cariAktif, p.startDate, p.endDate, p.halaman);
    setSimpanan((lama) => (lama[kunci] ? { [kunci]: lama[kunci] } : {}));
    setSemua((lama) => (lama[p.kunciSaring] ? { [p.kunciSaring]: lama[p.kunciSaring] } : {}));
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

  // Penyegaran diam-diam (realtime, layar dibuka lagi, sesudah menyimpan)
  const segarkan = useCallback(() => { muatNomor(); return muat(); }, [muat, muatNomor]);

  // Tombol Refresh: ikonnya berputar, dan kegagalan DITAMPILKAN (pengguna sengaja meminta data terbaru)
  const segarkanTombol = useCallback(async () => {
    setSedangSegarkan(true);
    const berhasil = await segarkan();
    setSedangSegarkan(false);
    if (!berhasil) setGagal(true);
  }, [segarkan]);

  // Pencarian dijalankan sesaat setelah berhenti mengetik
  useEffect(() => {
    const t = setTimeout(() => setCariAktif(searchTerm.trim()), 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    // Seluruh daftar sudah ada di browser: tidak perlu bertanya ke server, kecuali datanya sudah lama atau tidak ada
    // yang cocok (mungkin baru saja diinput dari komputer lain)
    const p = terbaru.current;
    const s = p.semua[p.kunciSaring];
    if (s) {
      const umur = Date.now() - s.waktu;
      if (umur < UMUR_SEMUA_MS && !(p.total === 0 && umur > 3000)) return;
    }
    muat();
  }, [muat, halaman, cariAktif, startDate, endDate, kunciSaring]);

  useEffect(() => {
    muatNomor();
  }, [muatNomor, kunciSaring]);

  // Setelah dokumen BARU disimpan: tampilkan dari halaman pertama (yang terbaru ada di atas)
  const setelahSimpanBaru = useCallback(() => {
    lupakanLainnya();
    muatNomor();
    const p = terbaru.current;
    const pindah = p.halaman > 0;
    if (pindah) setHalaman(0);
    if (!pindah || p.semua[p.kunciSaring]) muat(); // tanpa daftar lengkap, pindah halaman sudah memuat ulang sendiri
  }, [muat, muatNomor, lupakanLainnya]);

  // Setelah menghapus `baris`: langsung hilang dari layar. Bila itu satu-satunya baris di halaman ini, mundur satu halaman
  const setelahHapus = useCallback((berhasil, baris) => {
    lupakanLainnya();
    muatNomor();
    const p = terbaru.current;
    if (p.semua[p.kunciSaring]) {
      if (berhasil && baris) setSemua((lama) => ({ ...lama, [p.kunciSaring]: { ...lama[p.kunciSaring], rows: lama[p.kunciSaring].rows.filter((r) => r[p.kolomUrut] !== baris[p.kolomUrut]) } }));
      muat();
    } else if (berhasil && p.jumlahBaris === 1 && p.halaman > 0) setHalaman((h) => h - 1);
    else muat();
  }, [muat, muatNomor, lupakanLainnya]);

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

  const ubahPencarian = (nilai) => { setSearchTerm(nilai); setHalaman(0); };
  // Kata kunci yang masih menunggu jeda ketik langsung diberlakukan, supaya klik halaman tidak terbuang
  const pindahHalaman = (nilai) => { setCariAktif(searchTerm.trim()); setHalaman(typeof nilai === 'function' ? nilai(halamanTampil) : nilai); };
  const ubahTanggalMulai = (nilai) => { setStartDate(nilai); setHalaman(0); };
  const ubahTanggalSampai = (nilai) => { setEndDate(nilai); setHalaman(0); };
  const resetFilter = () => { setSearchTerm(''); setCariAktif(''); setStartDate(''); setEndDate(''); setHalaman(0); };

  // Angka "Menampilkan x–y" mengikuti baris yang benar-benar sudah tampil, bukan halaman yang baru diminta
  const dari = total === 0 ? 0 : halamanTampil * PER_HALAMAN + 1;
  const sampai = Math.min(total, (halamanTampil + 1) * PER_HALAMAN);

  return {
    rows, total, isLoading, sedangSegarkan, gagal, halaman, setHalaman: pindahHalaman, berpindah: !tampil.pasti,
    searchTerm, setSearchTerm: ubahPencarian, startDate, setStartDate: ubahTanggalMulai, endDate, setEndDate: ubahTanggalSampai,
    adaFilter: Boolean(searchTerm || startDate || endDate), resetFilter,
    segarkan, segarkanTombol, ubahSimpanan, setelahSimpanBaru, setelahHapus, unduhSemua, sedangUnduh, nomorTerakhir,
    dari, sampai, adaSebelumnya: halamanTampil > 0, adaBerikutnya: sampai < total,
  };
}
