import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { parseNumber } from '../lib/angka';
import { MASA_KERJA } from '../lib/insentif';
import { pesanGagal } from '../lib/payroll';
import { BAGIAN, TARGET_CS, bagianDariJabatan, tebakKaryawan } from '../lib/penjualan';
import Modal from './Modal';

// Menghubungkan nama panggilan di Excel ke Data Karyawan, lengkap dengan bagian, masa kerja, dan target.
// atur: baris penjualan_sales yang sudah ada, atau undefined bila namanya baru
export default function AturSales({ nama, atur, karyawan, onTutup, onTersimpan }) {
  const [form, setForm] = useState(() => {
    if (atur) return { ...atur, karyawan_id: atur.karyawan_id || '', masa_kerja: atur.masa_kerja || '' };
    const saran = tebakKaryawan(nama, karyawan);
    const bagian = nama === 'KANTOR' ? 'KANTOR' : saran ? bagianDariJabatan(saran.jabatan) : '';
    return { karyawan_id: saran?.id || '', saran: Boolean(saran), bagian, masa_kerja: '', target: bagian === 'CS' ? TARGET_CS : 0 };
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pesan, setPesan] = useState('');
  const gantiBagian = (bagian, lain = {}) => setForm({ ...form, ...lain, bagian, target: form.target || (bagian === 'CS' ? TARGET_CS : 0) });
  const pilihKaryawan = (id) => { const k = karyawan.find((x) => x.id === id); gantiBagian(k ? bagianDariJabatan(k.jabatan) : form.bagian, { karyawan_id: id, saran: false }); };
  const pakaiMasaKerja = ['MARKETING', 'STAF'].includes(form.bagian);

  const simpan = async () => {
    setIsSubmitting(true); setPesan('');
    const { data, error } = await supabase.from('penjualan_sales').upsert([{ nama, karyawan_id: form.karyawan_id || null, bagian: form.bagian, masa_kerja: (pakaiMasaKerja && form.masa_kerja) || null, target: form.target }]).select('nama');
    setIsSubmitting(false);
    if (error || !data?.length) setPesan(pesanGagal(error, 'Belum tersimpan. Coba lagi.')); else onTersimpan();
  };

  return (
    <Modal judul={nama} keterangan="Hubungkan nama di Excel ke Data Karyawan. Berlaku untuk semua bulan." onTutup={onTutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={pesan} nonaktif={!form.bagian}>
      <div>
        <label htmlFor="sales-karyawan" className="ui-label">Karyawan</label>
        <select id="sales-karyawan" value={form.karyawan_id} onChange={(e) => pilihKaryawan(e.target.value)} className="ui-input">
          <option value="">Belum dihubungkan</option>
          {karyawan.map((k) => <option key={k.id} value={k.id}>{k.nama} ({k.jabatan})</option>)}
        </select>
        {form.saran && <p className="mt-1 text-xs text-amber-800">Saran dari nama, periksa dulu</p>}
      </div>
      <div>
        <label htmlFor="sales-bagian" className="ui-label">Bagian</label>
        <select id="sales-bagian" value={form.bagian} onChange={(e) => gantiBagian(e.target.value)} className="ui-input">
          <option value="" disabled>Pilih bagian</option>
          {BAGIAN.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>
      </div>
      {pakaiMasaKerja && (
        <div>
          <label htmlFor="sales-masa" className="ui-label">Gaji %</label>
          <select id="sales-masa" value={form.masa_kerja} onChange={(e) => setForm({ ...form, masa_kerja: e.target.value })} className="ui-input">
            <option value="">Belum diisi</option>
            {MASA_KERJA.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        </div>
      )}
      <div><label htmlFor="sales-target" className="ui-label">Target per bulan (unit)</label><input id="sales-target" type="text" inputMode="numeric" value={form.target || ''} onChange={(e) => setForm({ ...form, target: parseNumber(e.target.value) })} placeholder="Tanpa target" className="ui-input-number" /></div>
    </Modal>
  );
}
