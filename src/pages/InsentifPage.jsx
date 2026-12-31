import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Download, Edit, List, Lock } from 'lucide-react';
import { formatRupiah } from '../lib/angka';
import { MASA_KERJA } from '../lib/insentif';
import { buatBuku, salesTanpaJual, susunRekap, teksPeriode } from '../lib/insentifExcel';
import { bulanTersimpan, labelBulan, muatInsentif, muatKaryawan, muatKunci, muatLokasiSales, useMuat } from '../lib/payroll';
import { BAGIAN } from '../lib/penjualan';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import AturSales from '../components/AturSales';
import IsiTarif from '../components/IsiTarif';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';
import TutupBuku from '../components/TutupBuku';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';
import { sudahKeluar } from '../lib/karyawan';
import { XLSX, unduhBerkas } from '../lib/unduh';

// SAKTI: Insentif tidak disimpan. Dihitung dari Data SPA, dan angka yang sama dipakai Gaji Bulanan (muatInsentif).
async function muatHalaman(bulan) {
  const [insentif, karyawan, kunci] = await Promise.all([muatInsentif(bulan), muatKaryawan(), muatKunci(`${bulan}-01`)]);
  return { ...insentif, karyawan, keluar: new Set(karyawan.filter((k) => sudahKeluar(k, `${bulan}-01`)).map((k) => k.id)), terkunci: Boolean(kunci) };
}

