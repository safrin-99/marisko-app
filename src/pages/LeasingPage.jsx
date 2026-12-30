import React, { useCallback, useState } from 'react';
import { Edit, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useLeasing } from '../lib/leasing';
import { pesanGagal } from '../lib/payroll';
import { KepalaPayroll } from '../components/KepalaPayroll';
import Modal from '../components/Modal';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';

const ISIAN = [['nama', 'Nama di Data SPA'], ['singkat', 'Nama di laporan'], ['nama_bastk', 'Nama di surat BASTK']];
const KOSONG = { kode: '', nama: '', singkat: '', nama_bastk: '', aktif: true };
const rapi = (x) => x.replace(/\s+/g, ' ').trim().toUpperCase();

export default function LeasingPage() {
  const { daftar, gagal, muatUlang } = useLeasing();
  const [form, setForm] = useState(null); // { baru, ...leasing }
  const [pesan, setPesan] = useState(null);
  const [galat, setGalat] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cari, setCari] = useState('');
  const tampil = daftar.filter((l) => cocokCari(cari, l.kode, ISIAN.map(([kunci]) => l[kunci])));
  const tutup = useCallback(() => setForm(null), []);
  const buka = (isi, baru = false) => { setPesan(null); setGalat(''); setForm({ ...isi, baru }); };

  const simpan = async () => {
    const isi = { nama: rapi(form.nama), singkat: rapi(form.singkat), nama_bastk: rapi(form.nama_bastk), aktif: form.aktif };
    setIsSubmitting(true); setGalat('');
    const { data, error } = form.baru
      ? await supabase.from('leasing').insert([{ ...isi, kode: rapi(form.kode) }]).select('kode')
      : await supabase.from('leasing').update(isi).eq('kode', form.kode).select('kode');
    setIsSubmitting(false);
    if (error?.code === '23505') { setGalat('Kode ini sudah ada di daftar.'); return; }
    if (error || !data?.length) { setGalat(pesanGagal(error, 'Leasing belum tersimpan. Coba lagi.')); return; }
    setForm(null); setPesan({ jenis: 'sukses', teks: `${isi.nama} tersimpan.` }); muatUlang();
  };

  return (
    <>
      {form && (
        <Modal judul={form.baru ? 'Tambah Leasing' : form.nama} keterangan={form.baru ? 'Kode tidak bisa diubah setelah disimpan. Tulis sama seperti di kolom Leasing pada Excel.' : 'Nama baru langsung berlaku untuk semua data lama dengan leasing ini.'} onTutup={tutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={galat} nonaktif={[form.kode, form.nama, form.singkat, form.nama_bastk].some((x) => !x.trim())}>
          {form.baru && <div><label htmlFor="leasing-kode" className="ui-label">Kode</label><input id="leasing-kode" value={form.kode} onChange={(e) => setForm({ ...form, kode: e.target.value })} autoComplete="off" placeholder="Contoh: MMF" className="ui-input" /></div>}
          {ISIAN.map(([kunci, label]) => <div key={kunci}><label htmlFor={`leasing-${kunci}`} className="ui-label">{label}</label><input id={`leasing-${kunci}`} value={form[kunci]} onChange={(e) => setForm({ ...form, [kunci]: e.target.value })} autoComplete="off" className="ui-input" /></div>)}
          <label className="flex items-center gap-2.5 text-sm text-stone-700"><input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} className="w-4 h-4 accent-stone-900" /> Tampilkan di pilihan BASTK dan SPA</label>
        </Modal>
      )}
      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Daftar Leasing" keterangan="Nama leasing yang dipakai di Data SPA, laporan, dan surat BASTK" onSegarkan={muatUlang}
          pesan={gagal ? { jenis: 'gagal', teks: 'Daftar leasing belum bisa dibaca dari server. Yang tampil adalah daftar bawaan aplikasi.' } : pesan}
          tombol={<button type="button" onClick={() => buka(KOSONG, true)} className="ui-btn-primary"><Plus className="w-4 h-4" /> Tambah Leasing</button>} />
        <div className="ui-card overflow-hidden">
          <div className="ui-card-header"><h3 className="ui-card-title">Semua Leasing <span className="font-normal text-stone-500 tabular-nums">({tampil.length})</span></h3><KolomCari value={cari} onChange={setCari} placeholder="Cari kode / nama leasing..." /></div>
          <div className="overflow-x-auto ui-scroll-thin">
            <table className="ui-table">
              <thead className="ui-thead"><tr><th className="ui-th">Kode</th>{ISIAN.map(([kunci, label]) => <th key={kunci} className="ui-th">{label}</th>)}<th className="ui-th text-right">Aksi</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {tampil.length === 0 && <tr><td colSpan={5} className="ui-empty">Tidak ada leasing yang cocok.</td></tr>}
                {tampil.map((l) => (
                  <tr key={l.kode} className="ui-tr">
                    <td className="ui-td font-semibold text-stone-900">{l.kode}{!l.aktif && <span className="ui-badge-neutral ml-2">Disembunyikan</span>}</td>
                    {ISIAN.map(([kunci]) => <td key={kunci} className="ui-td">{l[kunci]}</td>)}
                    <td className="ui-td text-right"><button type="button" aria-label={`Ubah ${l.kode}`} onClick={() => buka(l)} className="ui-action"><Edit className="w-3.5 h-3.5" /> Ubah</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
