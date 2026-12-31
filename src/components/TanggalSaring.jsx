import React, { useId, useRef } from 'react';
import TombolHapusIsi from './TombolHapusIsi';

// Saringan tanggal di atas tabel: "Dari" atau "Sampai". onChange menerima 'YYYY-MM-DD', atau '' saat dikosongkan.
export default function TanggalSaring({ label, value, onChange }) {
  const id = useId(), kotak = useRef(null);
  return (
    <div className="flex items-center gap-2 w-full sm:w-auto">
      <label htmlFor={id} className="ui-filter-label">{label}:</label>
      <div className="relative flex-1 sm:flex-none">
        <input ref={kotak} id={id} type="date" value={value} onChange={(e) => onChange(e.target.value)} className={`ui-filter-date ${value ? 'pr-9' : ''}`} />
        {value && <TombolHapusIsi label={`Hapus tanggal ${label.toLowerCase()}`} onClick={() => { onChange(''); kotak.current?.focus(); }} />}
      </div>
    </div>
  );
}
