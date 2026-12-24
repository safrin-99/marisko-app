import React, { useRef } from 'react';
import { FileUp, RefreshCw } from 'lucide-react';

export default function PilihBerkasExcel({ label, sibuk, onPilih }) {
  const isian = useRef(null);
  return (
    <>
      <input ref={isian} type="file" accept=".xls,.xlsx,.csv" aria-label={label} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPilih(f); }} />
      <button type="button" disabled={sibuk} onClick={() => isian.current?.click()} className="ui-btn-primary w-full sm:w-auto shrink-0">
        {sibuk ? <><RefreshCw className="w-4 h-4 animate-spin" /> Membaca file...</> : <><FileUp className="w-4 h-4" /> {label}</>}
      </button>
    </>
  );
}
