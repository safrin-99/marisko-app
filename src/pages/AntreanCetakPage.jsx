import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ListChecks, Printer, RefreshCw, Search, X, CheckCircle2, AlertCircle, Clock, Ban, Trash2, Image as IkonFoto, Megaphone, RotateCcw, Edit } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useRiwayatHalaman } from '../lib/riwayat';
import { ambilBerkas, hapusBerkas } from '../lib/berkas';
import { buatPdfCetak } from '../lib/cetakBerkas';
import { siapkanCetak, cetakPdfLangsung, bukaPdfCadangan, panaskanPenampilPdf, hitungDetik } from '../lib/cetakLangsung';
import PaginasiRiwayat from '../components/PaginasiRiwayat';
import SuntingAntrean from '../components/SuntingAntrean';
import { DAFTAR_POS } from '../lib/pos';

// SAKTI: Print Station — daftar antrean cetak. ADMIN: buka & cetak, tandai selesai/batal. Marketing/CS: hanya melihat
// status pengajuan miliknya sendiri. POS (Buol/Lakea): mengirim & mencetak antrean pos-nya sendiri. ADMIN memilih pos lewat
// tab Induk / POS Buol / POS Lakea. Semua batas ini dijaga aturan akses database (SQL 15). Antrean aktif diurut FIFO (yang masuk lebih dulu di atas).
const MODAL_TUTUP = { isOpen: false, type: '', title: '', message: '', actionData: null };
const TAB = [
  { id: 'AKTIF', label: 'Antrean Aktif', status: ['ANTRI', 'PROSES'], terlamaDulu: true },
  { id: 'SELESAI', label: 'Selesai', status: ['SELESAI'], terlamaDulu: false },
  { id: 'BATAL', label: 'Dibatalkan', status: ['BATAL'], terlamaDulu: false },
];
const BADGE = { ANTRI: 'ui-badge-warning', PROSES: 'ui-badge-neutral', SELESAI: 'ui-badge-success', BATAL: 'ui-badge-danger' };
const LABEL = { ANTRI: 'Antri', PROSES: 'Diproses', SELESAI: 'Selesai', BATAL: 'Batal' };
const SIMPANAN_FOTO_MAKS = 60; // foto yang diingat; berlaku lintas tab pos agar pindah tab tidak mengunduh ulang
const PRA_SIAP_MAKS = 3; // antrean aktif teratas yang PDF-nya disiapkan di latar
const PERSIAPAN_MAKS = 5; // PDF siap cetak yang disimpan sekaligus
const PRA_UNDUH_MAKS = 15; // jumlah antrean aktif teratas yang fotonya diunduh lebih dulu

// Kunci & saringan satu tab. pos kosong = tanpa saringan pos (akun selain ADMIN sudah dibatasi database)
const kunciTab = (pos, idTab) => `${pos}|${idTab}`;
const saringTab = (pos, t) => (q) => (pos ? q.eq('pos', pos) : q).in('status', t.status);

// Seperti GAS: antrean dikelompokkan per nama pengirim (Marketing/CS) agar tidak tercampur.
// Urutan kelompok mengikuti kemunculan pertamanya di daftar, jadi tab Aktif tetap mendahulukan yang masuk paling awal.
const kelompokPengirim = (baris) => {
  const daftar = [];
  const indeks = new Map();
  baris.forEach((r) => {
    const nama = (r.nama_pengirim_snapshot || 'TANPA NAMA').replace(/\s+/g, ' ').trim().toUpperCase() || 'TANPA NAMA';
    if (!indeks.has(nama)) { indeks.set(nama, daftar.length); daftar.push({ nama, bagian: null, baris: [] }); }
    const g = daftar[indeks.get(nama)];
    g.baris.push(r);
    if (!g.bagian && (r.bagian_pengirim === 'MARKETING' || r.bagian_pengirim === 'CS')) g.bagian = r.bagian_pengirim; // antrean lama: tanpa label

  });
  return daftar;
};

const formatWaktu = (iso) => {
  if (!iso) return { tanggal: '-', jam: '-' };
  const d = new Date(iso);
  return {
    tanggal: d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' }),
    jam: d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
  };
};

// Mengunci layar selama satu cetakan berjalan. Keterangannya baru tampil bila jendela cetak belum muncul setelah 0,7 detik,
// supaya cetakan yang cepat tidak menampilkan kotak sekejap.
function KunciCetak({ baris }) {
  const [lama, setLama] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLama(true), 700);
    return () => clearTimeout(t);
  }, []);
  return createPortal(
    lama ? (
      <div className="ui-overlay" role="status">
        <div className="ui-modal max-w-xs text-center">
          <Printer className="w-6 h-6 mx-auto mb-3 text-stone-500" />
          <h3 className="ui-modal-title">Mencetak Antrean #{baris.nomor_antrean}</h3>
          <p className="text-sm text-stone-600">{baris.nama_kategori_snapshot} · {baris.nama_pengirim_snapshot}<br />Jendela cetak akan muncul...</p>
        </div>
      </div>
    ) : <div className="fixed inset-0 z-[99999] cursor-wait" />,
    document.body
  );
}

