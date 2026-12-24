import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { geserBulan, labelBulan, simpanBulan } from '../lib/payroll';

export default function PilihBulan({ bulan, onChange }) {
  const pindah = (langkah) => { const b = geserBulan(bulan, langkah); simpanBulan(b); onChange(b); };
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <button type="button" aria-label="Bulan sebelumnya" onClick={() => pindah(-1)} className="ui-btn-icon"><ChevronLeft className="w-4 h-4" /></button>
      <span aria-live="polite" className="min-w-36 text-center text-sm font-semibold text-stone-900">{labelBulan(bulan)}</span>
      <button type="button" aria-label="Bulan berikutnya" onClick={() => pindah(1)} className="ui-btn-icon"><ChevronRight className="w-4 h-4" /></button>
    </div>
  );
}
