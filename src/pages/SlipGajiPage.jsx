import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Receipt, Printer, Download, Search } from 'lucide-react';
import { formatRupiah } from '../lib/angka';
import { bulanTersimpan, labelBulan, muatKunci, useMuat } from '../lib/payroll';
import { buatSlipPdf } from '../lib/slipPdf';
import { siapkanCetak, cetakPdfLangsung, bukaPdfCadangan, panaskanPenampilPdf } from '../lib/cetakLangsung';
import PilihBulan from '../components/PilihBulan';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';

// SAKTI: Slip hanya dari gaji yang sudah dikunci, supaya angka di kertas sama dengan yang tersimpan.
const muatSlip = async (bulan) => (await muatKunci(`${bulan}-01`))?.rincian || null;

function unduh(blob, nama) {
  const tautan = document.createElement('a');
  tautan.href = URL.createObjectURL(blob);
  tautan.download = nama;
  tautan.click();
  setTimeout(() => URL.revokeObjectURL(tautan.href), 60000);
}

export default function SlipGajiPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const { data, isLoading, gagal, muatUlang } = useMuat(muatSlip, bulan);
  const [cari, setCari] = useState('');
  const [pesan, setPesan] = useState(null);
  const [mencetak, setMencetak] = useState(false);
  useEffect(() => panaskanPenampilPdf(), []);

  const slip = data || [];
  const kunci = cari.trim().toUpperCase();
  const tampil = slip.filter((s) => `${s.nama} ${s.jabatan}`.toUpperCase().includes(kunci));
  const namaBerkas = (daftar) => `Slip Gaji ${labelBulan(bulan)}${daftar.length === 1 ? ` ${daftar[0].nama.replace(/[^A-Za-z0-9 ]+/g, '')}` : ''}.pdf`;

  const kerjakan = async (daftar, cara) => {
    setPesan(null);
    try {
      const blob = buatSlipPdf(daftar, labelBulan(bulan));
      if (cara === 'unduh') { unduh(blob, namaBerkas(daftar)); return; }
      setMencetak(true);
      if (await cetakPdfLangsung(siapkanCetak(blob)) === 'gagal') bukaPdfCadangan(blob, namaBerkas(daftar));
    } catch { setPesan({ jenis: 'gagal', teks: 'Slip gagal dibuat. Coba lagi.' }); }
    setMencetak(false);
  };

  return (
    <div className="max-w-6xl mx-auto pb-12 space-y-6">
      <KepalaPayroll judul="Slip Gaji" keterangan="Cetak atau unduh slip dari gaji yang sudah dikunci" pilihan={<PilihBulan bulan={bulan} onChange={(b) => { setPesan(null); setBulan(b); }} />} isLoading={isLoading} onSegarkan={muatUlang} pesan={pesan}
        tombol={!gagal && slip.length > 0 && <><button type="button" disabled={mencetak} onClick={() => kerjakan(slip, 'cetak')} className="ui-btn-primary"><Printer className="w-4 h-4" /> Cetak Semua</button><button type="button" onClick={() => kerjakan(slip, 'unduh')} className="ui-btn-secondary"><Download className="w-4 h-4" /> Unduh Semua</button></>} />
      {(isLoading && !data) || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : !data ? (
        <div className="ui-card ui-empty">Gaji {labelBulan(bulan)} belum dikunci. Periksa angkanya lalu kunci di <Link to="/payroll/gaji" className="font-semibold text-stone-900 underline underline-offset-2">Gaji Bulanan</Link>.</div>
      ) : (
        <div className="ui-card overflow-hidden">
          <div className="ui-card-header">
            <div>
              <h3 className="ui-card-title"><Receipt className="w-4 h-4 text-stone-500" /> Daftar Slip <span className="font-normal text-stone-500 tabular-nums">({slip.length})</span></h3>
              <p className="mt-1 text-xs text-stone-500">Kertas F4, dua slip per lembar.</p>
            </div>
            <div className="relative w-full sm:w-64"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" /><input type="text" aria-label="Cari karyawan" placeholder="Cari nama / jabatan..." value={cari} onChange={(e) => setCari(e.target.value)} className="ui-search" /></div>
          </div>
          <div className="overflow-auto max-h-[640px] ui-scroll-thin">
            <table className="ui-table">
              <thead className="ui-thead"><tr><th className="ui-th">Nama</th><th className="ui-th">Jabatan</th><th className="ui-th text-right">Penerimaan</th><th className="ui-th text-right">Potongan</th><th className="ui-th text-right">Total Diterima</th><th className="ui-th text-right">Aksi</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {tampil.length === 0 ? <tr><td colSpan={6} className="ui-empty">Tidak ada karyawan yang cocok.</td></tr> : tampil.map((s) => (
                  <tr key={s.karyawan_id} className="ui-tr">
                    <td className="ui-td font-semibold text-stone-900">{s.nama}</td>
                    <td className="ui-td">{s.jabatan}</td>
                    <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(s.terima)}</td>
                    <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(s.potong)}</td>
                    <td className="ui-td text-right font-mono tabular-nums font-semibold text-stone-900">{formatRupiah(s.bersih)}</td>
                    <td className="ui-td text-right whitespace-nowrap">
                      <button type="button" disabled={mencetak} aria-label={`Cetak slip ${s.nama}`} onClick={() => kerjakan([s], 'cetak')} className="ui-action"><Printer className="w-3.5 h-3.5" /> Cetak</button>
                      <button type="button" aria-label={`Unduh slip ${s.nama}`} onClick={() => kerjakan([s], 'unduh')} className="ui-action"><Download className="w-3.5 h-3.5" /> Unduh</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