export default function InsentifPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const { data, isLoading, gagal, muatUlang } = useMuat(muatHalaman, bulan);
  const [cari, setCari] = useState('');
  const [form, setForm] = useState(null); // { jenis: 'sales', nama } | { jenis: 'tarif', tarif } | { jenis: 'rincian', orang }
  const [mengekspor, setMengekspor] = useState(false);
  const [pesan, setPesan] = useState(null);
  const tutup = useCallback(() => setForm(null), []);
  const selesai = () => { setForm(null); muatUlang(); };
  const bukaTarif = (motor) => setForm({ jenis: 'tarif', tarif: data.tarif.find((t) => t.jenis_motor === motor) || { jenis_motor: motor, tarif_cs: null, tarif_marketing: null } });
  const namaKaryawan = (id) => data.karyawan.find((k) => k.id === id)?.nama;
  const orang = (data?.orang || []).filter((o) => cocokCari(cari, o.nama, namaKaryawan(o.karyawan_id), BAGIAN.find((b) => b.value === o.bagian)?.label));
  const syaratCs = Math.min(...(data?.aturan.CS || []).map(([unit]) => unit));
  const bedaTarget = data?.aturan.CS?.length ? data.sales.filter((s) => s.bagian === 'CS' && s.target !== syaratCs).map((s) => s.nama) : [];

  const eksporExcel = async () => {
    setMengekspor(true); setPesan(null);
    try {
      const [{ default: ExcelJS }, lokasiLain] = await Promise.all([import('exceljs'), muatLokasiSales(salesTanpaJual(data))]);
      const hariIni = new Date().toLocaleDateString('en-CA'), { tutup: akhir, jualAwal } = data.periode;
      const hari = Number((hariIni.startsWith(bulan) && hariIni < akhir ? hariIni : akhir).slice(8));
      const awal = jualAwal.startsWith(bulan) ? String(Number(jualAwal.slice(8))) : `${Number(jualAwal.slice(8))} ${labelBulan(jualAwal.slice(0, 7))}`;
      const buku = buatBuku(ExcelJS, { rekap: susunRekap({ insentif: data, karyawan: data.karyawan, lokasiLain }), tarif: data.tarif, aturan: data.aturan, periode: teksPeriode(labelBulan(bulan), hari, awal) });
      unduhBerkas(new Blob([await buku.xlsx.writeBuffer()], { type: XLSX }), `Rekap Insentif Penjualan ${labelBulan(bulan)}.xlsx`);
    } catch { setPesan({ jenis: 'gagal', teks: 'File Excel belum bisa dibuat. Periksa koneksi internet lalu coba lagi.' }); }
    setMengekspor(false);
  };

  return (
    <>
      {form?.jenis === 'sales' && <AturSales nama={form.nama} atur={data.sales.find((s) => s.nama === form.nama)} karyawan={data.karyawan} onTutup={tutup} onTersimpan={selesai} />}
      {form?.jenis === 'tarif' && <IsiTarif tarif={form.tarif} onTutup={tutup} onTersimpan={selesai} />}
      {form?.jenis === 'kantor' && (
        <Modal judul="Rincian Penjualan Kantor" keterangan={`${labelBulan(bulan)}, ${data.unitKantor} unit, tidak dihitung insentif`} lebar="sm:max-w-xl" onTutup={tutup}>
          <ul className="divide-y divide-stone-100 text-sm">
            {data.kantor.map((m) => <li key={`${m.kategori}-${m.motor}`} className="flex items-baseline justify-between gap-4 py-2.5"><span className="text-stone-900">{m.motor || 'Jenis motor kosong'}</span><span className="tabular-nums text-stone-900">{m.unit} unit</span></li>)}
          </ul>
        </Modal>
      )}
      {form?.jenis === 'rincian' && (
        <Modal judul={`Rincian ${form.orang.nama.join(', ')}`} keterangan={`${labelBulan(bulan)}, ${form.orang.unit} unit`} lebar="sm:max-w-xl" onTutup={tutup}>
          <ul className="divide-y divide-stone-100 text-sm">
            {form.orang.rincian.map((m) => (
              <li key={`${m.motor}-${m.kolom}`} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="text-stone-900">{m.motor || 'Jenis motor kosong'}<span className="block text-xs text-stone-500">{m.unit} unit x {m.tarif === null ? 'belum ada tarif' : `Rp ${formatRupiah(m.tarif)}`}</span></span>
                <span className="font-mono tabular-nums text-stone-900">{formatRupiah(m.jumlah)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-4 py-2.5"><span className="text-stone-900">{form.orang.bagian === 'CS' ? 'Bonus target' : 'Gaji %'}</span><span className="font-mono tabular-nums text-stone-900">{formatRupiah(form.orang.bonus)}</span></li>
            <li className="flex justify-between gap-4 py-2.5 font-semibold text-stone-900"><span>Total</span><span className="font-mono tabular-nums">{formatRupiah(form.orang.total)}</span></li>
          </ul>
        </Modal>
      )}

      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Insentif Penjualan" keterangan="Dihitung dari Data SPA dan masuk otomatis ke Gaji Bulanan" isLoading={isLoading} onSegarkan={muatUlang} pilihan={<PilihBulan bulan={bulan} onChange={(b) => { setPesan(null); setBulan(b); }} />} pesan={pesan}
          tombol={!gagal && data?.adaPenjualan && <button type="button" disabled={mengekspor || isLoading} onClick={eksporExcel} className="ui-btn-sm"><Download className="w-3.5 h-3.5" /> {mengekspor ? 'Menyiapkan...' : 'Ekspor ke Excel'}</button>}>
          {data?.adaPenjualan && (
            <dl className="mt-6 grid sm:grid-cols-3 gap-x-6 gap-y-5">
              {[['Insentif per unit', data.perUnit], ['Gaji % dan bonus target', data.bonus], ['Total insentif', data.total]].map(([label, n]) => <div key={label}><dt className="text-[13px] text-stone-600">{label}</dt><dd className="mt-1 text-xl sm:text-2xl font-semibold text-stone-900 tabular-nums">Rp {formatRupiah(n)}</dd></div>)}
            </dl>
          )}
          {data && !gagal && <TutupBuku key={bulan} periode={data.periode} terkunci={data.terkunci} onTersimpan={muatUlang} />}
          {data?.terkunci && <div className="ui-alert-neutral mt-5"><Lock className="w-4 h-4 flex-shrink-0" /><span>Gaji {labelBulan(bulan)} sudah dikunci. Yang dibayar adalah angka di <Link to="/payroll/gaji" className="font-semibold text-stone-900 underline underline-offset-2">Gaji Bulanan</Link>, walau hitungan di sini berubah.</span></div>}
          {bedaTarget.length > 0 && <div className="ui-alert-neutral mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-800" /><span>Bonus counter sales dihitung mulai {syaratCs} unit, padahal target di Laporan Penjualan berbeda untuk {bedaTarget.join(', ')}.</span></div>}
        </KepalaPayroll>

        {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : !data.adaPenjualan ? (
          <div className="ui-card ui-empty">Belum ada penjualan {labelBulan(bulan)}. <Link to="/penjualan/impor" className="font-semibold text-stone-900 underline underline-offset-2">Impor dari Excel</Link></div>
        ) : (
          <>
            {data.tanpaTarif.length > 0 && (
              <div className="ui-card overflow-hidden">
                <div className="ui-card-header"><div><h3 className="ui-card-title"><AlertCircle className="w-4 h-4 text-amber-800" /> Motor Belum Ada Tarif</h3><p className="mt-1 text-xs text-stone-500">Insentif unit ini masih dihitung nol.</p></div></div>
                <ul className="divide-y divide-stone-100">
                  {data.tanpaTarif.map((t) => (
                    <li key={t.motor} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span><span className="font-semibold text-stone-900">{t.motor || 'Jenis motor kosong'}</span><span className="block text-xs text-stone-500">{t.unit} unit, tarif {t.kolom.map((k) => (k === 'tarif_cs' ? 'counter sales' : 'marketing')).join(' dan ')}</span></span>
                      {t.motor && <button type="button" aria-label={`Isi tarif ${t.motor}`} onClick={() => bukaTarif(t.motor)} className="ui-btn-sm">Isi Tarif</button>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="ui-card overflow-hidden">
              <div className="ui-card-header"><div>
                <h3 className="ui-card-title">Insentif per Orang</h3>
                {data.tanpaNama > 0 && <p className="mt-1 text-xs text-stone-500">{data.tanpaNama} unit tanpa nama sales tidak mendapat insentif.</p>}
              </div><KolomCari value={cari} onChange={setCari} placeholder="Cari sales / bagian..." label="Cari sales" /></div>
              <div className="overflow-auto max-h-[70vh] ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead"><tr><th className="ui-th">Sales</th><th className="ui-th">Bagian</th><th className="ui-th text-right">Unit</th><th className="ui-th text-right">Per Unit</th><th className="ui-th text-right">Gaji % / Bonus</th><th className="ui-th text-right">Total</th><th className="ui-th text-right">Aksi</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {orang.length === 0 && <tr><td colSpan={7} className="ui-empty">Tidak ada sales yang cocok.</td></tr>}
                    {orang.map((o) => (
                      <tr key={o.kunci} className="ui-tr">
                        <td className="ui-td min-w-56"><span className="font-semibold text-stone-900">{o.nama.join(', ')}</span>{o.karyawan_id && <span className="block text-xs text-stone-500">{namaKaryawan(o.karyawan_id)}</span>}{o.kurang.map((k) => <span key={k} className="block mt-1 text-xs text-amber-800">{k}</span>)}</td>
                        <td className="ui-td min-w-36">{BAGIAN.find((b) => b.value === o.bagian)?.label || '-'}{o.masa_kerja && <span className="block text-xs text-stone-500">{MASA_KERJA.find((m) => m.value === o.masa_kerja).label}</span>}</td>
                        <td className="ui-td text-right tabular-nums">{o.unit}</td>
                        <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(o.perUnit)}</td>
                        <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(o.bonus)}</td>
                        <td className="ui-td text-right font-mono tabular-nums font-semibold text-stone-900">{formatRupiah(o.total)}</td>
                        <td className="ui-td text-right whitespace-nowrap">
                          <button type="button" aria-label={`Rincian ${o.nama[0]}`} onClick={() => setForm({ jenis: 'rincian', orang: o })} className="ui-action"><List className="w-3.5 h-3.5" /> Rincian</button>
                          <button type="button" aria-label={`Atur ${o.nama[0]}`} onClick={() => setForm({ jenis: 'sales', nama: o.nama[0] })} className="ui-action"><Edit className="w-3.5 h-3.5" /> Atur</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {!cari.trim() && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold text-stone-900"><td className="ui-td">Jumlah</td><td className="ui-td"></td><td className="ui-td text-right tabular-nums">{data.orang.reduce((t, o) => t + o.unit, 0)}</td>{[data.perUnit, data.bonus, data.total].map((n, i) => <td key={i} className="ui-td text-right font-mono tabular-nums">{formatRupiah(n)}</td>)}<td className="ui-td"></td></tr>
                    {data.unitKantor > 0 && <>
                      <tr className="border-t border-stone-200"><td className="ui-td font-semibold text-stone-900">KANTOR</td><td className="ui-td">Tidak dihitung insentif</td><td className="ui-td text-right tabular-nums">{data.unitKantor}</td>{[1, 2, 3].map((i) => <td key={i} className="ui-td text-right">-</td>)}<td className="ui-td text-right whitespace-nowrap"><button type="button" aria-label="Rincian penjualan kantor" onClick={() => setForm({ jenis: 'kantor' })} className="ui-action"><List className="w-3.5 h-3.5" /> Rincian</button></td></tr>
                      <tr className="border-t border-stone-200 bg-stone-50 font-semibold text-stone-900"><td className="ui-td" colSpan={2}>Total unit termasuk kantor</td><td className="ui-td text-right tabular-nums">{data.orang.reduce((t, o) => t + o.unit, data.unitKantor)}</td><td className="ui-td" colSpan={4}></td></tr>
                    </>}
                  </tfoot>}
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
