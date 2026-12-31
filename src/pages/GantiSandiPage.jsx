import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, LogOut } from 'lucide-react';
import { gantiSandi, signOutLocal } from '../lib/auth';

const KOSONG = { lama: '', baru: '', ulang: '' };
const ISIAN = [['lama', 'Kata Sandi Lama', 'current-password'], ['baru', 'Kata Sandi Baru', 'new-password'], ['ulang', 'Ulangi Kata Sandi Baru', 'new-password']];

// pertama: tampil menutupi seluruh aplikasi saat akun baru masuk pertama kali
export default function GantiSandiPage({ pertama = false, onSelesai }) {
  const [isi, setIsi] = useState(KOSONG);
  const [pesan, setPesan] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const simpan = async (e) => {
    e.preventDefault();
    if (isi.baru.length < 8) { setPesan({ jenis: 'gagal', teks: 'Kata sandi baru minimal 8 karakter.' }); return; }
    if (isi.baru !== isi.ulang) { setPesan({ jenis: 'gagal', teks: 'Kedua kata sandi baru tidak sama.' }); return; }
    setIsSubmitting(true); setPesan(null);
    const salah = await gantiSandi(isi.lama, isi.baru);
    setIsSubmitting(false);
    if (salah) { setPesan({ jenis: 'gagal', teks: salah }); return; }
    setIsi(KOSONG); setPesan({ jenis: 'sukses', teks: 'Kata sandi berhasil diganti.' });
    onSelesai?.();
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <form onSubmit={simpan} className="ui-card p-5 md:p-7">
        <h2 className="ui-page-title">{pertama ? 'Buat Kata Sandi Anda' : 'Ganti Kata Sandi'}</h2>
        <p className="ui-page-subtitle">{pertama ? 'Kata sandi awal diketahui admin. Ganti dulu, supaya hanya Anda yang bisa membuka slip gaji Anda.' : 'Minimal 8 karakter, dan jangan diberikan ke orang lain.'}</p>
        <div className="mt-6 space-y-4">
          {ISIAN.map(([kunci, label, otomatis]) => <div key={kunci}><label htmlFor={`sandi-${kunci}`} className="ui-label">{pertama && kunci === 'lama' ? 'Kata Sandi Awal dari Admin' : label}</label><input id={`sandi-${kunci}`} type="password" required autoComplete={otomatis} value={isi[kunci]} onChange={(e) => setIsi({ ...isi, [kunci]: e.target.value })} className="ui-input" /></div>)}
        </div>
        {pesan && <div role="status" className={`mt-4 ${pesan.jenis === 'sukses' ? 'ui-alert-neutral' : 'ui-alert-danger'}`}>{pesan.jenis === 'sukses' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />} {pesan.teks}</div>}
        <button type="submit" disabled={isSubmitting} className="ui-btn-primary w-full mt-6"><KeyRound className="w-4 h-4" /> {isSubmitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}</button>
        {pertama && <button type="button" onClick={signOutLocal} className="ui-btn-secondary w-full mt-3"><LogOut className="w-4 h-4" /> Keluar</button>}
      </form>
    </div>
  );
}
