import React, { useState, useEffect, lazy, Suspense, useRef } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { supabase } from './lib/supabase';
import { loadProfile, clearLocalLogin, signOutLocal } from './lib/auth';

// Import Komponen Layout (Ini yang berisi Sidebar)
import Layout from './components/Layout';
import PemberitahuanVersi from './components/PemberitahuanVersi';
import TawaranPasang from './components/TawaranPasang';

// Import Halaman (Pages): Login & Dashboard langsung dimuat (halaman pertama yang dilihat)
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';

// SAKTI: Halaman lain baru diunduh saat dibuka, supaya file awal aplikasi lebih ringan.
// Setelah deploy baru, nama file halaman lama sudah hilang di server; muat ulang SEKALI untuk
// mengambil versi terbaru. Bila masih gagal (mis. tanpa internet), tampilkan pesan gagal, bukan layar kosong.
const muatHalaman = (impor) => lazy(async () => {
  try {
    const modul = await impor();
    sessionStorage.removeItem('muatUlangHalaman');
    return modul;
  } catch (err) {
    if (navigator.onLine && sessionStorage.getItem('muatUlangHalaman') !== '1') {
      sessionStorage.setItem('muatUlangHalaman', '1');
      window.location.reload();
      return new Promise(() => {}); // menunggu sampai halaman selesai dimuat ulang
    }
    throw err;
  }
});

const BastkPage = muatHalaman(() => import('./pages/BastkPage'));
const BukuServisPage = muatHalaman(() => import('./pages/BukuServisPage')); // SAKTI: Halaman Buku Servis Ditambahkan
const CutiPage = muatHalaman(() => import('./pages/CutiPage'));
const KaryawanPage = muatHalaman(() => import('./pages/KaryawanPage'));
const KwitansiPage = muatHalaman(() => import('./pages/KwitansiPage'));
const KwitansiCashPage = muatHalaman(() => import('./pages/KwitansiCashPage'));
const KwitansiIndentPage = muatHalaman(() => import('./pages/KwitansiIndentPage'));
const NotaPage = muatHalaman(() => import('./pages/NotaPage'));
const SettingsPage = muatHalaman(() => import('./pages/SettingsPage'));
const InputSpaPage = muatHalaman(() => import('./pages/InputSpaPage'));
const DataSpaPage = muatHalaman(() => import('./pages/DataSpaPage'));
const ImporPenjualanPage = muatHalaman(() => import('./pages/ImporPenjualanPage'));
const LaporanPenjualanPage = muatHalaman(() => import('./pages/LaporanPenjualanPage'));
const LeasingPage = muatHalaman(() => import('./pages/LeasingPage'));
const InsentifPage = muatHalaman(() => import('./pages/InsentifPage'));
const TarifInsentifPage = muatHalaman(() => import('./pages/TarifInsentifPage'));
const MasterGajiPage = muatHalaman(() => import('./pages/MasterGajiPage'));
const AbsensiPage = muatHalaman(() => import('./pages/AbsensiPage'));
const JamKerjaPage = muatHalaman(() => import('./pages/JamKerjaPage'));
const RekapAbsenPage = muatHalaman(() => import('./pages/RekapAbsenPage'));
const LemburPage = muatHalaman(() => import('./pages/LemburPage'));
const RekapCutiPage = muatHalaman(() => import('./pages/RekapCutiPage'));
const GajiBulananPage = muatHalaman(() => import('./pages/GajiBulananPage'));
const SlipGajiPage = muatHalaman(() => import('./pages/SlipGajiPage'));
const MarketingPage = muatHalaman(() => import('./pages/MarketingPage'));
const QlolaPage = muatHalaman(() => import('./pages/QlolaPage'));
const KirimBerkasPage = muatHalaman(() => import('./pages/KirimBerkasPage'));
const PenjualanSayaPage = muatHalaman(() => import('./pages/PenjualanSayaPage'));
const TimPage = muatHalaman(() => import('./pages/TimPage'));
const SlipSayaPage = muatHalaman(() => import('./pages/SlipSayaPage'));
const GantiSandiPage = muatHalaman(() => import('./pages/GantiSandiPage'));
const AntreanCetakPage = muatHalaman(() => import('./pages/AntreanCetakPage'));

