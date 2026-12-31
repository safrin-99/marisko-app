import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import KolomCari from './KolomCari';
import TombolHapusIsi from './TombolHapusIsi';

const JARAK = 6, TEPI = 8, TINGGI_MAKS = 320;
const BUTUH_CARI = 9; // daftar sepanjang ini diberi kotak cari

// Dropdown tunggal untuk seluruh aplikasi. options: [{ value, label, keterangan? }]
// ukuran="form" untuk isian formulir (tinggi 44px), ukuran="filter" untuk baris filter tabel (36px).
// SAKTI: Daftar digambar di luar popup dan tabel (portal), supaya tidak terpotong dan tidak mengubah tinggi popup.
export default function PilihanDropdown({ value, onChange, options, placeholder, ukuran = 'form', className = '', id, label, disabled = false, salah = false, bisaDihapus = false }) {
  const [terbuka, setTerbuka] = useState(false);
  const [cari, setCari] = useState('');
  const [sorot, setSorot] = useState(0);
  const [letak, setLetak] = useState({}); // dihitung sebelum daftar dibuka, supaya kotak cari bisa langsung aktif
  const pemicu = useRef(null), daftar = useRef(null);
  const idDaftar = useId();

  const terpilih = options.find((o) => o.value === value);
  const adaCari = options.length >= BUTUH_CARI;
  const kata = cari.trim().toLowerCase();
  const tampil = kata ? options.filter((o) => `${o.label} ${o.keterangan || ''}`.toLowerCase().includes(kata)) : options;

  const tutup = () => { setTerbuka(false); pemicu.current?.focus({ preventScroll: true }); };
  const pilih = (o) => { tutup(); if (o.value !== value) onChange(o.value); };

  const ukur = useCallback(() => {
    const k = pemicu.current?.getBoundingClientRect();
    if (!k) return;
    const lebar = Math.min(Math.max(k.width, adaCari ? 260 : 160), window.innerWidth - TEPI * 2);
    const bawah = window.innerHeight - k.bottom - JARAK - TEPI, atas = k.top - JARAK - TEPI;
    const perlu = Math.min(TINGGI_MAKS, options.length * 40 + (adaCari ? 56 : 12));
    const keAtas = bawah < perlu && atas > bawah;
    setLetak({ left: Math.max(TEPI, Math.min(k.left, window.innerWidth - TEPI - lebar)), width: lebar, maxHeight: Math.min(TINGGI_MAKS, keAtas ? atas : bawah), ...(keAtas ? { bottom: window.innerHeight - k.top + JARAK, transformOrigin: 'bottom' } : { top: k.bottom + JARAK, transformOrigin: 'top' }) });
  }, [adaCari, options.length]);

  const buka = () => { ukur(); setCari(''); setSorot(Math.max(0, options.findIndex((o) => o.value === value))); setTerbuka(true); };

  useEffect(() => {
    if (!terbuka) return undefined;
    const gulir = (e) => { if (!daftar.current?.contains(e.target)) ukur(); };
    window.addEventListener('resize', ukur); window.addEventListener('scroll', gulir, true);
    return () => { window.removeEventListener('resize', ukur); window.removeEventListener('scroll', gulir, true); };
  }, [terbuka, ukur]);

  useEffect(() => { if (terbuka) daftar.current?.querySelector('[data-sorot]')?.scrollIntoView({ block: 'nearest' }); }, [terbuka, sorot, kata]);

  const tekan = (e) => {
    if (!terbuka) {
      if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); buka(); }
      return;
    }
    const geser = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (geser) { e.preventDefault(); if (tampil.length) setSorot((s) => (s + geser + tampil.length) % tampil.length); }
    else if (e.key === 'Enter' || (e.key === ' ' && !adaCari)) { e.preventDefault(); if (tampil[sorot]) pilih(tampil[sorot]); }
    // Esc hanya menutup daftar, popup di belakangnya tetap terbuka
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tutup(); }
    else if (e.key === 'Tab') tutup();
  };

  // bisaDihapus: untuk saringan tabel, panahnya berganti tombol X selama ada yang dipilih
  const hapus = bisaDihapus && Boolean(value) && !disabled;
  const gaya = ukuran === 'filter' ? 'ui-filter-date' : 'ui-input';
  const aria = { role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': terbuka, 'aria-controls': idDaftar, 'aria-activedescendant': terbuka && tampil[sorot] ? `${idDaftar}-${sorot}` : undefined };

  return (
    <div className={`relative ${className}`}>
      <button ref={pemicu} id={id} type="button" disabled={disabled} aria-label={label} {...aria} onClick={() => (terbuka ? tutup() : buka())} onKeyDown={tekan}
        className={`${gaya} ${hapus ? 'pr-9' : ''} flex items-center justify-between gap-2 text-left cursor-pointer select-none disabled:cursor-not-allowed disabled:bg-stone-100 ${terbuka ? '!border-brand' : salah ? 'border-red-700' : ''}`}>
        <span className={`truncate ${terpilih ? 'text-stone-900 font-medium' : 'text-stone-500'}`}>{terpilih ? terpilih.label : placeholder}</span>
        {!hapus && <ChevronDown className={`w-4 h-4 text-stone-500 transition-transform duration-200 flex-shrink-0 ${terbuka ? 'rotate-180' : ''}`} />}
      </button>
      {hapus && <TombolHapusIsi label={`Hapus ${label || terpilih?.label || 'pilihan'}`} onClick={() => { onChange(''); pemicu.current?.focus(); }} />}
      {terbuka && createPortal(
        <>
          <div className="fixed inset-0 z-[100000]" onClick={(e) => { e.stopPropagation(); tutup(); }}></div>
          <div ref={daftar} className="ui-menu ui-menu-melayang" style={letak} onClick={(e) => e.stopPropagation()}>
            {adaCari && (
              <div className="flex-shrink-0 p-1 pb-1.5">
                {/* Di HP papan ketik tidak langsung muncul menutupi daftar; ketuk kotaknya bila mau mencari */}
                <KolomCari value={cari} onChange={(v) => { setCari(v); setSorot(0); }} label="Cari pilihan" placeholder="Ketik untuk mencari..." className="w-full" autoFocus={window.matchMedia('(pointer: fine)').matches} {...aria} onKeyDown={tekan} />
              </div>
            )}
            <div id={idDaftar} role="listbox" className="min-h-0 overflow-y-auto overscroll-contain ui-scroll-thin space-y-0.5">
              {tampil.length === 0 && <p className="px-2.5 py-3 text-sm text-stone-500">Tidak ada yang cocok.</p>}
              {tampil.map((o, i) => (
                <div key={o.value} id={`${idDaftar}-${i}`} role="option" aria-selected={o.value === value} data-sorot={i === sorot ? '' : undefined} onMouseMove={() => { if (i !== sorot) setSorot(i); }} onClick={() => pilih(o)}
                  className={`${o.value === value ? 'ui-menu-item-active' : 'ui-menu-item'} transition-colors duration-100 ${i === sorot ? 'bg-stone-100 text-stone-900' : 'hover:bg-transparent'}`}>
                  <span className="min-w-0">{o.label}{o.keterangan && <span className="block text-xs font-normal text-stone-500">{o.keterangan}</span>}</span>
                </div>
              ))}
            </div>
          </div>
        </>, document.body)}
    </div>
  );
}
