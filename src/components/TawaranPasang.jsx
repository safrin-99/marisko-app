import React from 'react';
import { usePasangAplikasi, pasangAplikasi, tundaPasang } from '../lib/pasangAplikasi';

// Tawaran memasang aplikasi ke layar utama, tampil di bawah layar HP. "Nanti" menyembunyikannya 7 hari.
export default function TawaranPasang() {
  const { banner, iphone } = usePasangAplikasi();
  if (!banner) return null;
  return (
    <div role="region" aria-label="Pasang aplikasi" data-keluar className="pointer-events-auto flex items-center gap-3 p-3 rounded-xl border border-stone-200 bg-white shadow-xl animate-page-in motion-reduce:animate-none">
      <img src="/ikon-192.png" alt="" width="44" height="44" className="w-11 h-11 rounded-lg flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-stone-900">Pasang Marisko</p>
        <p className="text-xs text-stone-600">{iphone ? 'Di Safari, ketuk Bagikan, lalu Tambah ke Layar Utama.' : 'Buka langsung dari layar utama.'}</p>
      </div>
      <button type="button" onClick={tundaPasang} className="ui-btn-sm">{iphone ? 'Tutup' : 'Nanti'}</button>
      {!iphone && <button type="button" onClick={pasangAplikasi} className="ui-btn-primary !h-9 !px-4">Pasang</button>}
    </div>
  );
}
