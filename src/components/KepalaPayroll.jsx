import React from 'react';
import { RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';

// Kartu judul halaman Payroll: judul, pilihan bulan/tahun, tombol, dan pesan hasil. pesan: { jenis: 'sukses' | 'gagal', teks }
export function KepalaPayroll({ judul, keterangan, pilihan, isLoading, onSegarkan, pesan, tombol, children }) {
  return (
    <div className="ui-card p-5 md:p-7">
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
        <div>
          <h2 className="ui-page-title">{judul}</h2>
          <p className="ui-page-subtitle">{keterangan}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap shrink-0">
          {pilihan}
          <button type="button" onClick={() => onSegarkan()} disabled={isLoading} className="ui-btn-sm"><RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Segarkan Data</button>
          {tombol}
        </div>
      </div>
      {pesan && (
        <div role="status" className={`mt-5 ${pesan.jenis === 'sukses' ? 'ui-alert-neutral' : 'ui-alert-danger'}`}>
          {pesan.jenis === 'sukses' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />} {pesan.teks}
        </div>
      )}
      {children}
    </div>
  );
}

// Kartu pengganti isi halaman selama memuat atau saat gagal
export function KeadaanMuat({ gagal }) {
  return gagal
    ? <div className="ui-card ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.</div>
    : <div role="status" className="ui-card ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</div>;
}