export default function AntreanCetakPage() {
  const peran = (localStorage.getItem('adminRole') || '').toUpperCase();
  const isAdmin = peran === 'ADMIN';
  const bolehCetak = isAdmin || peran === 'POS BUOL';
  const [pos, setPos] = useState('INDUK'); // hanya ADMIN yang memilih pos; akun lain dibatasi database
  const [jumlahAktif, setJumlahAktif] = useState({}); // pos -> jumlah antrean yang belum dicetak
  const [tab, setTab] = useState('AKTIF');
  const tabAktif = TAB.find((t) => t.id === tab);
  const [modal, setModal] = useState(MODAL_TUTUP);
  const [sibuk, setSibuk] = useState(null); // id antrean yang sedang diproses (cetak/ubah/hapus)
  const [mencetak, setMencetak] = useState(null); // baris yang sedang dicetak: layar terkunci sampai jendela cetak ditutup
  const [baruSelesai, setBaruSelesai] = useState(null); // baris yang baru saja pindah ke Selesai (bisa dikembalikan)
  const [sunting, setSunting] = useState(null); // baris tab Selesai yang sedang diedit
  const tutupModal = () => setModal(MODAL_TUTUP);

  const riwayat = useRiwayatHalaman({
    tabel: 'antrean_cetak',
    pilih: '*, antrean_files(id, storage_path, urutan)',
    kolomCari: ['nama_pengirim_snapshot', 'nama_kategori_snapshot', 'catatan'],
    kolomWaktu: 'waktu_masuk',
    kolomUrut: 'nomor_antrean', // urutan masuk yang pasti (bigserial); uuid tidak berurutan
    urutNaik: tabAktif.terlamaDulu,
    saring: saringTab(isAdmin ? pos : '', tabAktif),
    kunciSaring: kunciTab(isAdmin ? pos : '', tab),
    // Tab lain dimuat di latar, jadi pindah tab tidak menampilkan "Memuat data..."
    praMuat: [
      ...TAB.map((t) => [isAdmin ? pos : '', t]),
      ...(isAdmin ? DAFTAR_POS.map((p) => [p.id, TAB[0]]) : []),
    ].map(([p, t]) => ({ kunciSaring: kunciTab(p, t.id), urutNaik: t.terlamaDulu, saring: saringTab(p, t) })),
  });
  const { segarkan: segarkanDaftar, ubahSimpanan } = riwayat;

  // Angka di tab pos: supaya antrean baru di pos lain tetap ketahuan walau tab-nya tidak sedang dibuka
  const hitungAktif = useCallback(() => {
    if (!isAdmin) return;
    supabase.from('antrean_cetak').select('pos').in('status', TAB[0].status).then(({ data }) => {
      if (data) setJumlahAktif(data.reduce((j, r) => ({ ...j, [r.pos]: (j[r.pos] || 0) + 1 }), {}));
    });
  }, [isAdmin]);
  useEffect(() => { hitungAktif(); }, [hitungAktif]);
  const segarkan = useCallback(() => { hitungAktif(); return segarkanDaftar(); }, [hitungAktif, segarkanDaftar]);

  // Baris langsung pindah tab di layar (tanpa menunggu server), lalu server menyusul diam-diam.
  // statusBaru = null: baris dihapus.
  const pindahkanBaris = (baris, statusBaru, tambahan = {}) => ubahSimpanan((isi, { kunciSaring, cari, dari, sampai, halaman }) => {
    const ada = isi.rows.some((r) => r.id === baris.id);
    const rows = isi.rows.filter((r) => r.id !== baris.id);
    const total = isi.total - (ada ? 1 : 0);
    const [posTab, idTab] = kunciSaring.split('|');
    const tujuan = TAB.find((t) => t.id === idTab);
    if (posTab && posTab !== baris.pos) return { rows, total };
    if (!tujuan?.status.includes(statusBaru) || cari || dari || sampai || halaman > 0) return { rows, total };
    const arah = tujuan.terlamaDulu ? 1 : -1;
    return { rows: [...rows, { ...baris, ...tambahan, status: statusBaru }].sort((a, b) => arah * (a.nomor_antrean - b.nomor_antrean)), total: total + 1 };
  });

  // Cepat seperti GAS: foto antrean aktif diunduh di LATAR begitu daftar tampil, dan data kategori disimpan sekali.
  // Saat "Cetak" diklik, foto biasanya sudah ada di memori sehingga PDF langsung disusun (±0,1 detik)
  // tanpa menunggu Worker/Supabase lagi.
  const simpananFoto = useRef(new Map()); // storage_path -> Promise<Blob>
  const simpananKategori = useRef(new Map()); // id -> baris kategori_cetak
  const ambilFoto = useCallback((key) => {
    let janji = simpananFoto.current.get(key);
    if (!janji) {
      janji = ambilBerkas(key);
      simpananFoto.current.set(key, janji);
      janji.catch(() => simpananFoto.current.delete(key)); // gagal: dicoba lagi saat benar-benar dibutuhkan
    }
    return janji;
  }, []);
  const ambilKategori = async (id) => {
    if (simpananKategori.current.has(id)) return simpananKategori.current.get(id);
    const { data } = await supabase.from('kategori_cetak').select('*').eq('id', id).single();
    if (data) simpananKategori.current.set(id, data);
    return data || null;
  };

  useEffect(() => {
    if (!bolehCetak) return;
    supabase.from('kategori_cetak').select('*').then(({ data }) => (data || []).forEach((k) => simpananKategori.current.set(k.id, k)));
  }, [bolehCetak]);

  useEffect(() => {
    if (!bolehCetak || tab !== 'AKTIF') return;
    // Sesaat setelah pindah tab, daftar masih berisi baris tab sebelumnya: tunggu sampai benar-benar antrean aktif
    if (riwayat.isLoading || riwayat.rows.length === 0) return;
    if (!riwayat.rows.every((r) => r.status === 'ANTRI' || r.status === 'PROSES')) return;
    const dipakai = new Set();
    riwayat.rows.slice(0, PRA_UNDUH_MAKS).forEach((r) => (r.antrean_files || []).forEach((b) => {
      dipakai.add(b.storage_path);
      ambilFoto(b.storage_path).catch(() => {});
    }));
    // Foto terlama yang sudah tidak tampil dilepas dari memori
    for (const key of simpananFoto.current.keys()) {
      if (simpananFoto.current.size <= SIMPANAN_FOTO_MAKS) break;
      if (!dipakai.has(key)) simpananFoto.current.delete(key);
    }
  }, [riwayat.rows, riwayat.isLoading, bolehCetak, tab, ambilFoto]);

  // Antrean baru/berubah muncul tanpa refresh manual (realtime). Tanpa timer berkala: perubahan yang
  // mungkin terlewat saat realtime putus diambil ulang ketika layar dibuka lagi, internet tersambung lagi,
  // atau saluran realtime tersambung kembali.
  useEffect(() => {
    let pernahPutus = false;
    const saluran = supabase
      .channel('antrean-cetak-berubah')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'antrean_cetak' }, () => segarkan())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (pernahPutus) segarkan();
          pernahPutus = false;
        } else {
          pernahPutus = true; // CHANNEL_ERROR / TIMED_OUT / CLOSED
        }
      });
    const saatTerlihat = () => { if (document.visibilityState === 'visible') segarkan(); };
    const saatOnline = () => segarkan();
    document.addEventListener('visibilitychange', saatTerlihat);
    window.addEventListener('online', saatOnline);
    return () => {
      document.removeEventListener('visibilitychange', saatTerlihat);
      window.removeEventListener('online', saatOnline);
      supabase.removeChannel(saluran);
    };
  }, [segarkan]);

  const ubahStatus = async (baris, statusBaru, tambahan = {}) => {
    const { data, error } = await supabase.from('antrean_cetak').update({ status: statusBaru, ...tambahan }).eq('id', baris.id).select('id');
    if (error || !data || data.length === 0) throw new Error('Status belum berhasil diubah. Periksa koneksi internet lalu coba lagi.');
  };
  // Pindah tab di layar dulu, baru simpan ke server. Bila gagal, daftar asli dikembalikan.
  const gantiStatus = async (baris, statusBaru, tambahan = {}) => {
    pindahkanBaris(baris, statusBaru, tambahan);
    try {
      await ubahStatus(baris, statusBaru, tambahan);
    } catch (err) {
      pindahkanBaris(baris, baris.status);
      throw err;
    } finally {
      segarkan();
    }
  };

  // PDF disusun & dimuat SEBELUM diklik: antrean teratas di latar, lainnya saat kursor menyentuh tombol Cetak
  const persiapan = useRef(new Map()); // kunci -> Promise<hasil siapkanCetak>, urut dari yang terlama dipakai
  const sedangCetak = useRef(false);
  const kunciCetak = (baris) => JSON.stringify([baris.id, baris.data_form, baris.jumlah_lembar]);
  const siapkan = (baris) => {
    const kunci = kunciCetak(baris);
    const ada = persiapan.current.get(kunci);
    if (ada) {
      persiapan.current.delete(kunci); // pindah ke urutan terbaru
      persiapan.current.set(kunci, ada);
      return ada;
    }
    const janji = (async () => {
      const berkas = [...(baris.antrean_files || [])].sort((a, b) => a.urutan - b.urutan);
      if (berkas.length === 0) throw new Error('Antrean ini tidak memiliki foto.');
      // Kategori & foto diambil BERSAMAAN (biasanya keduanya sudah tersimpan di memori)
      const [kat, blobs] = await Promise.all([
        ambilKategori(baris.kategori_id),
        Promise.all(berkas.map((b) => ambilFoto(b.storage_path))),
      ]);
      const kategori = kat || { kode_layout: baris.kode_layout_snapshot, ukuran_kertas: 'F4', orientasi: 'portrait', skala_cetak: 1 };
      const { blob } = await buatPdfCetak({ kategori: { ...kategori, kode_layout: kategori.kode_layout || baris.kode_layout_snapshot }, blobs, dataForm: baris.data_form || null });
      return siapkanCetak(blob);
    })();
    persiapan.current.set(kunci, janji);
    janji.catch(() => { if (persiapan.current.get(kunci) === janji) persiapan.current.delete(kunci); }); // dicoba lagi saat diklik
    while (persiapan.current.size > PERSIAPAN_MAKS) {
      const [kunciLama, lama] = persiapan.current.entries().next().value;
      persiapan.current.delete(kunciLama);
      lama.then((p) => p.lepas()).catch(() => {});
    }
    return janji;
  };
  const siapkanSaatDisentuh = (baris) => { if (!sedangCetak.current) siapkan(baris).catch(() => {}); };

  const siapkanTerbaru = useRef(null);
  useEffect(() => { siapkanTerbaru.current = siapkan; });
  useEffect(() => {
    if (!bolehCetak || tab !== 'AKTIF' || mencetak) return;
    let batal = false;
    (async () => {
      // Satu per satu agar komputer lambat tidak terbebani
      for (const baris of riwayat.rows.filter((r) => (r.antrean_files || []).length > 0).slice(0, PRA_SIAP_MAKS)) {
        if (batal || sedangCetak.current) return;
        await siapkanTerbaru.current(baris).then((p) => p.siap).catch(() => {});
      }
    })();
    return () => { batal = true; };
  }, [riwayat.rows, bolehCetak, tab, mencetak]);
  useEffect(() => (bolehCetak ? panaskanPenampilPdf() : undefined), [bolehCetak]);

  // Cetak: jendela cetak browser LANGSUNG muncul (tanpa tab baru), seperti aplikasi GAS. Satu cetakan pada satu waktu:
  // layar terkunci sampai jendela cetak DITUTUP, baru barisnya pindah ke tab Selesai. (Dulu baris pindah begitu diklik,
  // sehingga klik kedua mengenai berkas berikutnya dan membatalkan cetakan pertama.)
  const bukaDanCetak = async (baris) => {
    if (sedangCetak.current) return;
    sedangCetak.current = true;
    let terkunci = true;
    // Hanya membuka kunci miliknya sendiri: cetakan berikutnya boleh dimulai saat status cetakan ini masih disimpan
    const bukaKunci = () => {
      if (!terkunci) return;
      terkunci = false;
      sedangCetak.current = false;
      setMencetak(null);
    };
    setMencetak(baris);
    setBaruSelesai(null);
    try {
      const detik = hitungDetik();
      let lamaTerbuka = null;
      const siap = await siapkan(baris);
      persiapan.current.delete(kunciCetak(baris)); // bingkainya kini dipegang oleh cetakan ini
      const hasil = await cetakPdfLangsung(siap, { saatTerbuka: () => { lamaTerbuka = detik(); } });
      if (hasil === 'gagal') bukaPdfCadangan(siap.blob, `antrean-${baris.nomor_antrean}.pdf`);
      const perluSelesai = baris.status === 'ANTRI' || baris.status === 'PROSES';
      if (hasil === 'ditutup') {
        bukaKunci(); // sekarang juga, jangan menunggu server menyimpan statusnya
        if (perluSelesai) await tandaiTercetak(baris, lamaTerbuka);
      } else {
        // Jendela cetak tidak terdeteksi (atau PDF dibuka di tab): jangan menebak, tanyakan
        setModal({ isOpen: true, type: 'tanya_cetak', title: `Antrean #${baris.nomor_antrean} Sudah Tercetak?`, message: hasil === 'gagal' ? 'PDF dibuka di tab lain atau diunduh. Cetak dari sana.' : 'Jendela cetak tidak terdeteksi oleh aplikasi.', actionData: { baris, perluSelesai } });
      }
    } catch (err) {
      setModal({ isOpen: true, type: 'error', title: 'Gagal Mencetak', message: err?.message || 'Berkas belum bisa dibuka. Periksa koneksi internet lalu coba lagi.', actionData: null });
    } finally {
      bukaKunci();
    }
  };

  const tandaiTercetak = async (baris, lamaTerbuka = null) => {
    const { data: sesi } = await supabase.auth.getSession();
    await gantiStatus(baris, 'SELESAI', { waktu_selesai: new Date().toISOString(), dicetak_oleh: sesi?.session?.user?.id || null });
    setBaruSelesai({ ...baris, lamaTerbuka });
  };

  // Jendela cetak ditutup tanpa mencetak (Cancel): kembalikan ke antrean. Database hanya mengizinkan ADMIN.
  const kembalikan = async (baris) => {
    setBaruSelesai(null);
    try { await gantiStatus({ ...baris, status: 'SELESAI' }, baris.status, { waktu_selesai: null, dicetak_oleh: null }); }
    catch (err) { setModal({ isOpen: true, type: 'error', title: 'Gagal', message: err.message, actionData: null }); }
  };
  useEffect(() => {
    if (!baruSelesai) return;
    const t = setTimeout(() => setBaruSelesai(null), 12000);
    return () => clearTimeout(t);
  }, [baruSelesai]);
  useEffect(() => {
    const semua = persiapan.current;
    return () => { semua.forEach((janji) => janji.then((p) => p.lepas()).catch(() => {})); semua.clear(); };
  }, []);

  const tandaiSelesai = async (baris) => {
    setSibuk(baris.id);
    try { await gantiStatus(baris, 'SELESAI', { waktu_selesai: new Date().toISOString() }); }
    catch (err) { setModal({ isOpen: true, type: 'error', title: 'Gagal', message: err.message, actionData: null }); }
    setSibuk(null);
  };

  const batalkan = async (baris) => {
    tutupModal();
    setSibuk(baris.id);
    try { await gantiStatus(baris, 'BATAL'); }
    catch (err) { setModal({ isOpen: true, type: 'error', title: 'Gagal', message: err.message, actionData: null }); }
    setSibuk(null);
  };

  // Hapus permanen: foto di R2 dihapus dulu (butuh barisnya masih ada), lalu antreannya
  // Mulai ulang nomor antrean dari #1 (masa uji coba / saat diluncurkan ke semua Marketing & CS).
  // Database hanya mengizinkan bila SEMUA antrean sudah dihapus, supaya nomor tidak pernah kembar.
  const mulaiUlangNomor = async () => {
    tutupModal();
    const { error } = await supabase.rpc('print_station_ulang_nomor');
    if (error) {
      const pesan = /masih ada antrean/i.test(error.message || '')
        ? 'Masih ada antrean. Hapus semua antrean dulu (tab Aktif: Batal lalu Del; tab Selesai & Dibatalkan: Del), baru mulai ulang nomor.'
        : 'Nomor belum bisa dimulai ulang. Periksa koneksi internet lalu coba lagi.';
      setModal({ isOpen: true, type: 'error', title: 'Belum Bisa Mulai Ulang', message: pesan, actionData: null });
      return;
    }
    setModal({ isOpen: true, type: 'success', title: 'Nomor Dimulai Ulang', message: 'Antrean berikutnya akan bernomor #1.', actionData: null });
  };

  const hapus = async (baris) => {
    tutupModal();
    setSibuk(baris.id);
    try {
      await Promise.all((baris.antrean_files || []).map((b) => hapusBerkas(b.storage_path)));
      const { data, error } = await supabase.from('antrean_cetak').delete().eq('id', baris.id).select('id');
      if (error || !data || data.length === 0) throw new Error('Antrean belum terhapus. Periksa koneksi internet lalu coba lagi.');
      pindahkanBaris(baris, null);
      if (riwayat.rows.length === 1 && riwayat.halaman > 0) riwayat.setHalaman((h) => h - 1);
      else segarkan();
      setModal({ isOpen: true, type: 'success', title: 'Terhapus!', message: 'Antrean dan foto-fotonya telah dihapus.', actionData: null });
    } catch (err) {
      segarkan();
      setModal({ isOpen: true, type: 'error', title: 'Gagal Menghapus', message: err.message || 'Belum terhapus.', actionData: null });
    }
    setSibuk(null);
  };

  const renderModal = () => {
    if (!modal.isOpen) return null;
    return createPortal(
      <div className="ui-overlay">
        <div className="absolute inset-0" onClick={tutupModal}></div>
        <div className="ui-modal">
          <div className="flex flex-col items-center text-center">
            {modal.type === 'success' || modal.type === 'edit_tersimpan' ? <div className="ui-modal-icon-success"><CheckCircle2 className="w-6 h-6" /></div> : <div className="ui-modal-icon-danger"><AlertCircle className="w-6 h-6" /></div>}
            <h3 className="ui-modal-title">{modal.title}</h3>
            <p className="ui-modal-text">{modal.message}</p>
            <div className="flex w-full gap-3 justify-center">
              {modal.type === 'confirm_batal' ? (
                <><button onClick={tutupModal} className="ui-btn-secondary flex-1">Kembali</button><button onClick={() => batalkan(modal.actionData)} className="ui-btn-primary flex-1">Ya, Batalkan</button></>
              ) : modal.type === 'confirm_ulang' ? (
                <><button onClick={tutupModal} className="ui-btn-secondary flex-1">Batal</button><button onClick={mulaiUlangNomor} className="ui-btn-primary flex-1">Ya, Mulai dari #1</button></>
              ) : modal.type === 'tanya_cetak' ? (
                <><button onClick={tutupModal} className="ui-btn-secondary flex-1">Belum</button><button onClick={() => { const { baris, perluSelesai } = modal.actionData; tutupModal(); if (perluSelesai) tandaiTercetak(baris).catch((err) => setModal({ isOpen: true, type: 'error', title: 'Gagal', message: err.message, actionData: null })); }} className="ui-btn-primary flex-1">Sudah Tercetak</button></>
              ) : modal.type === 'edit_tersimpan' && modal.actionData ? (
                <><button onClick={tutupModal} className="ui-btn-secondary flex-1">Tutup</button><button onClick={() => { const b = modal.actionData; tutupModal(); bukaDanCetak(b); }} className="ui-btn-primary flex-1"><Printer className="w-4 h-4" /> Cetak Ulang</button></>
              ) : modal.type === 'confirm_hapus' ? (
                <><button onClick={tutupModal} className="ui-btn-secondary flex-1">Batal</button><button onClick={() => hapus(modal.actionData)} className="ui-btn-primary flex-1">Ya, Hapus!</button></>
              ) : (
                <button onClick={tutupModal} className="ui-btn-primary w-full">{modal.type === 'success' ? 'Tutup' : 'Mengerti'}</button>
              )}
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <>
      {renderModal()}
      {mencetak && <KunciCetak baris={mencetak} />}
      {baruSelesai && createPortal(
        <div role="status" className="fixed inset-x-0 bottom-4 z-[9999] flex justify-center px-4 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 bg-white px-4 py-3 shadow-xl text-sm text-stone-700">
            <CheckCircle2 className="w-4 h-4 text-green-700" />
            <span>Antrean <b className="text-stone-900">#{baruSelesai.nomor_antrean}</b> pindah ke Selesai.{baruSelesai.lamaTerbuka !== null && <span className="text-xs text-stone-500"> Jendela cetak terbuka dalam {baruSelesai.lamaTerbuka.toFixed(1).replace('.', ',')} dtk.</span>}</span>
            {isAdmin
              ? <button type="button" onClick={() => kembalikan(baruSelesai)} className="ui-btn-sm"><RotateCcw className="w-3.5 h-3.5" /> Belum tercetak, kembalikan</button>
              : <span className="text-stone-500">Belum tercetak? Pakai Cetak Ulang di tab Selesai.</span>}
          </div>
        </div>, document.body
      )}
      {sunting && (
        <SuntingAntrean
          baris={sunting}
          onBatal={() => setSunting(null)}
          onTersimpan={(baru) => {
            setSunting(null);
            segarkan();
            const adaFoto = (baru.antrean_files || []).length > 0;
            // Baris hasil simpan dipakai langsung untuk Cetak Ulang, jadi tidak perlu menunggu daftar disegarkan
            setModal({ isOpen: true, type: adaFoto ? 'edit_tersimpan' : 'success', title: 'Perubahan Tersimpan', message: adaFoto ? `Antrean #${baru.nomor_antrean} sudah diperbarui. Cetak ulang sekarang dengan data baru?` : `Antrean #${baru.nomor_antrean} sudah diperbarui.`, actionData: adaFoto ? baru : null });
          }}
        />
      )}
      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <div>
          <h2 className="ui-page-title"><ListChecks className="w-6 h-6 text-stone-500" /> {bolehCetak ? 'Antrean Cetak' : 'Status Antrean'}</h2>
          <p className="ui-page-subtitle">{isAdmin ? 'Berkas dari Induk dan setiap POS, diurutkan dari yang masuk lebih dulu.' : bolehCetak ? 'Berkas yang dikirim dari pos ini, diurutkan dari yang masuk lebih dulu.' : 'Pantau status berkas yang sudah kamu kirim.'}</p>
        </div>

        <div className="ui-card overflow-hidden">
          <div className="border-b border-stone-200 px-5 py-3.5 flex flex-col gap-3">
            {isAdmin && (
              <div className="grid grid-cols-3 gap-2 max-w-md" role="group" aria-label="Pilih pos">
                {DAFTAR_POS.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPos(p.id)} aria-pressed={pos === p.id} className={pos === p.id ? 'ui-choice-active' : 'ui-choice'}>
                    {p.label}{jumlahAktif[p.id] > 0 && <span className="ui-badge-warning ml-1.5" title="Belum dicetak">{jumlahAktif[p.id]}</span>}
                  </button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 max-w-md">
              {TAB.map((t) => (
                <button key={t.id} type="button" onClick={() => setTab(t.id)} className={tab === t.id ? 'ui-choice-active' : 'ui-choice'}>{t.label}</button>
              ))}
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
              <div className="relative w-full sm:w-1/3">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input type="text" placeholder="Cari pengirim / jenis / catatan..." value={riwayat.searchTerm} onChange={(e) => riwayat.setSearchTerm(e.target.value)} className="ui-search" />
              </div>
              {riwayat.adaFilter && (
                <button onClick={riwayat.resetFilter} className="ui-btn-icon" title="Reset Filter"><X className="w-4 h-4" /></button>
              )}
              {isAdmin && (
                <button onClick={() => setModal({ isOpen: true, type: 'confirm_ulang', title: 'Mulai Ulang Nomor Antrean?', message: 'Nomor antrean berikutnya akan kembali ke #1. Hanya bisa bila semua antrean (Aktif, Selesai, Dibatalkan) sudah dihapus.', actionData: null })} className="ui-btn-sm w-full sm:w-auto sm:ml-auto">
                  <RotateCcw className="w-3.5 h-3.5" /> Mulai Ulang Nomor
                </button>
              )}
              <button onClick={() => { hitungAktif(); riwayat.segarkanTombol(); }} className={`ui-btn-sm w-full sm:w-auto ${isAdmin ? '' : 'sm:ml-auto'}`}>
                <RefreshCw className={`w-3.5 h-3.5 ${riwayat.sedangSegarkan ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>

          <div className="ui-table-wrap ui-scroll-thin">
            <table className="ui-table min-w-[820px] lg:min-w-full">
              <thead className="ui-thead">
                <tr>
                  <th className="ui-th">No.</th>
                  <th className="ui-th">Pengirim & Waktu</th>
                  <th className="ui-th">Jenis Susunan</th>
                  <th className="ui-th">Status</th>
                  {bolehCetak && <th className="ui-th text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {riwayat.isLoading && riwayat.rows.length === 0 ? (
                  <tr><td colSpan={bolehCetak ? 5 : 4} className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</td></tr>
                ) : riwayat.gagal ? (
                  <tr><td colSpan={bolehCetak ? 5 : 4} className="ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.</td></tr>
                ) : riwayat.rows.length === 0 ? (
                  <tr><td colSpan={bolehCetak ? 5 : 4} className="ui-empty">{riwayat.adaFilter ? 'Tidak ada antrean yang ditemukan.' : tab === 'AKTIF' ? 'Tidak ada antrean aktif. 🎉' : 'Belum ada data.'}</td></tr>
                ) : (
                  kelompokPengirim(riwayat.rows).map((g) => (
                    <React.Fragment key={g.nama}>
                    <tr className="bg-stone-100/70">
                      <td colSpan={bolehCetak ? 5 : 4} className="px-4 py-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          {g.bagian && <span className={g.bagian === 'CS' ? 'inline-flex items-center px-1.5 py-0.5 rounded bg-blue-700 text-white text-[11px] font-bold tracking-[0.04em]' : 'inline-flex items-center px-1.5 py-0.5 rounded bg-stone-900 text-white text-[11px] font-bold tracking-[0.04em]'} title={g.bagian === 'CS' ? 'CS' : 'Marketing'}>{g.bagian === 'CS' ? 'CS' : 'MKT'}</span>}
                          <span className="text-sm font-bold text-stone-900 uppercase">{g.nama}</span>
                          <span className="ui-badge-neutral bg-white border border-stone-200">{g.baris.length} permintaan{riwayat.total > riwayat.rows.length ? ' di halaman ini' : ''}</span>
                        </div>
                      </td>
                    </tr>
                    {g.baris.map((row) => {
                    const w = formatWaktu(row.waktu_masuk);
                    const jumlahFoto = (row.antrean_files || []).length;
                    // Cetak Brosur tidak membawa foto: ADMIN mencetak manual dari Excel lalu menekan Selesai
                    const tanpaFoto = jumlahFoto === 0;
                    const bisaAksi = bolehCetak && sibuk !== row.id;
                    return (
                      <tr key={row.id} className="ui-tr">
                        <td className="ui-td ui-docno">#{row.nomor_antrean}</td>
                        <td className="ui-td whitespace-nowrap">
                          <div className="font-semibold text-stone-900 uppercase">{row.nama_pengirim_snapshot}</div>
                          <div className="ui-meta"><Clock className="w-3.5 h-3.5" /> {w.tanggal} · {w.jam}</div>
                        </td>
                        <td className="ui-td">
                          <div className="font-medium text-stone-900">{row.nama_kategori_snapshot}</div>
                          {tanpaFoto
                            ? <div className="ui-meta"><Megaphone className="w-3.5 h-3.5" /> {row.jumlah_lembar} lembar · cetak dari Excel</div>
                            : <div className="ui-meta"><IkonFoto className="w-3.5 h-3.5" /> {jumlahFoto} foto{row.jumlah_lembar > 1 ? ` · ${row.jumlah_lembar} lembar` : ''}{row.jenis_kertas ? ` · ${row.jenis_kertas}` : ''}</div>}
                          {tanpaFoto && row.data_form?.no_hp && <div className="text-xs font-medium text-stone-700 mt-0.5">WA/HP {row.data_form.no_hp}</div>}
                          {row.data_form?.motor && <div className="text-xs font-medium text-stone-700 mt-0.5">{row.data_form.motor}{row.data_form.leasing ? ` · ${row.data_form.leasing}` : row.kode_layout_snapshot === 'layout_ktp_cash' ? ' · CASH' : ''}</div>}
                          {row.catatan && <div className="text-xs text-stone-500 mt-0.5">{row.catatan}</div>}
                        </td>
                        <td className="ui-td"><span className={BADGE[row.status]}>{LABEL[row.status] || row.status}</span></td>
                        {bolehCetak && (
                          <td className="ui-td">
                            <div className="flex items-center justify-end gap-1 flex-wrap">
                              {(row.status === 'ANTRI' || row.status === 'PROSES') && !tanpaFoto && (
                                <button onClick={() => bukaDanCetak(row)} onPointerEnter={() => siapkanSaatDisentuh(row)} disabled={!bisaAksi} className="ui-action">
                                  {sibuk === row.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />} Cetak
                                </button>
                              )}
                              {(row.status === 'PROSES' || (row.status === 'ANTRI' && tanpaFoto)) && (
                                <button onClick={() => tandaiSelesai(row)} disabled={!bisaAksi} className="ui-action"><CheckCircle2 className="w-3.5 h-3.5" /> Selesai</button>
                              )}
                              {isAdmin && (row.status === 'ANTRI' || row.status === 'PROSES') && (
                                <button onClick={() => setModal({ isOpen: true, type: 'confirm_batal', title: 'Batalkan Antrean?', message: `Antrean #${row.nomor_antrean} (${row.nama_pengirim_snapshot}) akan ditandai dibatalkan.`, actionData: row })} disabled={!bisaAksi} className="ui-action-danger"><Ban className="w-3.5 h-3.5" /> Batal</button>
                              )}
                              {(row.status === 'SELESAI' || row.status === 'BATAL') && (
                                <>
                                  {!tanpaFoto && <button onClick={() => bukaDanCetak(row)} onPointerEnter={() => siapkanSaatDisentuh(row)} disabled={!bisaAksi} className="ui-action"><Printer className="w-3.5 h-3.5" /> Cetak Ulang</button>}
                                  {isAdmin && row.status === 'SELESAI' && <button onClick={() => setSunting(row)} disabled={!bisaAksi} className="ui-action"><Edit className="w-3.5 h-3.5" /> Edit</button>}
                                  {isAdmin && <button onClick={() => setModal({ isOpen: true, type: 'confirm_hapus', title: 'Yakin Ingin Menghapus?', message: `Antrean #${row.nomor_antrean} beserta ${jumlahFoto} foto akan dihapus permanen.`, actionData: row })} disabled={!bisaAksi} className="ui-action-danger"><Trash2 className="w-3.5 h-3.5" /> Del</button>}
                                </>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                    })}
                    </React.Fragment>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <PaginasiRiwayat riwayat={riwayat} />
        </div>
      </div>
    </>
  );
}
