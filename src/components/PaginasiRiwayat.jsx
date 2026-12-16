import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatRupiah } from '../lib/angka';

// Penomoran halaman di bawah tabel riwayat (pola yang sama dengan Data SPA). `riwayat` = hasil useRiwayatHalaman.
export default function PaginasiRiwayat({ riwayat }) {
  const { dari, sampai, total, adaSebelumnya, adaBerikutnya, isLoading, setHalaman } = riwayat;
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-stone-200">
      <p className="text-xs text-stone-500 tabular-nums">Menampilkan <b className="text-stone-900">{dari}–{sampai}</b> dari <b className="text-stone-900">{formatRupiah(total)}</b> data</p>
      <div className="flex items-center gap-2">
        <button onClick={() => setHalaman((h) => h - 1)} disabled={!adaSebelumnya || isLoading} className={`ui-btn-sm flex-1 sm:flex-none ${!adaSebelumnya ? 'opacity-60 pointer-events-none' : ''}`}>
          <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
        </button>
        <button onClick={() => setHalaman((h) => h + 1)} disabled={!adaBerikutnya || isLoading} className={`ui-btn-sm flex-1 sm:flex-none ${!adaBerikutnya ? 'opacity-60 pointer-events-none' : ''}`}>
          Selanjutnya <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
