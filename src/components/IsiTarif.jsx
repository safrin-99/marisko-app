import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { pesanGagal } from '../lib/payroll';
import Modal from './Modal';

const KOLOM = [['tarif_cs', 'Counter sales'], ['tarif_marketing', 'Marketing dan staf']];

// Tarif satu motor. tarif: { jenis_motor, tarif_cs, tarif_marketing }; jenis_motor kosong = motor baru
export default function IsiTarif({ tarif, sudahAda = [], onTutup, onTersimpan }) {
  const [form, setForm] = useState(tarif);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pesan, setPesan] = useState('');
  const baru = !tarif.jenis_motor;

  const simpan = async () => {
    const jenis_motor = form.jenis_motor.replace(/\s+/g, ' ').trim().toUpperCase();
    if (baru && sudahAda.includes(jenis_motor)) { setPesan('Motor ini sudah ada di daftar.'); return; }
    setIsSubmitting(true); setPesan('');
    const { data, error } = await supabase.from('insentif_tarif').upsert([{ jenis_motor, tarif_cs: form.tarif_cs, tarif_marketing: form.tarif_marketing }]).select('jenis_motor');
    setIsSubmitting(false);
    if (error || !data?.length) setPesan(pesanGagal(error, 'Tarif belum tersimpan. Coba lagi.')); else onTersimpan(jenis_motor);
  };

  return (
    <Modal judul={baru ? 'Tambah Motor' : tarif.jenis_motor} keterangan="Rupiah per unit terjual. Kosong berarti belum diisi, 0 berarti tanpa insentif." onTutup={onTutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={pesan} nonaktif={!form.jenis_motor.trim()}>
      {baru && <div><label htmlFor="tarif-motor" className="ui-label">Jenis Motor</label><input id="tarif-motor" value={form.jenis_motor} onChange={(e) => setForm({ ...form, jenis_motor: e.target.value })} autoComplete="off" placeholder="Tulis persis seperti di Excel" className="ui-input" /></div>}
      {KOLOM.map(([kunci, label]) => (
        <div key={kunci}><label htmlFor={kunci} className="ui-label">{label} (Rp)</label><input id={kunci} type="text" inputMode="numeric" autoComplete="off" value={form[kunci] === null ? '' : formatRupiah(form[kunci])} onChange={(e) => setForm({ ...form, [kunci]: /\d/.test(e.target.value) ? Math.min(parseNumber(e.target.value), 1e8) : null })} placeholder="Belum diisi" className="ui-input-number" /></div>
      ))}
    </Modal>
  );
}
