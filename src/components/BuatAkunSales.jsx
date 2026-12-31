import React, { useCallback, useState } from 'react';
import { Copy, Download, UserPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { kelompokJabatan } from '../lib/karyawan';
import { unduhBerkas } from '../lib/unduh';
import Modal from './Modal';

// Tanpa huruf dan angka yang mirip (l, 1, o, 0), supaya mudah diketik dari kertas
const HURUF = 'abcdefghjkmnpqrstuvwxyz23456789';
const sandiAcak = () => { const hasil = []; while (hasil.length < 10) { const [n] = crypto.getRandomValues(new Uint8Array(1)); if (n < HURUF.length * 8) hasil.push(HURUF[n % HURUF.length]); } return hasil.join(''); };
const pesanMasuk = (h) => `Akun MARISKO.APP untuk ${h.nama}\nAlamat: ${window.location.origin}\nNama pengguna: ${h.pengguna}\nKata sandi awal: ${h.sandi}\nGanti kata sandinya saat pertama masuk, dan jangan diberikan ke orang lain.`;

// SAKTI: Akun Marketing, CS, dan Kepala Pos dibuat sekaligus dari Data Karyawan (SQL 32). Kata sandi awal hanya tampil sekali di sini
// dan tidak disimpan di mana pun; bila hilang, buat yang baru di Pengaturan Akun.
export default function BuatAkunSales({ orang, onSelesai }) {
  const calon = orang.filter((o) => !o.user_id && (['Marketing', 'CS'].includes(kelompokJabatan(o.jabatan)) || /^KEPALA\s+POS\s/i.test(o.jabatan)));
  const [buka, setBuka] = useState(false);
  const [hasil, setHasil] = useState(null); // [{ id, nama, pengguna, sandi }]
  const [ke, setKe] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pesan, setPesan] = useState('');
  const [disalin, setDisalin] = useState('');
  const [tersimpan, setTersimpan] = useState(false);
  const tutup = useCallback(() => {
    if (isSubmitting) return;
    // Klik di luar popup tidak boleh langsung menghilangkan kata sandi yang belum disimpan
    if (hasil && !tersimpan) { setTersimpan(true); setPesan('Kata sandi belum diunduh. Unduh dulu, atau tutup sekali lagi bila memang tidak perlu.'); return; }
    setTersimpan(false); setBuka(false); setHasil(null); setPesan(''); setDisalin('');
  }, [isSubmitting, hasil, tersimpan]);

  const buat = async () => {
    setIsSubmitting(true); setPesan('');
    const jadi = [], gagal = [];
    for (const [i, o] of calon.entries()) {
      setKe(i + 1);
      const sandi = sandiAcak(), { data, error } = await supabase.rpc('admin_buat_akun_karyawan', { p_karyawan: o.id, p_password: sandi });
      if (error) gagal.push(o.nama); else jadi.push({ id: o.id, nama: o.nama, pengguna: data, sandi });
    }
    setIsSubmitting(false);
    if (gagal.length) setPesan(`Belum dibuat: ${gagal.join(', ')}. ${jadi.length ? 'Simpan dulu yang sudah jadi, lalu ulangi untuk sisanya.' : 'Periksa koneksi internet lalu coba lagi.'}`);
    if (jadi.length) { setHasil(jadi); onSelesai(); }
  };
  const salin = async (h) => { try { await navigator.clipboard.writeText(pesanMasuk(h)); setDisalin(h.id); } catch { setPesan('Tidak bisa menyalin. Pakai tombol Unduh Daftar.'); } };
  const unduh = () => { setTersimpan(true); setPesan(''); unduhBerkas(new Blob([hasil.map(pesanMasuk).join('\n\n')], { type: 'text/plain;charset=utf-8' }), 'Akun MARISKO.APP.txt'); };

  if (!calon.length && !buka) return null;
  return (
    <>
      <div className="ui-card px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="text-sm text-stone-600 sm:mr-auto"><span className="font-semibold text-stone-900">{calon.length} Marketing, CS, atau Kepala Pos belum punya akun.</span> Dengan akun, mereka bisa melihat slip gaji sendiri dan penjualan.</p>
        <button type="button" onClick={() => setBuka(true)} className="ui-btn-primary w-full sm:w-auto sm:flex-shrink-0 whitespace-nowrap"><UserPlus className="w-4 h-4" /> Buat Akun Sekaligus</button>
      </div>
      {buka && !hasil && (
        <Modal judul="Buat Akun" keterangan={`${calon.length} akun dibuat dengan kata sandi awal acak, yang wajib diganti saat pertama masuk.`} onTutup={tutup} onSimpan={buat} isSubmitting={isSubmitting} pesan={pesan} labelSimpan={`Buat ${calon.length} Akun`} labelProses={`Membuat ${ke} dari ${calon.length}...`}>
          <ul className="max-h-72 overflow-y-auto ui-scroll-thin divide-y divide-stone-100 border border-stone-200 rounded-xl">{calon.map((o) => <li key={o.id} className="px-3.5 py-2 flex justify-between gap-3 text-sm"><span className="font-semibold text-stone-900">{o.nama}</span><span className="text-right text-stone-500">{o.jabatan}</span></li>)}</ul>
        </Modal>
      )}
      {buka && hasil && (
        <Modal judul={`${hasil.length} Akun Sudah Jadi`} keterangan="Kata sandi awal hanya tampil sekali. Unduh atau salin sebelum ditutup, lalu bagikan langsung ke orangnya, jangan ke grup." onTutup={tutup} pesan={pesan} lebar="max-w-xl">
          <button type="button" onClick={unduh} className="ui-btn-primary w-full"><Download className="w-4 h-4" /> Unduh Daftar</button>
          <ul className="max-h-80 overflow-y-auto ui-scroll-thin divide-y divide-stone-100 border border-stone-200 rounded-xl">
            {hasil.map((h) => (
              <li key={h.id} className="px-3.5 py-2.5 flex items-center gap-3 text-sm">
                <span className="flex-1 min-w-0"><span className="block font-semibold text-stone-900 truncate">{h.nama}</span><span className="block font-mono text-[13px] text-stone-600 break-all">{h.pengguna} / {h.sandi}</span></span>
                <button type="button" aria-label={`Salin akun ${h.nama}`} onClick={() => salin(h)} className="ui-action flex-shrink-0"><Copy className="w-3.5 h-3.5" /> {disalin === h.id ? 'Disalin' : 'Salin'}</button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
