import React, { useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { unduhLaporan } from '../lib/unduhLaporan';

// Tombol yang sama di Rekap Absen dan Gaji Bulanan. onGagal menerima teks kosong saat mulai, atau pesan bila gagal
export default function TombolLaporan({ bulan, disabled, onGagal }) {
  const [sibuk, setSibuk] = useState(false);
  const ekspor = async () => {
    setSibuk(true); onGagal('');
    try { await unduhLaporan(bulan); } catch { onGagal('File Excel belum bisa dibuat. Periksa koneksi internet lalu coba lagi.'); }
    setSibuk(false);
  };
  return <button type="button" onClick={ekspor} disabled={disabled || sibuk} className="ui-btn-sm">{sibuk ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} {sibuk ? 'Menyiapkan...' : 'Ekspor ke Excel'}</button>;
}
