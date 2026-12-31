import React, { useState } from 'react';
import { AlertCircle, Download } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../lib/angka';
import { PENERIMAAN, POTONGAN } from '../lib/gaji';
import { labelBulan, useMuat } from '../lib/payroll';
import { buatSlipPdf, muatHuruf, muatLogo } from '../lib/slipPdf';
import { unduhBerkas } from '../lib/unduh';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import PilihanDropdown from '../components/PilihanDropdown';

// SAKTI: Slip milik akun yang login saja, disaring database (slip_saya di SQL 32), dan hanya dari gaji yang sudah dikunci.
async function muatSlipSaya() {
  const { data, error } = await supabase.rpc('slip_saya');
  if (error) throw error;
  return data.map((d) => ({ ...d.slip, bulan: d.bulan.slice(0, 7) }));
}

function Bagian({ judul, kolom, slip, jumlah, labelJumlah, warna }) {
  return (
    <tbody>
      <tr className={warna}><th colSpan={2} scope="colgroup" className="px-5 py-2.5 text-left text-sm font-extrabold">{judul}</th></tr>
      {kolom.map(({ kunci, label }) => (
        <tr key={kunci} className="border-b border-stone-100 text-sm">
          <td className={`px-5 py-2.5 ${slip[kunci] ? 'font-semibold text-stone-900' : 'text-stone-500'}`}>{label}</td>
          <td className={`px-5 py-2.5 text-right tabular-nums whitespace-nowrap ${slip[kunci] ? 'font-semibold text-stone-900' : 'text-stone-400'}`}>{slip[kunci] ? `Rp ${formatRupiah(slip[kunci])}` : '-'}</td>
        </tr>
      ))}
      <tr className={`text-sm font-extrabold ${warna}`}><td className="px-5 py-3">{labelJumlah}</td><td className="px-5 py-3 text-right tabular-nums whitespace-nowrap">Rp {formatRupiah(jumlah)}</td></tr>
    </tbody>
  );
}

export default function SlipSayaPage() {
  const { data, isLoading, gagal, muatUlang } = useMuat(muatSlipSaya, 'slip');
  const [pilihan, setPilihan] = useState('');
  const [salah, setSalah] = useState(false);
  const slip = data?.find((s) => s.bulan === pilihan) || data?.[0];

  const unduh = async () => {
    setSalah(false);
    try {
      const [logo, huruf] = await Promise.all([muatLogo(), muatHuruf()]);
      unduhBerkas(buatSlipPdf([slip], labelBulan(slip.bulan), { logo, huruf }), `Slip Gaji ${labelBulan(slip.bulan)}.pdf`);
    } catch { setSalah(true); }
  };

  return (
    <div className="max-w-2xl mx-auto pb-12 space-y-6">
      <KepalaPayroll judul="Slip Gaji Saya" keterangan="Hanya Anda dan admin yang bisa melihat slip ini" isLoading={isLoading} onSegarkan={muatUlang} pesan={salah ? { jenis: 'gagal', teks: 'Slip gagal dibuat. Coba lagi.' } : null}
        tombol={slip && <button type="button" onClick={unduh} className="ui-btn-primary"><Download className="w-4 h-4" /> Unduh PDF</button>}>
        {data?.length > 1 && <div className="mt-5"><PilihanDropdown label="Bulan" value={slip.bulan} onChange={setPilihan} options={data.map((s) => ({ value: s.bulan, label: labelBulan(s.bulan) }))} /></div>}
      </KepalaPayroll>
      {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : !slip ? (
        <div className="ui-card ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-stone-400" /> Belum ada slip gaji. Slip muncul di sini setelah gaji bulan itu selesai dihitung.</div>
      ) : (
        <div className="ui-card overflow-hidden">
          <div className="px-5 py-5 bg-stone-900 text-white flex items-center gap-4">
            <img src="/logo-192.png" alt="" width="56" height="56" className="w-14 h-14 flex-shrink-0 rounded-full ring-2 ring-white" />
            <div className="min-w-0"><p className="font-extrabold leading-tight">{slip.nama}</p><p className="mt-0.5 text-[13px] text-stone-300">{slip.jabatan}</p><p className="mt-1 text-sm font-bold text-brand">{labelBulan(slip.bulan)}</p></div>
          </div>
          <table className="w-full">
            <Bagian judul="Penerimaan" kolom={PENERIMAAN} slip={slip} jumlah={slip.terima} labelJumlah="Jumlah Penerimaan" warna="bg-green-50 text-green-800" />
            <Bagian judul="Potongan" kolom={POTONGAN} slip={slip} jumlah={slip.potong} labelJumlah="Jumlah Pengeluaran" warna="bg-red-50 text-red-800" />
          </table>
          <p className="px-5 py-5 bg-stone-900 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><span className="text-sm font-extrabold text-white">TOTAL DITERIMA</span><span className="text-2xl font-extrabold text-brand tabular-nums">Rp {formatRupiah(slip.bersih)}</span></p>
        </div>
      )}
    </div>
  );
}
