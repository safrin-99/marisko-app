import React, { Fragment, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Lock, LockOpen, Edit, AlertCircle, Receipt } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { bulanTersimpan, labelBulan, muatGaji, pesanGagal, useMuat } from '../lib/payroll';
import { KOLOM_ISIAN, PENERIMAAN, POTONGAN, hitungGaji } from '../lib/gaji';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import SaringKaryawan from '../components/SaringKaryawan';
import TutupBuku from '../components/TutupBuku';
import TombolLaporan from '../components/TombolLaporan';
import { SARING_KOSONG, cocokSaring, sedangMenyaring } from '../lib/karyawan';

// SAKTI: Setelah dikunci, angka diambil dari salinan di payroll_kunci dan tidak dihitung ulang (SQL 19).
const GARIS = 'shadow-[inset_1px_0_0_var(--color-stone-200)]';
const JUMLAH = [{ kunci: 'terima', label: 'Jumlah Penerimaan' }, { kunci: 'potong', label: 'Jumlah Potongan' }, { kunci: 'bersih', label: 'Total Diterima' }];

const STATUS = [['TETAP', 'Karyawan Tetap'], ['KONTRAK', 'Karyawan Kontrak']];

export default function GajiBulananPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const { data, isLoading, gagal, muatUlang } = useMuat(muatGaji, bulan);
  const [saring, setSaring] = useState(SARING_KOSONG);
  const [pesan, setPesan] = useState(null);
  const [form, setForm] = useState(null); // { baris, isi: { kolom: angka | null }, catatan }
  const [tanya, setTanya] = useState(null); // { jenis: 'kunci' | 'buka' }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const tutup = useCallback(() => { setForm(null); setTanya(null); }, []);

  const baris = data?.baris || [];
  const menyaring = sedangMenyaring(saring);
  const jumlahkan = (daftar) => Object.fromEntries([...PENERIMAAN, ...POTONGAN, ...JUMLAH].map(({ kunci }) => [kunci, daftar.reduce((t, b) => t + b[kunci], 0)]));
  const total = jumlahkan(baris);
  const kelompok = STATUS.map(([status, judul]) => ({ status, judul, baris: baris.filter((b) => b.status_kerja === status && cocokSaring(saring, b)) })).filter((k) => k.baris.length);
  const tampil = kelompok.flatMap((k) => k.baris);

  const buka = (b) => { setPesan(null); setForm({ baris: b, isi: Object.fromEntries(KOLOM_ISIAN.map(({ kunci }) => [kunci, b.isian[kunci] ?? null])), catatan: b.isian.catatan || '' }); };
  const berikutnya = form && tampil[tampil.findIndex((b) => b.karyawan_id === form.baris.karyawan_id) + 1];

  const simpan = async (lanjut) => {
    setIsSubmitting(true);
    const id = form.baris.karyawan_id, awal = `${bulan}-01`, catatan = form.catatan.trim();
    const kosong = !catatan && Object.values(form.isi).every((v) => v === null);
    const { data: hasil, error } = kosong
      ? await supabase.from('payroll_gaji').delete().eq('bulan', awal).eq('karyawan_id', id).select('karyawan_id')
      : await supabase.from('payroll_gaji').upsert([{ bulan: awal, karyawan_id: id, ...form.isi, catatan, diubah_pada: new Date().toISOString() }]).select('karyawan_id');
    setIsSubmitting(false);
    if (error || (!kosong && !hasil?.length)) { setForm({ ...form, pesan: pesanGagal(error, 'Isian gaji belum tersimpan. Coba lagi.') }); return; }
    if (lanjut && berikutnya) buka(berikutnya); else setForm(null);
    setPesan({ jenis: 'sukses', teks: `Gaji ${form.baris.nama} tersimpan.` });
    muatUlang();
  };

  const kunciGaji = async () => {
    setIsSubmitting(true);
    const rincian = baris.map((b) => Object.fromEntries(['karyawan_id', 'nama', 'jabatan', 'status_kerja', ...[...PENERIMAAN, ...POTONGAN, ...JUMLAH].map((k) => k.kunci)].map((k) => [k, b[k]])));
    const { data: hasil, error } = await supabase.from('payroll_kunci').insert([{ bulan: `${bulan}-01`, rincian }]).select('id');
    setIsSubmitting(false);
    if (error?.code === '23505') { setTanya(null); setPesan({ jenis: 'gagal', teks: 'Bulan ini sudah dikunci dari perangkat lain.' }); muatUlang(); return; }
    if (error || !hasil?.length) { setTanya({ ...tanya, pesan: pesanGagal(error, 'Gaji belum terkunci. Coba lagi.') }); return; }
    setTanya(null);
    setPesan({ jenis: 'sukses', teks: `Gaji ${labelBulan(bulan)} dikunci. Slip gaji sudah bisa dicetak.` });
    muatUlang();
  };
  const bukaKunci = async () => {
    setIsSubmitting(true);
    const { data: hasil, error } = await supabase.from('payroll_kunci').update({ dibuka_pada: new Date().toISOString() }).eq('id', data.kunci.id).select('id');
    setIsSubmitting(false);
    if (error || !hasil?.length) { setTanya({ ...tanya, pesan: pesanGagal(error, 'Kunci belum terbuka. Coba lagi.') }); return; }
    setTanya(null);
    setPesan({ jenis: 'sukses', teks: `Kunci gaji ${labelBulan(bulan)} dibuka. Kunci lagi setelah selesai diperbaiki.` });
    muatUlang();
  };

  const renderKolom = ({ kunci, label, sumber, terkunci }) => {
    const auto = form.baris.otomatis[kunci] ?? 0;
    if (terkunci) return <div key={kunci}><span className="ui-label">{label} (Rp)</span><p className="ui-input-readonly flex items-center justify-end">{formatRupiah(auto)}</p><p className="mt-1 text-xs text-stone-500">Diubah di menu {sumber}</p></div>;
    const nilai = form.isi[kunci];
    return (
      <div key={kunci}>
        <label htmlFor={`isi-${kunci}`} className="ui-label">{label} (Rp)</label>
        <input id={`isi-${kunci}`} inputMode="numeric" autoComplete="off" placeholder={formatRupiah(auto)} value={nilai === null ? '' : formatRupiah(nilai)} onChange={(e) => setForm({ ...form, isi: { ...form.isi, [kunci]: /\d/.test(e.target.value) ? Math.min(parseNumber(e.target.value), 1e9) : null } })} className="ui-input-number" />
        {sumber && <p className="mt-1 text-xs text-stone-500">{nilai === null ? `Otomatis dari ${sumber}` : `Diisi manual, otomatisnya ${formatRupiah(auto)}`}</p>}
      </div>
    );
  };
  const jumlahTampil = (daftar) => { const t = jumlahkan(daftar); return [...PENERIMAAN, ...POTONGAN, ...JUMLAH].map((k) => <td key={k.kunci} className="ui-td px-3 text-right font-mono tabular-nums">{formatRupiah(t[k.kunci])}</td>); };
  const hasilForm = form && hitungGaji(form.baris.otomatis, form.isi);

  return (
    <>
      {form && (
        <Modal key={form.baris.karyawan_id} lebar="sm:max-w-2xl" judul={form.baris.nama} keterangan={`${form.baris.jabatan}, gaji ${labelBulan(bulan)}. Kosongkan kolom untuk memakai angka otomatis.`} onTutup={tutup} onSimpan={() => simpan(false)} onLanjut={berikutnya ? () => simpan(true) : undefined} isSubmitting={isSubmitting} pesan={form.pesan}>
          <fieldset><legend className="mb-3 text-sm font-semibold text-stone-900">Penerimaan</legend><div className="grid sm:grid-cols-2 gap-x-4 gap-y-3">{PENERIMAAN.map(renderKolom)}</div></fieldset>
          <fieldset><legend className="mb-3 text-sm font-semibold text-stone-900">Potongan</legend><div className="grid sm:grid-cols-2 gap-x-4 gap-y-3">{POTONGAN.map(renderKolom)}</div></fieldset>
          <div><label htmlFor="isi-catatan" className="ui-label">Catatan Admin (Opsional, tidak tercetak di slip)</label><input id="isi-catatan" value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} autoComplete="off" className="ui-input" /></div>
          <p className={`flex justify-between ${hasilForm.bersih < 0 ? 'ui-alert-danger' : 'ui-alert-neutral'}`}><span>Total diterima</span><span className="font-mono text-base font-semibold">{formatRupiah(hasilForm.bersih)}</span></p>
        </Modal>
      )}
      {tanya?.jenis === 'kunci' && (
        <Modal judul={`Kunci Gaji ${labelBulan(bulan)}`} keterangan={`${baris.length} karyawan, total dibayar Rp ${formatRupiah(total.bersih)}.`} onTutup={tutup} onSimpan={kunciGaji} isSubmitting={isSubmitting} nonaktif={isLoading} pesan={tanya.pesan} labelSimpan="Kunci Gaji" labelProses="Mengunci...">
          <p className="text-sm leading-relaxed text-stone-600">Setelah dikunci, angkanya tidak berubah walau master gaji atau absen diubah, dan slip gaji bisa dicetak. Kuncinya bisa dibuka lagi bila ada yang salah.</p>
          {data.peringatan.length > 0 && <div className="ui-alert-danger items-start"><AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /><ul className="space-y-1.5">{data.peringatan.map((p) => <li key={p.teks}>{p.teks}</li>)}</ul></div>}
        </Modal>
      )}
      {tanya?.jenis === 'buka' && (
        <Modal judul={`Buka Kunci ${labelBulan(bulan)}`} onTutup={tutup} onSimpan={bukaKunci} isSubmitting={isSubmitting} pesan={tanya.pesan} labelSimpan="Buka Kunci" labelProses="Membuka...">
          <p className="text-sm leading-relaxed text-stone-600">Gaji dihitung ulang dari master, absen, dan lembur yang sekarang, jadi totalnya bisa berbeda dari slip yang sudah dibagikan. Salinan angka lama tetap tersimpan di database.</p>
        </Modal>
      )}

      <div className="max-w-7xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Gaji Bulanan" keterangan="Penerimaan dan potongan setiap karyawan" pilihan={<PilihBulan bulan={bulan} onChange={(b) => { setPesan(null); setBulan(b); }} />} isLoading={isLoading} onSegarkan={muatUlang} pesan={pesan}
          tombol={!gagal && baris.length > 0 && <><TombolLaporan bulan={bulan} disabled={isLoading} onGagal={(teks) => setPesan(teks ? { jenis: 'gagal', teks } : null)} />{data.kunci
            ? <><Link to="/payroll/slip" className="ui-btn-primary"><Receipt className="w-4 h-4" /> Slip Gaji</Link><button type="button" onClick={() => { setPesan(null); setTanya({ jenis: 'buka' }); }} className="ui-btn-secondary"><LockOpen className="w-4 h-4" /> Buka Kunci</button></>
            : <button type="button" disabled={isLoading} onClick={() => { setPesan(null); setTanya({ jenis: 'kunci' }); }} className="ui-btn-primary"><Lock className="w-4 h-4" /> Kunci Gaji</button>}</>}>
          {data && !gagal && <TutupBuku key={bulan} periode={data.periode} terkunci={Boolean(data.kunci)} onTersimpan={muatUlang} />}
          {data?.kunci && <div className="ui-alert-neutral mt-5"><Lock className="w-4 h-4 flex-shrink-0" /> Dikunci {new Date(data.kunci.dikunci_pada).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}. Angkanya tidak berubah walau master gaji atau absen diubah.</div>}
          {!gagal && baris.length > 0 && data.peringatan.length > 0 && (
            <div className="ui-alert-danger items-start mt-5"><AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /><ul className="space-y-1.5">{data.peringatan.map((p) => <li key={p.teks}>{p.teks}{p.ke && <> <Link to={p.ke} className="font-semibold underline underline-offset-2">{p.tautan}</Link></>}</li>)}</ul></div>
          )}
        </KepalaPayroll>

        {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : baris.length === 0 ? (
          <div className="ui-card ui-empty">Belum ada karyawan aktif. Isi gajinya di <Link to="/payroll/master" className="font-semibold text-stone-900 underline underline-offset-2">Master Gaji</Link>.</div>
        ) : (
          <>
            <dl className="grid sm:grid-cols-3 gap-4">
              {JUMLAH.map(({ kunci, label }) => <div key={kunci} className="ui-card px-5 py-4"><dt className="text-sm text-stone-600">{label}</dt><dd className="mt-1 font-mono text-xl font-semibold tabular-nums text-stone-900">Rp {formatRupiah(total[kunci])}</dd></div>)}
            </dl>
            <div className="ui-card overflow-hidden">
              <div className="ui-card-header">
                <h3 className="ui-card-title"><Banknote className="w-4 h-4 text-stone-500" /> Daftar Gaji <span className="font-normal text-stone-500 tabular-nums">({baris.length} orang)</span></h3>
                <SaringKaryawan saring={saring} onChange={setSaring} orang={baris} />
              </div>
              <div className="overflow-auto max-h-[70vh] ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead !z-20"><tr>
                    <th className="ui-th sticky left-0 z-10 bg-stone-50">Nama</th>
                    {PENERIMAAN.map((k) => <th key={k.kunci} className="ui-th px-3 text-right">{k.label}</th>)}
                    {POTONGAN.map((k, i) => <th key={k.kunci} className={`ui-th px-3 text-right ${i ? '' : 'border-l border-stone-200'}`}>{k.label}</th>)}
                    {JUMLAH.map((k, i) => <th key={k.kunci} className={`ui-th px-3 text-right ${i ? '' : 'border-l border-stone-200'}`}>{k.label}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {tampil.length === 0 && <tr><td colSpan={20} className="ui-empty">Tidak ada karyawan yang cocok.</td></tr>}
                    {kelompok.map((k) => <Fragment key={k.status}>
                    <tr className="bg-stone-100"><th scope="rowgroup" className="ui-td py-2 sticky left-0 z-10 bg-stone-100 text-left font-semibold text-stone-900 whitespace-nowrap">{k.judul} <span className="font-normal text-stone-600 tabular-nums">({k.baris.length})</span></th><td colSpan={19}></td></tr>
                    {k.baris.map((b) => (
                      <tr key={b.karyawan_id} className="ui-tr group">
                        <td className="ui-td sticky left-0 z-10 bg-white group-hover:bg-stone-50 min-w-44 max-w-44 sm:min-w-60 sm:max-w-60 shadow-[inset_-1px_0_0_var(--color-stone-200)]">
                          <span className="block font-semibold text-stone-900 truncate" title={b.nama}>{b.nama}</span><span className="block text-xs text-stone-500 truncate">{b.jabatan}</span>
                          {!data.kunci && <button type="button" aria-label={`Isi gaji ${b.nama}`} onClick={() => buka(b)} className="ui-action -ml-2.5"><Edit className="w-3.5 h-3.5" /> Isi</button>}
                        </td>
                        {[...PENERIMAAN, ...POTONGAN].map((k) => <td key={k.kunci} title={k.sumber && b.isian[k.kunci] != null ? `Diisi manual, otomatisnya ${formatRupiah(b.otomatis[k.kunci])}` : undefined} className={`ui-td px-3 text-right font-mono tabular-nums ${k.kunci === 'cashbon' ? GARIS : ''} ${b[k.kunci] ? 'text-stone-900' : 'text-stone-400'} ${k.sumber && b.isian[k.kunci] != null ? 'underline decoration-dotted underline-offset-4' : ''}`}>{formatRupiah(b[k.kunci])}</td>)}
                        <td className={`ui-td px-3 text-right font-mono tabular-nums ${GARIS}`}>{formatRupiah(b.terima)}</td>
                        <td className="ui-td px-3 text-right font-mono tabular-nums">{formatRupiah(b.potong)}</td>
                        <td className={`ui-td px-3 text-right font-mono tabular-nums font-semibold ${b.bersih < 0 ? 'text-red-700' : 'text-stone-900'}`}>{formatRupiah(b.bersih)}</td>
                      </tr>
                    ))}
                    <tr className="font-semibold text-stone-900"><td className="ui-td sticky left-0 z-10 bg-white shadow-[inset_-1px_0_0_var(--color-stone-200)]">Jumlah</td>{jumlahTampil(k.baris)}</tr>
                    </Fragment>)}
                  </tbody>
                  {!menyaring && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold"><td className="ui-td sticky left-0 bg-stone-50">Total</td>{jumlahTampil(baris)}</tr></tfoot>}
                </table>
              </div>
              {!data.kunci && baris.some((b) => KOLOM_ISIAN.some((k) => k.sumber && b.isian[k.kunci] != null)) && <p className="px-5 py-3 border-t border-stone-200 text-xs text-stone-600">Angka bergaris titik diisi manual, menimpa angka otomatis.</p>}
            </div>
          </>
        )}
      </div>
    </>
  );
}
