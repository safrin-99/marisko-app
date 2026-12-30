import React, { useCallback, useState } from 'react';
import { Edit, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { KELOMPOK_BONUS } from '../lib/insentif';
import { ambilSemua, pesanGagal, useMuat } from '../lib/payroll';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import IsiTarif from '../components/IsiTarif';
import Modal from '../components/Modal';

// SAKTI: Satu daftar tarif untuk Induk dan semua Pos. Di Excel tarifnya disalin di beberapa sheet dan isinya sempat berbeda.
async function muatTarif() {
  const [tarif, aturan] = await Promise.all([
    ambilSemua(() => supabase.from('insentif_tarif').select('jenis_motor, tarif_cs, tarif_marketing').order('jenis_motor')),
    ambilSemua(() => supabase.from('insentif_aturan').select('kelompok, tingkat').order('kelompok')),
  ]);
  return { tarif, aturan: Object.fromEntries(aturan.map((a) => [a.kelompok, [...a.tingkat].sort((x, z) => x[0] - z[0])])) };
}
const kosong = (t) => t.tarif_cs === null || t.tarif_marketing === null;
const Harga = ({ nilai }) => (nilai === null ? <span className="ui-badge-warning">Belum diisi</span> : formatRupiah(nilai));

export default function TarifInsentifPage() {
  const { data, isLoading, gagal, muatUlang } = useMuat(muatTarif, 'tetap');
  const [cari, setCari] = useState('');
  const [pesan, setPesan] = useState(null);
  const [form, setForm] = useState(null); // { jenis: 'tarif' | 'hapus' | 'bonus', ... }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const tutup = useCallback(() => setForm(null), []);
  const selesai = (teks) => { setForm(null); setPesan({ jenis: 'sukses', teks }); muatUlang(); };

  const hapus = async () => {
    setIsSubmitting(true);
    const { data: hasil, error } = await supabase.from('insentif_tarif').delete().eq('jenis_motor', form.motor).select('jenis_motor');
    setIsSubmitting(false);
    if (error || !hasil?.length) setForm({ ...form, pesan: pesanGagal(error, 'Belum terhapus. Coba lagi.') }); else selesai(`Tarif ${form.motor} dihapus.`);
  };
  const simpanBonus = async () => {
    const tingkat = form.tingkat.filter(([u, r]) => u || r).sort((a, z) => a[0] - z[0]);
    if (tingkat.some(([u]) => !u)) { setForm({ ...form, pesan: 'Isi jumlah unit di setiap baris.' }); return; }
    if (new Set(tingkat.map(([u]) => u)).size !== tingkat.length) { setForm({ ...form, pesan: 'Jumlah unit tidak boleh sama di dua baris.' }); return; }
    setIsSubmitting(true);
    const { data: hasil, error } = await supabase.from('insentif_aturan').upsert([{ kelompok: form.kelompok.value, tingkat }]).select('kelompok');
    setIsSubmitting(false);
    if (error || !hasil?.length) setForm({ ...form, pesan: pesanGagal(error, 'Belum tersimpan. Coba lagi.') }); else selesai(`${form.kelompok.label} tersimpan.`);
  };
  const ubahTingkat = (i, kolom, teks) => setForm({ ...form, tingkat: form.tingkat.map((t, n) => (n === i ? t.map((x, k) => (k === kolom ? Math.min(parseNumber(teks), 1e8) : x)) : t)) });

  // Yang belum diisi tampil paling atas
  const daftar = (data?.tarif || []).filter((t) => t.jenis_motor.includes(cari.trim().toUpperCase())).sort((a, z) => kosong(z) - kosong(a));

  return (
    <>
      {form?.jenis === 'tarif' && <IsiTarif tarif={form.tarif} sudahAda={data.tarif.map((t) => t.jenis_motor)} onTutup={tutup} onTersimpan={(motor) => selesai(`Tarif ${motor} tersimpan.`)} />}
      {form?.jenis === 'hapus' && (
        <Modal judul={`Hapus ${form.motor}`} onTutup={tutup} onSimpan={hapus} isSubmitting={isSubmitting} pesan={form.pesan} labelSimpan="Hapus" labelProses="Menghapus...">
          <p className="text-sm leading-relaxed text-stone-600">Motor ini hilang dari daftar tarif. Bila masih ada yang terjual, insentifnya dihitung nol dan diberi tanda belum ada tarif.</p>
        </Modal>
      )}
      {form?.jenis === 'bonus' && (
        <Modal judul={form.kelompok.label} keterangan="Yang dibayar hanya tingkat tertinggi yang tercapai, tidak dijumlahkan." onTutup={tutup} onSimpan={simpanBonus} isSubmitting={isSubmitting} pesan={form.pesan}>
          {form.tingkat.map(([unit, rupiah], i) => (
            <div key={i} className="grid grid-cols-[5.5rem_1fr_auto] items-end gap-3">
              <div><label htmlFor={`unit-${i}`} className="ui-label">Mulai unit</label><input id={`unit-${i}`} type="text" inputMode="numeric" value={unit || ''} onChange={(e) => ubahTingkat(i, 0, e.target.value)} className="ui-input-number" /></div>
              <div><label htmlFor={`rupiah-${i}`} className="ui-label">Dibayar (Rp)</label><input id={`rupiah-${i}`} type="text" inputMode="numeric" value={rupiah ? formatRupiah(rupiah) : ''} onChange={(e) => ubahTingkat(i, 1, e.target.value)} placeholder="0" className="ui-input-number" /></div>
              <button type="button" aria-label={`Hapus baris ${i + 1}`} onClick={() => setForm({ ...form, tingkat: form.tingkat.filter((_, n) => n !== i) })} className="ui-btn-icon mb-1"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          <button type="button" onClick={() => setForm({ ...form, tingkat: [...form.tingkat, [0, 0]] })} className="ui-btn-sm"><Plus className="w-3.5 h-3.5" /> Tambah Tingkat</button>
        </Modal>
      )}

      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Tarif Insentif" keterangan="Berlaku untuk Dealer Induk dan semua Pos" isLoading={isLoading} onSegarkan={muatUlang} pesan={pesan}
          tombol={<button type="button" disabled={!data} onClick={() => { setPesan(null); setForm({ jenis: 'tarif', tarif: { jenis_motor: '', tarif_cs: null, tarif_marketing: null } }); }} className="ui-btn-primary"><Plus className="w-4 h-4" /> Tambah Motor</button>} />

        {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : (
          <>
            <div className="grid md:grid-cols-3 gap-6 items-start">
              {KELOMPOK_BONUS.map((k) => (
                <div key={k.value} className="ui-card overflow-hidden">
                  <div className="ui-card-header flex-nowrap"><h3 className="ui-card-title">{k.label}</h3><button type="button" aria-label={`Ubah ${k.label}`} onClick={() => { setPesan(null); setForm({ jenis: 'bonus', kelompok: k, tingkat: data.aturan[k.value] || [] }); }} className="ui-action"><Edit className="w-3.5 h-3.5" /> Ubah</button></div>
                  <ul className="divide-y divide-stone-100">
                    {(data.aturan[k.value] || []).map(([unit, rupiah], i, semua) => <li key={unit} className="flex justify-between gap-3 px-5 py-2.5 text-sm tabular-nums"><span className="text-stone-600">{semua[i + 1] ? (semua[i + 1][0] - 1 > unit ? `${unit} sampai ${semua[i + 1][0] - 1} unit` : `${unit} unit`) : `${unit} unit ke atas`}</span><span className="font-semibold text-stone-900">Rp {formatRupiah(rupiah)}</span></li>)}
                    {!data.aturan[k.value]?.length && <li className="px-5 py-4 text-sm text-stone-500">Belum diisi</li>}
                  </ul>
                </div>
              ))}
            </div>

            <div className="ui-card overflow-hidden">
              <div className="ui-card-header">
                <div><h3 className="ui-card-title">Tarif per Unit</h3>{data.tarif.some(kosong) && <p className="mt-1 text-xs text-amber-800">{data.tarif.filter(kosong).length} motor tarifnya belum lengkap.</p>}</div>
                <div className="relative w-full sm:w-64"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" /><input type="text" aria-label="Cari motor" placeholder="Cari jenis motor..." value={cari} onChange={(e) => setCari(e.target.value)} className="ui-search" /></div>
              </div>
              <div className="overflow-auto max-h-[640px] ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead"><tr><th className="ui-th">Jenis Motor</th><th className="ui-th text-right">Counter Sales (Rp)</th><th className="ui-th text-right">Marketing dan Staf (Rp)</th><th className="ui-th text-right">Aksi</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {daftar.length === 0 ? <tr><td colSpan={4} className="ui-empty">Tidak ada motor yang cocok.</td></tr> : daftar.map((t) => (
                      <tr key={t.jenis_motor} className="ui-tr">
                        <td className="ui-td font-semibold text-stone-900">{t.jenis_motor}</td>
                        <td className="ui-td text-right font-mono tabular-nums"><Harga nilai={t.tarif_cs} /></td>
                        <td className="ui-td text-right font-mono tabular-nums"><Harga nilai={t.tarif_marketing} /></td>
                        <td className="ui-td text-right whitespace-nowrap">
                          <button type="button" aria-label={`Ubah ${t.jenis_motor}`} onClick={() => { setPesan(null); setForm({ jenis: 'tarif', tarif: t }); }} className="ui-action"><Edit className="w-3.5 h-3.5" /> Ubah</button>
                          <button type="button" aria-label={`Hapus ${t.jenis_motor}`} onClick={() => { setPesan(null); setForm({ jenis: 'hapus', motor: t.jenis_motor }); }} className="ui-action-danger"><Trash2 className="w-3.5 h-3.5" /> Hapus</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
