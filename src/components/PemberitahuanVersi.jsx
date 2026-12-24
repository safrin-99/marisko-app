/* global __VERSI_APP__ -- disuntikkan Vite (define) saat build, lihat vite.config.js */
import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

// SAKTI: Memberi tahu bila ada versi aplikasi yang lebih baru di server. Tab yang sudah lama terbuka
// tetap menjalankan kode lama sampai dimuat ulang — tanpa ini, perbaikan baru tidak terlihat.
// Diperiksa saat tab kembali aktif dan setiap 5 menit. Tidak memuat ulang otomatis agar isian
// yang sedang diketik (mis. form Kirim Berkas) tidak hilang.
const VERSI_INI = typeof __VERSI_APP__ === 'string' ? __VERSI_APP__ : '';
const JEDA_PERIKSA = 5 * 60 * 1000;

export default function PemberitahuanVersi() {
  const [adaBaru, setAdaBaru] = useState(false);

  useEffect(() => {
    if (!VERSI_INI || (VERSI_INI.startsWith('lokal-') && import.meta.env.DEV)) return undefined;
    let aktif = true;
    const periksa = async () => {
      try {
        const r = await fetch(`/versi.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!r.ok) return;
        const { versi } = await r.json();
        if (aktif && versi && versi !== VERSI_INI) setAdaBaru(true);
      } catch { /* offline: coba lagi nanti */ }
    };
    const saatTerlihat = () => { if (document.visibilityState === 'visible') periksa(); };
    periksa();
    const pewaktu = setInterval(periksa, JEDA_PERIKSA);
    document.addEventListener('visibilitychange', saatTerlihat);
    window.addEventListener('focus', periksa);
    return () => {
      aktif = false;
      clearInterval(pewaktu);
      document.removeEventListener('visibilitychange', saatTerlihat);
      window.removeEventListener('focus', periksa);
    };
  }, []);

  if (!adaBaru) return null;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[99998] w-[calc(100%-2rem)] max-w-md flex items-center gap-3 px-4 py-3 rounded-xl border border-stone-200 bg-white shadow-xl">
      <RefreshCw className="w-5 h-5 text-stone-500 flex-shrink-0" />
      <p className="text-sm text-stone-700 flex-1">Versi baru aplikasi tersedia. Muat ulang agar perbaikan terbaru aktif.</p>
      <button type="button" onClick={() => window.location.reload()} className="ui-btn-primary !h-9 !px-4 flex-shrink-0">Muat ulang</button>
    </div>
  );
}
