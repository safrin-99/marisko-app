import React, { useRef } from 'react';
import { Search } from 'lucide-react';
import TombolHapusIsi from './TombolHapusIsi';

// Kotak cari tunggal untuk seluruh aplikasi. Tombol X muncul setelah ada ketikan dan mengosongkannya sekali tekan.
// onChange menerima teksnya langsung. Atribut lain (onKeyDown, autoFocus, aria-*) diteruskan ke input.
export default function KolomCari({ value, onChange, placeholder, label, className = 'w-full sm:w-64', ...lain }) {
  const kotak = useRef(null);
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
      <input ref={kotak} type="text" autoComplete="off" aria-label={label || placeholder} placeholder={placeholder} value={value} {...lain} onChange={(e) => onChange(e.target.value)} className={`ui-search ${value ? 'pr-9' : ''}`} />
      {value && <TombolHapusIsi label="Hapus pencarian" onClick={() => { onChange(''); kotak.current?.focus(); }} />}
    </div>
  );
}
