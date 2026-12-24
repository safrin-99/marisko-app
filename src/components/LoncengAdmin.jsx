import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Printer, CalendarDays, RefreshCw, AlertCircle, X } from 'lucide-react';

// SAKTI: Tampilan notifikasi khusus ADMIN: tombol lonceng, panel daftar, dan pemberitahuan yang muncul saat ada yang baru.
// Datanya dari lib/notifikasiAdmin.js. Tombol dipasang dua kali di Layout (menu samping & bilah atas HP), panelnya satu.
const IKON = { berkas: Printer, cuti: CalendarDays };
const LAMA_MUNCUL = 10 * 1000;

const waktuLalu = (ms) => {
  const menit = Math.floor((Date.now() - ms) / 60000);
  if (menit < 1) return 'Baru saja';
  if (menit < 60) return `${menit} menit yang lalu`;
  if (menit < 1440) return `${Math.floor(menit / 60)} jam yang lalu`;
  return `${Math.floor(menit / 1440)} hari yang lalu`;
};

export function TombolLonceng({ jumlah, terbuka, onClick, className = '' }) {
  return (
    <button type="button" onClick={onClick} aria-expanded={terbuka} aria-label={jumlah > 0 ? `Notifikasi, ${jumlah} baru` : 'Notifikasi'} className={`ui-nav-icon relative ${className}`}>
      <Bell className="w-5 h-5" />
      {jumlah > 0 && (
        <span aria-hidden="true" className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-brand text-brand-fg text-[11px] leading-4 font-semibold tabular-nums text-center">{jumlah > 9 ? '9+' : jumlah}</span>
      )}
    </button>
  );
}

export function PanelNotifikasi({ notif, onTutup }) {
  const { daftar, gagal, dilihat, periksa } = notif;
  useEffect(() => {
    const tombol = (e) => { if (e.key === 'Escape') onTutup(); };
    document.addEventListener('keydown', tombol);
    return () => document.removeEventListener('keydown', tombol);
  }, [onTutup]);

  return createPortal(
    <>
      <div className="fixed inset-0 z-[110]" onClick={onTutup}></div>
      <div role="dialog" aria-label="Notifikasi" className="ui-card fixed z-[111] top-16 inset-x-3 lg:inset-x-auto lg:left-4 lg:w-96 max-h-[calc(100dvh-5rem)] flex flex-col overflow-hidden shadow-xl font-sans animate-page-in motion-reduce:animate-none">
        <div className="flex items-center justify-between gap-3 pl-5 pr-3 py-2.5 border-b border-stone-200">
          <h3 className="ui-card-title"><Bell className="w-4 h-4 text-stone-500" /> Notifikasi</h3>
          <button type="button" onClick={onTutup} aria-label="Tutup notifikasi" className="ui-btn-icon"><X className="w-4 h-4" /></button>
        </div>
        {daftar === null ? (
          gagal
            ? <div className="ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.<button type="button" onClick={periksa} className="ui-btn-sm mt-3 mx-auto flex"><RefreshCw className="w-3.5 h-3.5" /> Coba Lagi</button></div>
            : <div className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</div>
        ) : daftar.length === 0 ? (
          <div className="ui-empty">Tidak ada berkas atau permohonan cuti yang menunggu.</div>
        ) : (
          <ul className="overflow-y-auto ui-scroll-thin divide-y divide-stone-100">
            {daftar.map((n) => {
              const Ikon = IKON[n.jenis];
              const baru = n.waktu > dilihat;
              return (
                <li key={n.id}>
                  <Link to={n.tujuan} onClick={onTutup} className="ui-tr flex items-start gap-3.5 px-5 py-3">
                    <span className="w-9 h-9 bg-stone-100 rounded-lg flex items-center justify-center flex-shrink-0 text-stone-600"><Ikon className="w-4 h-4" /></span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold text-stone-900 uppercase break-words">{n.nama}</span>
                      <span className="block text-[13px] text-stone-700">{n.judul}</span>
                      <span className="block mt-0.5 text-xs text-stone-500">{n.rincian}, {waktuLalu(n.waktu).toLowerCase()}</span>
                    </span>
                    {baru && <span className="ui-badge-warning normal-case tracking-normal flex-shrink-0">Baru</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </>,
    document.body
  );
}

export function NotifikasiMasuk({ masuk, onTutup }) {
  const { pathname } = useLocation();
  // Di halaman Cuti, admin sedang memasukkan/melihat permohonannya sendiri: cukup angka di lonceng
  const tampil = masuk && !(masuk.item.jenis === 'cuti' && pathname === '/cuti');
  useEffect(() => {
    if (!masuk) return undefined;
    const pewaktu = setTimeout(onTutup, LAMA_MUNCUL);
    return () => clearTimeout(pewaktu);
  }, [masuk, onTutup]);

  if (!tampil) return null;
  const { item, lainnya } = masuk;
  const Ikon = IKON[item.jenis];
  return createPortal(
    <div role="status" className="fixed top-4 inset-x-3 sm:inset-x-auto sm:right-4 sm:w-96 z-[99997] flex items-start gap-2 p-2 bg-white border border-stone-200 rounded-xl shadow-xl font-sans animate-page-in motion-reduce:animate-none">
      <Link to={item.tujuan} onClick={onTutup} className="flex-1 min-w-0 flex items-start gap-3 p-2 rounded-lg transition-colors hover:bg-stone-50">
        <span className="w-9 h-9 bg-brand rounded-lg flex items-center justify-center flex-shrink-0 text-brand-fg"><Ikon className="w-4 h-4" /></span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-stone-900">{item.judul}</span>
          <span className="block text-[13px] text-stone-600 break-words">{item.nama}, {item.rincian}</span>
          {lainnya > 0 && <span className="block mt-0.5 text-xs text-stone-500">dan {lainnya} notifikasi lainnya</span>}
        </span>
      </Link>
      <button type="button" onClick={onTutup} aria-label="Tutup pemberitahuan" className="ui-btn-icon border-transparent"><X className="w-4 h-4" /></button>
    </div>,
    document.body
  );
}