// Komponen Sakti untuk Memblokir Akses (Protected Route)
// Berbasis sesi Supabase Auth: mengisi localStorage secara manual tidak membuka halaman.
const ProtectedRoute = ({ children }) => {
  const location = useLocation();
  const [status, setStatus] = useState('checking'); // checking | ok | denied | sandi
  const idAkun = useRef(null); // akun yang menu & halamannya sedang ditampilkan di tab ini

  useEffect(() => {
    let active = true;

    const verify = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        clearLocalLogin();
        if (active) setStatus('denied');
        return;
      }

      // Profil dibaca ulang dari database (token palsu/kedaluwarsa akan gagal di sini)
      const profile = await loadProfile(session.user.id);
      if (!active) return;
      if (profile) {
        idAkun.current = session.user.id;
        // Akun yang dibuatkan ADMIN wajib mengganti kata sandi awalnya dulu (SQL 32)
        setStatus(session.user.user_metadata?.ganti_sandi ? 'sandi' : 'ok');
        return;
      }

      // Tanpa internet profil tidak bisa dicek; pakai data terakhir agar tidak dilempar ke login
      if (!navigator.onLine && localStorage.getItem('adminRole')) {
        setStatus('ok');
        return;
      }

      await signOutLocal();
      if (active) setStatus('denied');
    };
    verify();

    // Sesi berakhir (keluar / token tidak bisa diperbarui) → kembali ke login
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        clearLocalLogin();
        setStatus('denied');
        return;
      }
      // SAKTI: satu browser hanya menyimpan satu login. Bila akun lain login di tab lain, tab ini masih menampilkan
      // menu akun lama padahal datanya sudah tersimpan atas nama akun baru: muat ulang agar keduanya sama.
      if (idAkun.current && session.user.id !== idAkun.current) window.location.reload();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (status === 'checking') return null;

  if (status === 'sandi') return <Suspense fallback={null}><div className="min-h-dvh bg-latar p-4 flex items-center justify-center"><GantiSandiPage pertama onSelesai={() => setStatus('ok')} /></div></Suspense>;

  if (status === 'denied') {
    // Melempar kembali ke login jika belum login
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
};

// SAKTI: Penjaga rute berbasis DAFTAR IZIN (bukan daftar larangan), supaya peran baru (MARKETING, CS) tidak
// ikut lolos ke halaman yang bukan haknya. Ini hanya lapisan tampilan; pengaman sebenarnya ada di database (RLS).
const peranSaatIni = () => localStorage.getItem('adminRole')?.toUpperCase() || '';
const PERAN_STAF_CETAK = ['MARKETING', 'CS'];

// Beranda per peran: Marketing/CS langsung ke penjualannya sendiri
const BerandaRoute = ({ children }) => {
  if (peranSaatIni() === 'KEPALA POS') return <Navigate to="/tim" replace />;
  if (PERAN_STAF_CETAK.includes(peranSaatIni())) {
    return <Navigate to="/saya/penjualan" state={{ beranda: true }} replace />;
  }
  return children;
};

