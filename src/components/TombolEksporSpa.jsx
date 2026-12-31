import React, { useCallback, useState } from 'react';
import { Download } from 'lucide-react';
import { bulanTersimpan, labelBulan } from '../lib/payroll';
import { unduhSpa } from '../lib/unduhSpa';
import Modal from './Modal';
import PilihBulan from './PilihBulan';

// Ekspor Data SPA sebulan dengan model Excel "Data Penjualan" dealer. bulan: bulan yang sedang dibuka halamannya
export default function TombolEksporSpa({ bulan: bulanHalaman, disabled }) {
  const [bulan, setBulan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const tutup = useCallback(() => { setBulan(''); setPesan(''); }, []);
  const ekspor = async () => {
    setSibuk(true); setPesan('');
    try { if (await unduhSpa(bulan)) tutup(); else setPesan(`Belum ada penjualan ${labelBulan(bulan)}.`); } catch { setPesan('File Excel belum bisa dibuat. Periksa koneksi internet lalu coba lagi.'); }
    setSibuk(false);
  };
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setBulan(bulanHalaman || bulanTersimpan())} className="ui-btn-sm"><Download className="w-3.5 h-3.5" /> Ekspor ke Excel</button>
      {bulan && (
        <Modal judul="Ekspor Data Penjualan" keterangan="Susunannya sama dengan Excel Data Penjualan dealer: data Induk dan Pos, rekap leasing, jualan sales, dan dashboard." onTutup={tutup} onSimpan={ekspor} isSubmitting={sibuk} pesan={pesan} labelSimpan="Unduh Excel" labelProses="Menyiapkan...">
          <div className="flex justify-center py-2"><PilihBulan bulan={bulan} onChange={(b) => { setPesan(''); setBulan(b); }} /></div>
        </Modal>
      )}
    </>
  );
}
