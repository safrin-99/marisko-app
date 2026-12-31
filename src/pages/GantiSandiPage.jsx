import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, LogOut } from 'lucide-react';
import { gantiSandi, signOutLocal } from '../lib/auth';

const KOSONG = { lama: '', baru: '', ulang: '' };
const ISIAN = [['lama', 'Kata Sandi Lama', 'current-password'], ['baru', 'Kata Sandi Baru', 'new-password'], ['ulang', 'Ulangi Kata Sandi Baru', 'new-password']];

// pertama: tampil menutupi seluruh aplikasi saat akun baru masuk pertama kali
export default function GantiSandiPage({ pertama = false, onSelesai }) {
  const [isi, setIsi] = useState(KOSONG);
  const [terlihat, setTerlihat] = useState({}); // kolom yang isinya sedang ditampilkan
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
        <p className="ui-page-subtitle">{pertama ? 'Kata sandi awal diketahui admin. Ganti dulu, supaya hanya Anda yang bisa membuka slip gaji Anda.' : 'Jangan berikan kata sandi Anda ke orang lain.'}</p>
        <div className="mt-6 space-y-4">
          {ISIAN.map(([kunci, labelBiasa, otomatis]) => {
            const label = pertama && kunci === 'lama' ? 'Kata Sandi Awal dari Admin' : labelBiasa, buka = terlihat[kunci], Ikon = buka ? EyeOff : Eye;
            return (
              <div key={kunci}>
                <label htmlFor={`sandi-${kunci}`} className="ui-label">{label}</label>
                <div className="relative">
                  <input id={`sandi-${kunci}`} type={buka ? 'text' : 'password'} required autoComplete={otomatis} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby={kunci === 'baru' ? 'sandi-syarat' : undefined} value={isi[kunci]} onChange={(e) => setIsi({ ...isi, [kunci]: e.target.value })} className="ui-input pr-12" />
                  <div className="absolute inset-y-0 right-0 pr-2 flex items-center">
                    <button type="button" onClick={() => setTerlihat({ ...terlihat, [kunci]: !buka })} aria-label={`${buka ? 'Sembunyikan' : 'Tampilkan'} ${label.toLowerCase()}`} className="text-stone-500 hover:text-stone-900 hover:bg-stone-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/45 p-2 rounded-md transition-colors"><Ikon className="h-[18px] w-[18px]" /></button>
                  </div>
                </div>
                {kunci === 'baru' && <p id="sandi-syarat" className="mt-1.5 text-xs text-stone-500">Minimal 8 karakter.</p>}
              </div>
            );
          })}
        </div>
        {pesan && <div role="status" className={`mt-4 ${pesan.jenis === 'sukses' ? 'ui-alert-neutral' : 'ui-alert-danger'}`}>{pesan.jenis === 'sukses' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />} {pesan.teks}</div>}
        <button type="submit" disabled={isSubmitting} className="ui-btn-primary w-full mt-6"><KeyRound className="w-4 h-4" /> {isSubmitting ? 'Menyimpan...' : 'Simpan Kata Sandi'}</button>
        {pertama && <button type="button" onClick={signOutLocal} className="ui-btn-secondary w-full mt-3"><LogOut className="w-4 h-4" /> Keluar</button>}
      </form>
    </div>
  );
}
