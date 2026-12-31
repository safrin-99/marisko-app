import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { opsiKaryawan, pesanGagal } from '../lib/payroll';
import { HASIL, HASIL_PENGGANTI } from '../lib/marketing';
import Modal from './Modal';
import PilihanDropdown from './PilihanDropdown';

const LAIN = 'LAIN';
const BARIS_KOSONG = { siapa: '', nama_lain: '', hasil: '', pengganti_id: '', pengganti_hasil: '', keterangan: '' };
const dariJadwal = (p) => ({ siapa: p.karyawan_id || LAIN, nama_lain: p.nama_lain || '', hasil: p.hasil || '', pengganti_id: p.pengganti_id || '', pengganti_hasil: p.pengganti_hasil || '', keterangan: p.keterangan });

// Tambah atau ubah satu jadwal canvasing / stay FIF beserta pesertanya. jadwal: { id?, tanggal, tempat, peserta }
export default function FormJadwalMarketing({ jenis, jadwal, periode, karyawan, onTutup, onTersimpan }) {
  const canvasing = jenis === 'CANVASING';
  const [form, setForm] = useState({ tanggal: jadwal.tanggal, tempat: jadwal.tempat, peserta: jadwal.peserta.length ? jadwal.peserta.map(dariJadwal) : Array(canvasing ? 3 : 2).fill(BARIS_KOSONG) });
  const [pesan, setPesan] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const orang = opsiKaryawan(karyawan);
  const ubah = (i, isi) => setForm((f) => ({ ...f, peserta: f.peserta.map((p, n) => (n === i ? { ...p, ...isi } : p)) }));

  const simpan = async () => {
    const isi = form.peserta.filter((p) => p.siapa), dipakai = isi.map((p) => (p.siapa === LAIN ? `LAIN ${p.nama_lain.trim().toUpperCase()}` : p.siapa));
    const salah = !form.tanggal ? 'Isi tanggalnya.'
      : form.tanggal < periode.jualAwal || form.tanggal > periode.tutup ? 'Tanggalnya di luar periode bulan ini. Ganti bulan di atas halaman dulu.'
        : !form.tempat.trim() ? 'Isi tempatnya.'
          : !isi.length ? 'Pilih minimal satu orang.'
            : isi.some((p) => p.siapa === LAIN && !p.nama_lain.trim()) ? 'Tulis nama orang yang bukan karyawan aktif.'
              : new Set(dipakai).size !== dipakai.length ? 'Ada orang yang dipilih dua kali.'
                : isi.some((p) => p.hasil === 'X' && Boolean(p.pengganti_id) !== Boolean(p.pengganti_hasil)) ? 'Isi pengganti beserta hasilnya, atau kosongkan keduanya.'
                  : isi.some((p) => p.hasil === 'X' && p.pengganti_id && p.pengganti_id === p.siapa) ? 'Pengganti tidak boleh orang yang sama.' : '';
    if (salah) { setPesan(salah); return; }
    setIsSubmitting(true); setPesan('');
    const { data, error } = await supabase.rpc('simpan_jadwal_marketing', {
      p_id: jadwal.id || null, p_jenis: jenis, p_tanggal: form.tanggal, p_tempat: form.tempat.trim().replace(/\s+/g, ' ').toUpperCase(),
      p_peserta: isi.map((p) => { const ganti = p.hasil === 'X' && p.pengganti_id; return { karyawan_id: p.siapa === LAIN ? null : p.siapa, nama_lain: p.siapa === LAIN ? p.nama_lain.trim().toUpperCase() : null, hasil: p.hasil || null, pengganti_id: ganti ? p.pengganti_id : null, pengganti_hasil: ganti ? p.pengganti_hasil : null, keterangan: p.keterangan.trim() }; }),
    });
    setIsSubmitting(false);
    if (error || !data) { setPesan(error?.code === '23505' ? 'Jadwal di tanggal dan tempat itu sudah ada. Ubah jadwal yang sudah ada.' : pesanGagal(error, 'Jadwal belum tersimpan. Coba lagi.')); return; }
    onTersimpan('Jadwal tersimpan.');
  };

  return (
    <Modal judul={`${jadwal.id ? 'Ubah' : 'Tambah'} Jadwal ${canvasing ? 'Canvasing' : 'Stay FIF'}`} lebar="sm:max-w-2xl" onTutup={onTutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={pesan}>
      <div className="grid sm:grid-cols-2 gap-4">
        <div><label htmlFor="jadwal-tanggal" className="ui-label">Tanggal</label><input id="jadwal-tanggal" type="date" required min={periode.jualAwal} max={periode.tutup} value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className="ui-input" /></div>
        <div><label htmlFor="jadwal-tempat" className="ui-label">Tempat</label><input id="jadwal-tempat" autoComplete="off" value={form.tempat} onChange={(e) => setForm({ ...form, tempat: e.target.value })} placeholder={canvasing ? 'Contoh: PASAR DS. MATINAN' : 'STEY KANTOR FIF'} className="ui-input uppercase placeholder:normal-case" /></div>
      </div>
      {form.peserta.map((p, i) => (
        <fieldset key={i} className="ui-panel p-3 space-y-3">
          <legend className="sr-only">Orang ke-{i + 1}</legend>
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0"><label className="ui-label">Orang ke-{i + 1}</label><PilihanDropdown label={`Orang ke-${i + 1}`} value={p.siapa} onChange={(v) => ubah(i, { siapa: v })} options={[...orang, { value: LAIN, label: 'Bukan karyawan aktif', keterangan: 'Tulis namanya' }]} placeholder="Pilih orang" /></div>
            <button type="button" aria-label={`Hapus orang ke-${i + 1}`} onClick={() => setForm((f) => ({ ...f, peserta: f.peserta.filter((_, n) => n !== i) }))} className="ui-btn-icon h-11 w-11"><X className="w-4 h-4" /></button>
          </div>
          {p.siapa === LAIN && <input aria-label={`Nama orang ke-${i + 1}`} autoComplete="off" value={p.nama_lain} onChange={(e) => ubah(i, { nama_lain: e.target.value })} placeholder="Nama" className="ui-input uppercase placeholder:normal-case" />}
          {canvasing && <div className="grid sm:grid-cols-2 gap-3">
            <div><label className="ui-label">Hasil</label><PilihanDropdown label={`Hasil orang ke-${i + 1}`} value={p.hasil} onChange={(v) => ubah(i, { hasil: v })} options={[{ value: '', label: 'Belum diisi' }, ...HASIL]} /></div>
            <div><label htmlFor={`ket-${i}`} className="ui-label">Keterangan (Opsional)</label><input id={`ket-${i}`} autoComplete="off" value={p.keterangan} onChange={(e) => ubah(i, { keterangan: e.target.value })} placeholder="Contoh: antar unit" className="ui-input" /></div>
            {p.hasil === 'X' && <>
              <div><label className="ui-label">Pengganti (Opsional)</label><PilihanDropdown label={`Pengganti orang ke-${i + 1}`} value={p.pengganti_id} onChange={(v) => ubah(i, { pengganti_id: v, ...(!v && { pengganti_hasil: '' }) })} options={[{ value: '', label: 'Tidak ada pengganti' }, ...orang]} /></div>
              {p.pengganti_id && <div><label className="ui-label">Hasil Pengganti</label><PilihanDropdown label={`Hasil pengganti orang ke-${i + 1}`} value={p.pengganti_hasil} onChange={(v) => ubah(i, { pengganti_hasil: v })} options={HASIL_PENGGANTI} placeholder="Pilih hasil" /></div>}
            </>}
          </div>}
        </fieldset>
      ))}
      <button type="button" onClick={() => setForm((f) => ({ ...f, peserta: [...f.peserta, BARIS_KOSONG] }))} className="ui-btn-sm"><Plus className="w-3.5 h-3.5" /> Tambah Orang</button>
    </Modal>
  );
}
