import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { bersihkanKunci } from '../lib/riwayat';

// SAKTI: Pencari BASTK untuk mengisi "Diterima Dari" & "No. BASTK" di Kwitansi. Mencari di server
// (maks 20 hasil) agar tidak mengunduh seluruh tabel BASTK yang bisa ribuan baris.
//   terpilih : { noSurat, namaKonsumen } | null  -> untuk label tombol
//   onPilih(bastk | null)                         -> dipanggil saat memilih / mengosongkan
const BATAS = 20;

export default function HelperBastk({ terpilih, onPilih }) {
  const [buka, setBuka] = useState(false);
  const [ketik, setKetik] = useState('');
  const [hasil, setHasil] = useState([]);
  const [mencari, setMencari] = useState(false);
  const [gagal, setGagal] = useState(false);
  const permintaan = useRef(0);

  // Cari di server sesaat setelah berhenti mengetik; saat kotak baru dibuka tampilkan 20 BASTK terbaru
  useEffect(() => {
    if (!buka) return;
    const t = setTimeout(async () => {
      const ke = ++permintaan.current;
      setMencari(true);
      setGagal(false);
      let query = supabase.from('bastk_history').select('noSurat, namaKonsumen').order('created_at', { ascending: false }).limit(BATAS);
      const kunci = bersihkanKunci(ketik);
      if (kunci) query = query.or(`noSurat.ilike.%${kunci}%,namaKonsumen.ilike.%${kunci}%`);
      const { data, error } = await query;
      if (ke !== permintaan.current) return; // ada ketikan yang lebih baru
      if (error) { setGagal(true); setHasil([]); }
      else setHasil(data || []);
      setMencari(false);
    }, 300);
    return () => clearTimeout(t);
  }, [ketik, buka]);

  const pilih = (bastk) => {
    onPilih(bastk);
    setBuka(false);
    setKetik('');
  };

  return (
    <div className="relative w-full">
      <div onClick={() => setBuka(!buka)} className="ui-input flex items-center justify-between cursor-pointer hover:border-stone-400">
        <span className="truncate">{terpilih ? `${terpilih.namaKonsumen || ''} - ${terpilih.noSurat}` : '-- Cari BASTK --'}</span>
        <ChevronDown className={`w-4 h-4 text-stone-500 transition-transform ${buka ? 'rotate-180' : ''}`} />
      </div>
      {buka && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setBuka(false)}></div>
          <div className="absolute z-50 w-full mt-1.5 bg-white border border-stone-200 rounded-lg shadow-lg max-h-72 flex flex-col overflow-hidden">
            <div className="p-2 border-b border-stone-200 bg-stone-50">
              <input autoFocus type="text" value={ketik} onChange={(e) => setKetik(e.target.value)} className="w-full h-9 px-3 bg-white border border-stone-300 rounded-md text-sm outline-none focus:border-stone-900" placeholder="Ketik Nama / No. BASTK..." />
            </div>
            <div className="overflow-y-auto p-1 ui-scroll-thin">
              <div className="px-3 py-2.5 text-sm font-medium text-red-700 hover:bg-red-50 rounded-md cursor-pointer transition-colors flex items-center" onClick={() => pilih(null)}>
                <X className="w-4 h-4 mr-2" /> Kosongkan Pilihan
              </div>
              {mencari ? (
                <div className="px-3 py-6 text-sm text-stone-500 text-center"><RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-stone-400" /> Mencari...</div>
              ) : gagal ? (
                <div className="px-3 py-6 text-sm text-red-700 text-center">Gagal mencari. Periksa koneksi internet.</div>
              ) : hasil.length === 0 ? (
                <div className="px-3 py-6 text-sm text-stone-500 text-center">{bersihkanKunci(ketik) ? 'BASTK tidak ditemukan.' : 'Belum ada data BASTK.'}</div>
              ) : (
                hasil.map((b, idx) => (
                  <div key={`${b?.noSurat}-${idx}`} className="px-3 py-2.5 text-sm text-stone-700 hover:bg-stone-100 rounded-md cursor-pointer transition-colors" onClick={() => pilih(b)}>
                    <span className="font-semibold block text-stone-900">{b?.namaKonsumen}</span>
                    <span className="font-mono text-xs text-stone-500 block">{b?.noSurat}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
