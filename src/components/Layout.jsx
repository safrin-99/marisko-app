import React, { useState, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FileText, BookOpen, CalendarDays, Receipt, Banknote, ClipboardSignature, ScrollText, Settings, LogOut, Menu, X, Users, SquarePen, FolderOpen, Send, ListChecks, Wallet, Fingerprint, CalendarCheck, Clock, CalendarRange, HandCoins, FileCheck, Download, FileSpreadsheet, ChartColumn, Award, Tags, Landmark, AlarmClock, MapPin } from 'lucide-react';
import { createPortal } from 'react-dom';
import { signOutLocal } from '../lib/auth';
import { useNotifikasi } from '../lib/notifikasi';
import { LAMA_KELUAR } from '../lib/animasiKeluar';
import { usePasangAplikasi, pasangAplikasi } from '../lib/pasangAplikasi';
import { TombolLonceng, PanelNotifikasi, NotifikasiMasuk } from './Lonceng';

export default function Layout({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;
  
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLogoutClosing, setIsLogoutClosing] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const userRole = localStorage.getItem('adminRole')?.toUpperCase() || '';

  // SAKTI: ADMIN melihat pekerjaan yang menunggu; akun lain hanya kabar berkas & cutinya sendiri
  const notif = useNotifikasi(userRole);
  const { bisa: bisaDipasang } = usePasangAplikasi();
  const [panelNotif, setPanelNotif] = useState(false);
  const { tandaiDilihat } = notif;
  // Tanda "Baru" tetap terlihat selama panel terbuka, dan dianggap sudah dilihat saat panel ditutup
  const tutupPanel = useCallback(() => { setPanelNotif(false); tandaiDilihat(); }, [tandaiDilihat]);
  const bukaPanel = () => { setIsMobileMenuOpen(false); notif.tutupMasuk(); notif.periksa(); setPanelNotif(true); };
  const lonceng = (className) => userRole && (
    <TombolLonceng jumlah={panelNotif ? 0 : notif.jumlahBaru} terbuka={panelNotif} onClick={bukaPanel} className={className} />
  );

  const handleConfirmLogout = async () => {
    await signOutLocal();
    navigate('/login');
  };

  // Popup keluar ditutup dengan animasi dulu (sama dengan durasi .ui-modal-closing), baru aksinya dijalankan
  const closeLogoutModal = (afterClose) => {
    if (isLogoutClosing) return;
    setIsLogoutClosing(true);
    setTimeout(() => {
      setShowLogoutModal(false);
      setIsLogoutClosing(false);
      if (afterClose) afterClose();
    }, LAMA_KELUAR);
  };

  // SAKTI: Marketing & CS hanya melihat Print Station (belum punya dashboard sendiri); ADMIN & POS melihatnya di samping menu lain
  const adalahStafCetak = ['MARKETING', 'CS'].includes(userRole);

  let menuSections = adalahStafCetak ? [
    {
      title: "Print Station",
      items: [
        { path: '/print/kirim', icon: Send, label: 'Kirim Berkas' },
        { path: '/print/antrean', icon: ListChecks, label: 'Status Antrean' }
      ]
    }
  ] : [
    {
      title: "Ringkasan",
      items: [
        { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' }
      ]
    },
    {
      title: "Modul Utama",
      items: [
        ...(userRole !== 'KARYAWAN' ? [{ path: '/bastk', icon: FileText, label: 'Dokumen BASTK' }] : []),
        ...(userRole !== 'KARYAWAN' ? [{ path: '/buku-servis', icon: BookOpen, label: 'Buku Servis' }] : []),
        // SAKTI: Cuti & Izin hanya untuk ADMIN dan KARYAWAN (POS dan KEUANGAN tidak)
        ...(!['POS BUOL', 'KEUANGAN'].includes(userRole) ? [{ path: '/cuti', icon: CalendarDays, label: 'Cuti & Izin' }] : []),
        ...(userRole === 'ADMIN' ? [{ path: '/karyawan', icon: Users, label: 'Data Karyawan' }] : [])
      ]
    }
  ];

  if (['ADMIN', 'POS BUOL', 'KEUANGAN'].includes(userRole)) {
    menuSections.push(
      {
        title: "Modul Keuangan",
        items: [
          { path: '/kwitansi-kredit', icon: Receipt, label: 'Kwitansi Kredit' },
          { path: '/kwitansi-cash', icon: Banknote, label: 'Kwitansi Cash' },
          { path: '/kwitansi-indent', icon: ClipboardSignature, label: 'Kwitansi Indent' },
          { path: '/nota', icon: ScrollText, label: 'Nota & Laporan' }
        ]
      },
      // SAKTI: Modul Penjualan hanya untuk ADMIN Induk (POS tidak; database juga menolak)
      ...(userRole === 'ADMIN' ? [{
        title: "Modul Penjualan",
        items: [
          { path: '/penjualan/input-spa', icon: SquarePen, label: 'Input SPA' },
          { path: '/penjualan/data-spa', icon: FolderOpen, label: 'Data SPA' },
          { path: '/penjualan/impor', icon: FileSpreadsheet, label: 'Impor Excel' },
          { path: '/penjualan/laporan', icon: ChartColumn, label: 'Laporan Penjualan' },
          { path: '/penjualan/insentif', icon: Award, label: 'Insentif Penjualan' },
          { path: '/penjualan/tarif', icon: Tags, label: 'Tarif Insentif' },
          { path: '/penjualan/leasing', icon: Landmark, label: 'Daftar Leasing' }
        ]
      }] : []),
      // SAKTI: Modul Payroll hanya untuk ADMIN (database juga menolak peran lain)
      ...(userRole === 'ADMIN' ? [{
        title: "Modul Payroll",
        items: [
          { path: '/payroll/master', icon: Wallet, label: 'Master Gaji' },
          { path: '/payroll/absensi', icon: Fingerprint, label: 'Absensi' },
          { path: '/payroll/jam', icon: AlarmClock, label: 'Jam Kerja' },
          { path: '/payroll/rekap', icon: CalendarCheck, label: 'Rekap Absen' },
          { path: '/payroll/lembur', icon: Clock, label: 'Lembur' },
          { path: '/payroll/cuti', icon: CalendarRange, label: 'Rekap Cuti' },
          { path: '/payroll/marketing', icon: MapPin, label: 'Marketing' },
          { path: '/payroll/gaji', icon: HandCoins, label: 'Gaji Bulanan' },
          { path: '/payroll/slip', icon: FileCheck, label: 'Slip Gaji' },
          { path: '/payroll/qlola', icon: Landmark, label: 'Transfer QLola' }
        ]
      }] : []),
      {
        title: "Print Station",
        items: [
          { path: '/print/kirim', icon: Send, label: 'Kirim Berkas' },
          { path: '/print/antrean', icon: ListChecks, label: 'Antrean Cetak' }
        ]
      }
    );
  }

  // SAKTI: Logo & TTD hanya boleh diubah ADMIN (database juga menolak peran lain)
  if (userRole === 'ADMIN') {
    menuSections.push(
      {
        title: "Sistem",
        items: [
          { path: '/settings', icon: Settings, label: 'Pengaturan Akun' }
        ]
      }
    );
  }

  return (
    <div className="flex h-dvh bg-stone-50 text-stone-900 overflow-hidden supports-[overflow:clip]:overflow-clip relative">

      {showLogoutModal && createPortal(
        <div className={`ui-overlay ${isLogoutClosing ? 'ui-overlay-closing' : ''}`}>
          <div className={`ui-modal max-w-sm ${isLogoutClosing ? 'ui-modal-closing' : ''}`}>
            <div className="flex flex-col items-center text-center">
              <div className="ui-modal-icon-danger">
                <LogOut className="w-6 h-6" />
              </div>
              <h3 className="ui-modal-title">Keluar dari Aplikasi?</h3>
              <p className="ui-modal-text">Anda harus login kembali untuk mengakses sistem MARISKO.</p>
              <div className="flex w-full gap-3">
                <button onClick={() => closeLogoutModal()} className="ui-btn-secondary flex-1">
                  Batal
                </button>
                <button onClick={() => closeLogoutModal(handleConfirmLogout)} className="ui-btn-danger flex-1">
                  Ya, Keluar
                </button>
              </div>
            </div>
          </div>
        </div>, document.body
      )}

      {panelNotif && <PanelNotifikasi notif={notif} kosong={userRole === 'ADMIN' ? 'Tidak ada berkas atau permohonan cuti yang menunggu.' : 'Belum ada kabar tentang berkas atau cuti Anda.'} onTutup={tutupPanel} />}
      {!panelNotif && <NotifikasiMasuk masuk={notif.masuk} onTutup={notif.tutupMasuk} />}

      {/* Selalu terpasang supaya memudar bersamaan dengan menu yang bergeser, bukan hilang mendadak */}
      <div
        data-latar-menu
        className={`fixed inset-0 bg-stone-950/40 z-[90] lg:hidden transition-opacity duration-300 ease-out motion-reduce:transition-none ${isMobileMenuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsMobileMenuOpen(false)}
      />

      <div className={`fixed inset-y-0 left-0 z-[100] w-64 h-dvh bg-stone-900 border-r border-stone-800 flex flex-col flex-shrink-0 transform transition-transform duration-300 ease-out motion-reduce:transition-none lg:static lg:translate-x-0 ${isMobileMenuOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'}`}>

        <div className="h-16 px-5 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center">
            <div className="w-9 h-9 bg-brand rounded-lg flex items-center justify-center mr-3 text-brand-fg font-semibold text-lg">M</div>
            <div>
              <h1 className="text-[15px] font-semibold text-white tracking-tight leading-tight">MARISKO.APP</h1>
              <p className="text-xs font-medium text-stone-400 mt-0.5">CV. Marisko Perkasa</p>
            </div>
          </div>
          <button
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Tutup menu"
            className="lg:hidden ui-nav-icon -mr-2"
          >
            <X className="w-5 h-5" />
          </button>
          {lonceng('hidden lg:inline-flex -mr-2')}
        </div>

        <div className="flex-1 overflow-y-auto ui-scroll-thin px-3 py-3">
          <nav className="flex flex-col gap-5">
            {menuSections.map((section, idx) => (
              <div key={idx}>
                <div className="px-2.5 mb-1.5 ui-nav-caption">
                  {section.title}
                </div>
                <div className="flex flex-col gap-1">
                  {section.items.map((item) => {
                    const isActive = currentPath.startsWith(item.path) || (currentPath === '/' && item.path === '/dashboard');
                    const Icon = item.icon;

                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={() => setIsMobileMenuOpen(false)}
                        aria-current={isActive ? 'page' : undefined}
                        className={isActive ? 'ui-nav-link-active' : 'ui-nav-link'}
                      >
                        <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-brand-fg' : 'text-stone-400'}`} />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="flex-shrink-0 p-3 border-t border-stone-800 flex flex-col gap-2.5">
          {bisaDipasang && (
            <button onClick={() => { setIsMobileMenuOpen(false); pasangAplikasi(); }} className="ui-nav-btn w-full h-10">
              <Download className="w-4 h-4" />
              <span>Pasang Aplikasi</span>
            </button>
          )}
          <button onClick={() => setShowLogoutModal(true)} className="ui-nav-btn w-full h-10">
            <LogOut className="w-4 h-4" />
            <span>Keluar Aplikasi</span>
          </button>

          <div className="text-center">
             <p className="text-xs font-medium text-stone-400">© 2026 CV. Marisko Perkasa</p>
          </div>
        </div>
      </div>

      {/* SAKTI: Hanya area isi yang boleh bergulir. Ia harus "relative": isian tersembunyi (sr-only) menempel ke
          leluhur terdekat yang relative, dan bila itu <main>, browser HP menggeser seluruh halaman saat foto dipilih
          (bilah atas hilang, bawah jadi putih). overflow-clip mencegah <main> digeser oleh apa pun. */}
      <main className="flex-1 min-w-0 h-dvh overflow-hidden supports-[overflow:clip]:overflow-clip relative flex flex-col bg-white">

        <div className="lg:hidden flex items-center justify-between h-14 px-4 bg-stone-900 border-b border-stone-800 flex-shrink-0 z-40">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-brand rounded-lg flex items-center justify-center mr-2.5 text-brand-fg font-semibold text-base">M</div>
            <div>
              <h1 className="text-sm font-semibold text-white tracking-tight leading-none">MARISKO.APP</h1>
            </div>
          </div>
          <div className="flex items-center gap-1 -mr-2">
            {lonceng('')}
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="ui-nav-icon"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 w-full overflow-y-auto ui-scroll-thin p-4 md:px-8 md:py-6 bg-white">
          {children}
        </div>
      </main>
    </div>
  );
}
