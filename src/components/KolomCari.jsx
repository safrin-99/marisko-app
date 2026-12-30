import React, { useRef } from 'react';
import { Search, X } from 'lucide-react';

// Kotak cari tunggal untuk seluruh aplikasi. Tombol X muncul setelah ada ketikan dan mengosongkannya sekali tekan.
// onChange menerima teksnya langsung. Atribut lain (onKeyDown, autoFocus, aria-*) diteruskan ke input.
export default function KolomCari({ value, onChange, placeholder, label, className = 'w-full sm:w-64', ...lain }) {
  const kotak = useRef(null);
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
      <input ref={kotak} type="text" autoComplete="off" aria-label={label || placeholder} placeholder={placeholder} value={value} {...lain} onChange={(e) => onChange(e.target.value)} className={`ui-search ${value ? 'pr-9' : ''}`} />
      {value && (
        <button type="button" aria-label="Hapus pencarian" title="Hapus pencarian" onClick={() => { onChange(''); kotak.current?.focus(); }} className="absolute right-0 top-0 w-9 h-9 flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-900">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
