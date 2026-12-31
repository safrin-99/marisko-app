import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Printer, CalendarDays, FileCheck, RefreshCw, AlertCircle, X } from 'lucide-react';

// SAKTI: Tampilan notifikasi: tombol lonceng, panel daftar, dan pemberitahuan yang muncul saat ada yang baru.
// Datanya dari lib/notifikasi.js. Tombol dipasang dua kali di Layout (menu samping & bilah atas HP), panelnya satu.
const IKON = { berkas: Printer, cuti: CalendarDays, slip: FileCheck };
const LAMA_MUNCUL = 10 * 1000;
const TOMBOL_TUTUP = 'inline-flex items-center justify-center w-8 h-8 flex-shrink-0 rounded-md text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900';

const waktuLalu = (ms) => {
  const menit = Math.floor((Date.now() - ms) / 60000);
  if (menit < 1) return 'Baru saja';
  if (menit < 60) return `${menit} menit lalu`;
  if (menit < 1440) return `${Math.floor(menit / 60)} jam lalu`;
  return `${Math.floor(menit / 1440)} hari lalu`;
};

// Kabar tanpa halaman tujuan (mis. cuti untuk Marketing) tampil sebagai teks biasa
const Baris = ({ tujuan, onClick, children, ...props }) => (tujuan
  ? <Link to={tujuan} onClick={onClick} {...props}>{children}</Link>
  : <div {...props}>{children}</div>);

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

export function PanelNotifikasi({ notif, kosong, onTutup }) {
  const { daftar, gagal, dilihat, periksa } = notif;
  useEffect(() => {
    const tombol = (e) => { if (e.key === 'Escape') onTutup(); };
    document.addEventListener('keydown', tombol);
    return () => document.removeEventListener('keydown', tombol);
  }, [onTutup]);

  return createPortal(
    <>
      <div className="fixed inset-0 z-[110]" onClick={onTutup}></div>
      <div role="dialog" aria-label="Notifikasi" data-keluar className="ui-card fixed z-[111] top-16 inset-x-3 lg:inset-x-auto lg:left-3 lg:w-72 max-h-[min(24rem,calc(100dvh-5rem))] flex flex-col overflow-hidden shadow-xl font-sans animate-page-in motion-reduce:animate-none">
        <div className="flex items-center justify-between gap-3 pl-3.5 pr-1.5 py-1 border-b border-stone-200">
          <h3 className="text-[13px] font-semibold text-stone-900">Notifikasi</h3>
          <button type="button" onClick={onTutup} aria-label="Tutup notifikasi" className={TOMBOL_TUTUP}><X className="w-4 h-4" /></button>
        </div>
        {daftar === null ? (
          gagal
            ? <div className="ui-empty !px-4 !py-6 !text-[13px]"><AlertCircle className="w-5 h-5 mx-auto mb-2 text-red-700" /> Gagal terhubung ke server database.<button type="button" onClick={periksa} className="ui-btn-sm mt-3 mx-auto flex"><RefreshCw className="w-3.5 h-3.5" /> Coba Lagi</button></div>
            : <div className="ui-empty !px-4 !py-6 !text-[13px]"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-stone-400" /> Memuat data...</div>
        ) : daftar.length === 0 ? (
          <div className="ui-empty !px-4 !py-6 !text-[13px]">{kosong}</div>
        ) : (
          <ul className="overflow-y-auto ui-scroll-thin divide-y divide-stone-100">
            {daftar.map((n) => {
              const Ikon = IKON[n.jenis];
              const baru = n.waktu > dilihat;
              return (
                <li key={n.id}>
                  <Baris tujuan={n.tujuan} onClick={onTutup} title={n.judul} className="ui-tr flex items-start gap-2.5 px-3.5 py-2">
                    <Ikon aria-hidden="true" className="w-4 h-4 mt-0.5 flex-shrink-0 text-stone-500" />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13px] font-semibold text-stone-900 truncate">{n.utama}</span>
                      <span className="block text-xs text-stone-500 break-words">{n.ringkas}, {waktuLalu(n.waktu).toLowerCase()}</span>
                    </span>
                    {baru && <span data-baru className="w-2 h-2 mt-1.5 rounded-full bg-amber-600 flex-shrink-0"><span className="sr-only">Baru</span></span>}
                  </Baris>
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
  const tampil = masuk && masuk.item.diamDi !== pathname;
  useEffect(() => {
    if (!masuk) return undefined;
    const pewaktu = setTimeout(onTutup, LAMA_MUNCUL);
    return () => clearTimeout(pewaktu);
  }, [masuk, onTutup]);

  if (!tampil) return null;
  const { item, lainnya } = masuk;
  const Ikon = IKON[item.jenis];
  return createPortal(
    <div role="status" data-keluar className="fixed top-4 inset-x-3 sm:inset-x-auto sm:right-4 sm:w-72 z-[99997] flex items-start p-1 bg-white border border-stone-200 rounded-xl shadow-xl font-sans animate-page-in motion-reduce:animate-none">
      <Baris tujuan={item.tujuan} onClick={onTutup} className="flex-1 min-w-0 flex items-start gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors hover:bg-stone-50">
        <span className="w-7 h-7 bg-brand rounded-md flex items-center justify-center flex-shrink-0 text-brand-fg"><Ikon className="w-4 h-4" /></span>
        <span className="min-w-0">
          <span className="block text-[13px] font-semibold text-stone-900">{item.judul}</span>
          <span className="block text-xs text-stone-600 break-words">{item.isi}</span>
          {lainnya > 0 && <span className="block mt-0.5 text-xs text-stone-500">dan {lainnya} notifikasi lainnya</span>}
        </span>
      </Baris>
      <button type="button" onClick={onTutup} aria-label="Tutup pemberitahuan" className={TOMBOL_TUTUP}><X className="w-4 h-4" /></button>
    </div>,
    document.body
  );
}
