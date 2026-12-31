import React, { useCallback, useState } from 'react';
import { CalendarCheck, Edit } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { daftarTanggal } from '../lib/absensi';
import { labelBulan, labelTanggal, geserBulan, pesanGagal } from '../lib/payroll';
import { tutupBawaan } from '../lib/periode';
import Modal from './Modal';

const lengkap = (t) => `${labelTanggal(t)} ${t.slice(0, 4)}`;

// Keterangan sampai tanggal berapa bulan ini dihitung, dan tombol untuk mengubahnya. Dipakai Gaji Bulanan dan Insentif
export default function TutupBuku({ periode, terkunci, onTersimpan }) {
  const { bulan, tutup, jualAwal } = periode;
  const [form, setForm] = useState(null); // { tanggal, pesan }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const tutupForm = useCallback(() => setForm(null), []);
  const akhir = daftarTanggal(bulan).at(-1), berikut = labelBulan(geserBulan(bulan, 1));

  const simpan = async () => {
    if (!form.tanggal?.startsWith(bulan)) { setForm({ ...form, pesan: `Pilih tanggal di ${labelBulan(bulan)}.` }); return; }
    const bawaan = form.tanggal === tutupBawaan(bulan), tabel = supabase.from('payroll_tutup');
    setIsSubmitting(true);
    const { data, error } = bawaan
      ? await tabel.delete().eq('bulan', `${bulan}-01`).select('bulan')
      : await tabel.upsert([{ bulan: `${bulan}-01`, tanggal: form.tanggal, diubah_pada: new Date().toISOString() }]).select('bulan');
    setIsSubmitting(false);
    if (error || (!bawaan && !data?.length)) {
      setForm({ ...form, pesan: error?.message?.includes('TERKUNCI') ? `Gaji ${labelBulan(bulan)} atau ${berikut} sudah dikunci. Buka kuncinya di Gaji Bulanan dulu.` : pesanGagal(error, 'Tanggal tutup buku belum tersimpan. Coba lagi.') });
      return;
    }
    setForm(null);
    onTersimpan();
  };

  return (
    <>
      {form && (
        <Modal judul="Tutup Buku" keterangan={labelBulan(bulan)} onTutup={tutupForm} onSimpan={simpan} isSubmitting={isSubmitting} pesan={form.pesan}>
          <div><label htmlFor="tutup-buku" className="ui-label">Dihitung Sampai Tanggal</label><input id="tutup-buku" type="date" autoFocus required min={`${bulan}-01`} max={akhir} value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className="ui-input" /></div>
          <p className="text-sm leading-relaxed text-stone-600">Absen setelah tanggal ini tidak dihitung. Penjualan setelah tanggal ini masuk insentif {berikut}. Lembur mengikuti bulan yang dipilih saat mengisinya.</p>
        </Modal>
      )}
      <div className="ui-alert-neutral mt-5"><CalendarCheck className="w-4 h-4 flex-shrink-0" />
        <span className="mr-auto">Tutup buku {lengkap(tutup)}. Insentif dari penjualan {lengkap(jualAwal)} s/d {lengkap(tutup)}{tutup < akhir && `, sesudahnya masuk ${berikut}`}.</span>
        {!terkunci && <button type="button" aria-label="Ubah tanggal tutup buku" onClick={() => setForm({ tanggal: tutup })} className="ui-action shrink-0"><Edit className="w-3.5 h-3.5" /> Ubah</button>}
      </div>
    </>
  );
}