// Halaman yang menunya disembunyikan untuk KARYAWAN (juga ditolak bila dibuka lewat URL): hanya ADMIN, POS, dan KEUANGAN
const NonKaryawanRoute = ({ children }) => {
  if (!['ADMIN', 'POS BUOL', 'KEUANGAN'].includes(peranSaatIni())) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

// Print Station: ADMIN, POS (Buol/Lakea), KEUANGAN, MARKETING, CS
const PrintStationRoute = ({ children }) => {
  if (!['ADMIN', 'POS BUOL', 'KEUANGAN', ...PERAN_STAF_CETAK].includes(peranSaatIni())) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

// Dasbor tim: KEPALA POS, dan Koordinator Marketing/CS (SQL 33)
const TimRoute = ({ children }) => (localStorage.getItem('adminPantau') === 'YA' ? children : <Navigate to="/dashboard" replace />);
// Slip gaji dan kata sandi: juga untuk KEPALA POS
const AkunSayaRoute = ({ children }) => ([...PERAN_STAF_CETAK, 'KEPALA POS'].includes(peranSaatIni()) ? children : <Navigate to="/dashboard" replace />);
// Penjualan dan slip gaji milik sendiri: MARKETING dan CS. Isinya disaring database menurut akun yang login (SQL 32)
const SayaRoute = ({ children }) => (PERAN_STAF_CETAK.includes(peranSaatIni()) ? children : <Navigate to="/dashboard" replace />);

// SAKTI: Cuti & Izin hanya untuk ADMIN dan KARYAWAN; POS dan peran lain ditolak walau dibuka lewat URL.
const TanpaPosRoute = ({ children }) => {
  if (!['ADMIN', 'KARYAWAN'].includes(peranSaatIni())) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

// SAKTI: Pengaturan (logo & TTD Kepala Cabang) dan Modul Penjualan (SPA), dan Data Karyawan hanya untuk ADMIN, termasuk bila dibuka lewat URL.
const AdminRoute = ({ children }) => {
  if (peranSaatIni() !== 'ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

// Penanda saat file halaman sedang diunduh (pola yang sama dengan "Memuat data..." di Dashboard)
const MemuatHalaman = () => (
  <div role="status" className="flex flex-col items-center justify-center h-[80vh] text-stone-500">
    <RefreshCw className="w-6 h-6 animate-spin mb-3 text-stone-400" />
    <p className="text-sm">Memuat halaman...</p>
  </div>
);

// Menangkap halaman yang gagal dimuat/ditampilkan agar sidebar tetap ada dan pengguna bisa mencoba lagi
class BatasGalatHalaman extends React.Component {
  state = { gagal: false };

  static getDerivedStateFromError() {
    return { gagal: true };
  }

  componentDidCatch(error) {
    console.error('Halaman gagal dimuat/ditampilkan:', error);
  }

  render() {
    if (this.state.gagal) {
      return (
        <div role="alert" className="flex flex-col items-center justify-center h-[80vh] text-stone-500">
          <AlertCircle className="w-6 h-6 mb-3 text-red-700" />
          <p className="text-sm mb-4">Halaman tidak dapat ditampilkan. Periksa koneksi internet, lalu muat ulang.</p>
          <button type="button" onClick={() => window.location.reload()} className="ui-btn-primary">Muat Ulang</button>
        </div>
      );
    }
    return this.props.children;
  }
}

// key = alamat halaman: pindah ke menu lain menghapus pesan gagal sebelumnya (halaman yang sama dipulihkan lewat tombol Muat Ulang)
const AreaHalaman = ({ children }) => {
  const { pathname } = useLocation();
  return (
    <BatasGalatHalaman key={pathname}>
      <Suspense fallback={<MemuatHalaman />}>{children}</Suspense>
    </BatasGalatHalaman>
  );
};

export default function App() {
  return (
    <Router>
      {/* Pemberitahuan di bawah layar ditumpuk di satu tempat supaya tidak saling menutupi */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[99998] w-[calc(100%-2rem)] max-w-md flex flex-col gap-3 pointer-events-none">
        <TawaranPasang />
        <PemberitahuanVersi />
      </div>
      <Routes>
        {/* =======================================================
            HALAMAN LOGIN (TIDAK ADA SIDEBAR, BEBAS AKSES)
            ======================================================= */}
        <Route path="/login" element={<LoginPage />} />

        {/* =======================================================
            SEMUA HALAMAN DI DALAM SINI AKAN MEMILIKI SIDEBAR 
            DAN DILINDUNGI OLEH <ProtectedRoute>
            ======================================================= */}
        <Route path="/*" element={
          <ProtectedRoute>
            <Layout>
              <AreaHalaman>
              <Routes>
                {/* Default route otomatis diarahkan ke Dashboard */}
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                
                {/* ROUTING RINGKASAN */}
                <Route path="/dashboard" element={<BerandaRoute><DashboardPage /></BerandaRoute>} />
                
                {/* ROUTING MODUL UTAMA */}
                <Route path="/bastk" element={<NonKaryawanRoute><BastkPage /></NonKaryawanRoute>} />
                <Route path="/buku-servis" element={<NonKaryawanRoute><BukuServisPage /></NonKaryawanRoute>} /> {/* SAKTI: Rute Buku Servis Aktif */}
                <Route path="/cuti" element={<TanpaPosRoute><CutiPage /></TanpaPosRoute>} />
                <Route path="/karyawan" element={<AdminRoute><KaryawanPage /></AdminRoute>} />

                {/* ROUTING MODUL KEUANGAN */}
                <Route path="/kwitansi-kredit" element={<NonKaryawanRoute><KwitansiPage /></NonKaryawanRoute>} />
                <Route path="/kwitansi-cash" element={<NonKaryawanRoute><KwitansiCashPage /></NonKaryawanRoute>} />
                <Route path="/kwitansi-indent" element={<NonKaryawanRoute><KwitansiIndentPage /></NonKaryawanRoute>} />
                <Route path="/nota" element={<NonKaryawanRoute><NotaPage /></NonKaryawanRoute>} />

                {/* Modul Penjualan (SPA): hanya ADMIN Induk (database juga menolak POS, lihat SQL 16) */}
                <Route path="/penjualan/input-spa" element={<AdminRoute><InputSpaPage /></AdminRoute>} />
                <Route path="/penjualan/data-spa" element={<AdminRoute><DataSpaPage /></AdminRoute>} />
                <Route path="/penjualan/impor" element={<AdminRoute><ImporPenjualanPage /></AdminRoute>} />
                <Route path="/penjualan/laporan" element={<AdminRoute><LaporanPenjualanPage /></AdminRoute>} />
                <Route path="/penjualan/leasing" element={<AdminRoute><LeasingPage /></AdminRoute>} />
                <Route path="/penjualan/insentif" element={<AdminRoute><InsentifPage /></AdminRoute>} />
                <Route path="/penjualan/tarif" element={<AdminRoute><TarifInsentifPage /></AdminRoute>} />

                {/* Modul Payroll: hanya ADMIN (database juga menolak peran lain, lihat SQL 18 & 19) */}
                <Route path="/payroll/master" element={<AdminRoute><MasterGajiPage /></AdminRoute>} />
                <Route path="/payroll/absensi" element={<AdminRoute><AbsensiPage /></AdminRoute>} />
                <Route path="/payroll/jam" element={<AdminRoute><JamKerjaPage /></AdminRoute>} />
                <Route path="/payroll/rekap" element={<AdminRoute><RekapAbsenPage /></AdminRoute>} />
                <Route path="/payroll/lembur" element={<AdminRoute><LemburPage /></AdminRoute>} />
                <Route path="/payroll/cuti" element={<AdminRoute><RekapCutiPage /></AdminRoute>} />
                <Route path="/payroll/marketing" element={<AdminRoute><MarketingPage /></AdminRoute>} />
                <Route path="/payroll/gaji" element={<AdminRoute><GajiBulananPage /></AdminRoute>} />
                <Route path="/payroll/slip" element={<AdminRoute><SlipGajiPage /></AdminRoute>} />
                <Route path="/payroll/qlola" element={<AdminRoute><QlolaPage /></AdminRoute>} />

                {/* ROUTING MILIK SENDIRI (Marketing & CS) */}
                <Route path="/tim" element={<TimRoute><TimPage /></TimRoute>} />
                <Route path="/saya/penjualan" element={<SayaRoute><PenjualanSayaPage /></SayaRoute>} />
                <Route path="/saya/slip" element={<AkunSayaRoute><SlipSayaPage /></AkunSayaRoute>} />
                <Route path="/saya/sandi" element={<AkunSayaRoute><GantiSandiPage /></AkunSayaRoute>} />

                {/* ROUTING PRINT STATION */}
                <Route path="/print/kirim" element={<PrintStationRoute><KirimBerkasPage /></PrintStationRoute>} />
                <Route path="/print/antrean" element={<PrintStationRoute><AntreanCetakPage /></PrintStationRoute>} />

                {/* ROUTING SISTEM */}
                <Route path="/settings" element={<AdminRoute><SettingsPage /></AdminRoute>} />
                
                {/* Fallback jika URL tidak ditemukan (404) */}
                <Route path="*" element={
                  <div className="flex flex-col items-center justify-center h-[80vh]">
                    <h1 className="font-mono text-4xl font-semibold text-stone-300 mb-4">404</h1>
                    <p className="text-stone-600 font-medium">Halaman Tidak Ditemukan</p>
                  </div>
                } />
              </Routes>
              </AreaHalaman>
            </Layout>
          </ProtectedRoute>
        } />
      </Routes>
    </Router>
  );
}