import React, { useState, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, KeyRound, FileText, BookOpen, CalendarDays, Receipt, Banknote, ClipboardSignature, ScrollText, Settings, LogOut, Menu, X, ChevronDown, Search, Users, SquarePen, FolderOpen, Send, ListChecks, Wallet, Fingerprint, CalendarCheck, Clock, CalendarRange, HandCoins, FileCheck, Download, FileSpreadsheet, ChartColumn, Award, Tags, Landmark, AlarmClock, MapPin } from 'lucide-react';
import { createPortal } from 'react-dom';
import { signOutLocal } from '../lib/auth';
import { useNotifikasi } from '../lib/notifikasi';
import { LAMA_KELUAR } from '../lib/animasiKeluar';
import { usePasangAplikasi, pasangAplikasi } from '../lib/pasangAplikasi';
import { TombolLonceng, PanelNotifikasi, NotifikasiMasuk } from './Lonceng';

const NAMA_PERAN = { ADMIN: 'Admin', KEUANGAN: 'Keuangan', 'POS BUOL': 'Pos Buol', MARKETING: 'Marketing', CS: 'Counter Sales', KARYAWAN: 'Karyawan', 'KEPALA POS': 'Kepala Pos' };
const MENU_PANJANG = 14; // menu sepanjang ini dilipat per kelompok dan diberi kotak cari
const lipatanTersimpan = () => { try { return JSON.parse(localStorage.getItem('menuTerbuka')) || {}; } catch { return {}; } };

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

  // SAKTI: Kelompok menu yang dibuka atau dilipat diingat di perangkat ini. Kelompok halaman yang sedang dibuka selalu terbuka
  // sampai dilipat sendiri.
  const [lipatan, setLipatan] = useState(lipatanTersimpan);
  const [cariMenu, setCariMenu] = useState('');
  const aturLipatan = (judul, terbuka) => {
    const baru = { ...lipatan, [judul]: terbuka };
    setLipatan(baru);
    localStorage.setItem('menuTerbuka', JSON.stringify(baru));
  };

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

  // SAKTI: Marketing & CS melihat penjualan dan slip gajinya sendiri, dan Print Station; ADMIN & POS melihat Print Station di samping menu lain
  const adalahStafCetak = ['MARKETING', 'CS'].includes(userRole);

  const adalahKepalaPos = userRole === 'KEPALA POS', memantau = localStorage.getItem('adminPantau') === 'YA';
  const AKUN_SAYA = [{ path: '/saya/slip', icon: FileCheck, label: 'Slip Gaji Saya' }, { path: '/saya/sandi', icon: KeyRound, label: 'Ganti Kata Sandi' }];

  let menuSections = adalahKepalaPos ? [
    { title: 'Tim Saya', items: [{ path: '/tim', icon: LayoutDashboard, label: 'Penjualan Pos' }] },
    { title: 'Milik Saya', items: AKUN_SAYA }
  ] : adalahStafCetak ? [
    ...(memantau ? [{ title: 'Tim Saya', items: [{ path: '/tim', icon: LayoutDashboard, label: 'Penjualan Tim' }] }] : []),
    {
      title: "Milik Saya",
      items: [
        { path: '/saya/penjualan', icon: ChartColumn, label: 'Penjualan Saya' },
        ...AKUN_SAYA
      ]
    },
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

  const adminName = localStorage.getItem('adminName') || 'Pengguna';
  const aktif = (item) => currentPath.startsWith(item.path) || (currentPath === '/' && item.path === '/dashboard');
  const menuPanjang = menuSections.reduce((n, s) => n + s.items.length, 0) > MENU_PANJANG;
  const kata = cariMenu.trim().toLowerCase();
  const hasilCari = kata ? menuSections.flatMap((s) => s.items.filter((i) => `${i.label} ${s.title}`.toLowerCase().includes(kata))) : [];
  const tautan = (item, judul) => {
    const Icon = item.icon;
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={() => { setIsMobileMenuOpen(false); setCariMenu(''); if (menuPanjang && judul !== undefined && lipatan[judul] === false) aturLipatan(judul, true); }}
        aria-current={aktif(item) ? 'page' : undefined}
        className={aktif(item) ? 'ui-nav-link-active' : 'ui-nav-link'}
      >
        <Icon className={`w-4 h-4 flex-shrink-0 ${aktif(item) ? 'text-brand-fg' : 'text-stone-400'}`} />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="flex h-dvh bg-latar text-stone-900 overflow-hidden supports-[overflow:clip]:overflow-clip relative">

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

      {panelNotif && <PanelNotifikasi notif={notif} kosong={userRole === 'ADMIN' ? 'Tidak ada berkas atau permohonan cuti yang menunggu.' : adalahKepalaPos ? 'Belum ada kabar tentang cuti atau slip gaji Anda.' : adalahStafCetak ? 'Belum ada kabar tentang berkas, cuti, atau slip gaji Anda.' : 'Belum ada kabar tentang berkas atau cuti Anda.'} onTutup={tutupPanel} />}
      {!panelNotif && <NotifikasiMasuk masuk={notif.masuk} onTutup={notif.tutupMasuk} />}

      {/* Selalu terpasang supaya memudar bersamaan dengan menu yang bergeser, bukan hilang mendadak */}
      <div
        data-latar-menu
        className={`fixed inset-0 bg-stone-950/40 z-[90] lg:hidden transition-opacity duration-300 ease-out motion-reduce:transition-none ${isMobileMenuOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsMobileMenuOpen(false)}
      />

      <div className={`fixed inset-y-0 left-0 z-[100] w-64 h-dvh bg-stone-900 border-r border-stone-800 flex flex-col flex-shrink-0 transform transition-transform duration-300 ease-out motion-reduce:transition-none lg:static lg:translate-x-0 ${isMobileMenuOpen ? 'translate-x-0 shadow-xl' : '-translate-x-full'}`}>

        <div className="h-18 px-5 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center">
            <img src="/logo-192.png" alt="" width="44" height="44" className="w-11 h-11 mr-3 flex-shrink-0 rounded-full ring-2 ring-white" />
            <div>
              <h1 className="text-[15px] font-extrabold text-white tracking-tight leading-tight">MARISKO.APP</h1>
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

        {menuPanjang && (
          <div className="relative flex-shrink-0 px-3 pb-2">
            <Search aria-hidden="true" className="absolute left-6 top-3 w-4 h-4 text-stone-400 pointer-events-none" />
            <input
              type="search" value={cariMenu} onChange={(e) => setCariMenu(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setCariMenu(''); if (e.key === 'Enter' && hasilCari.length) { navigate(hasilCari[0].path); setCariMenu(''); setIsMobileMenuOpen(false); } }}
              placeholder="Cari menu" aria-label="Cari menu" autoComplete="off" className="ui-nav-cari"
            />
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto ui-scroll-gelap px-3 py-2">
          <nav aria-label="Menu utama" className="flex flex-col gap-1">
            {kata ? (
              hasilCari.length ? hasilCari.map((item) => tautan(item)) : <p className="px-2.5 py-3 text-sm text-stone-400">Tidak ada menu yang cocok.</p>
            ) : menuSections.map((section, idx) => {
              // Kelompok pertama berisi satu menu (Dashboard), jadi langsung ditampilkan tanpa judul
              if (section.items.length === 1 && idx === 0) return tautan(section.items[0]);
              const terbuka = !menuPanjang || (lipatan[section.title] ?? section.items.some(aktif));
              return (
                <div key={section.title} className={menuPanjang ? '' : 'mt-3'}>
                  {menuPanjang ? (
                    <button type="button" aria-expanded={terbuka} onClick={() => aturLipatan(section.title, !terbuka)} className="ui-nav-grup">
                      <span className="flex items-center gap-2">{section.title}{!terbuka && section.items.some(aktif) && <span className="w-1.5 h-1.5 rounded-full bg-brand"></span>}</span>
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 motion-reduce:transition-none ${terbuka ? '' : '-rotate-90'}`} />
                    </button>
                  ) : <p className="px-2.5 mb-1.5 text-[13px] font-semibold text-stone-400">{section.title}</p>}
                  <div className={`grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none ${terbuka ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div inert={!terbuka} className="overflow-hidden">
                      <div className="flex flex-col gap-0.5 pt-0.5 pb-2">{section.items.map((item) => tautan(item, section.title))}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </nav>
        </div>

        <div className="flex-shrink-0 p-3 border-t border-stone-800 flex flex-col gap-2.5">
          {bisaDipasang && (
            <button onClick={() => { setIsMobileMenuOpen(false); pasangAplikasi(); }} className="ui-nav-btn w-full h-10">
              <Download className="w-4 h-4" />
              <span>Pasang Aplikasi</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 pl-1.5">
            <span aria-hidden="true" className="flex items-center justify-center w-9 h-9 flex-shrink-0 rounded-full bg-white/10 text-sm font-bold text-white">{adminName.trim().charAt(0).toUpperCase()}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate" title={adminName}>{adminName}</p>
              <p className="text-xs text-stone-400 truncate">{NAMA_PERAN[userRole] || userRole}</p>
            </div>
            <button type="button" onClick={() => { setIsMobileMenuOpen(false); setShowLogoutModal(true); }} aria-label="Keluar Aplikasi" className="ui-nav-btn h-9 px-3 text-[13px]">
              <LogOut className="w-3.5 h-3.5" /> Keluar
            </button>
          </div>
        </div>
      </div>

      {/* SAKTI: Hanya area isi yang boleh bergulir. Ia harus "relative": isian tersembunyi (sr-only) menempel ke
          leluhur terdekat yang relative, dan bila itu <main>, browser HP menggeser seluruh halaman saat foto dipilih
          (bilah atas hilang, bawah jadi putih). overflow-clip mencegah <main> digeser oleh apa pun. */}
      <main className="flex-1 min-w-0 h-dvh overflow-hidden supports-[overflow:clip]:overflow-clip relative flex flex-col bg-latar">

        <div className="lg:hidden flex items-center justify-between h-14 px-4 bg-stone-900 border-b border-stone-800 flex-shrink-0 z-40">
          <div className="flex items-center">
            <img src="/logo-192.png" alt="" width="36" height="36" className="w-9 h-9 mr-3 flex-shrink-0 rounded-full ring-2 ring-white" />
            <div>
              <h1 className="text-sm font-extrabold text-white tracking-tight leading-none">MARISKO.APP</h1>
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

        <div className="relative flex-1 min-h-0 w-full overflow-y-auto ui-scroll-thin p-4 md:px-8 md:py-7">
          {children}
        </div>
      </main>
    </div>
  );
}
