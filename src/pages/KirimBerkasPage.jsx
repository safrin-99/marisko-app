import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Send, ImagePlus, RotateCcw, RotateCw, Trash2, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { kompresFoto } from '../lib/kompres';
import { unggahBerkas, hapusBerkas } from '../lib/berkas';

// SAKTI: Print Station — Marketing/CS mengirim foto berkas konsumen ke antrean cetak. Foto dikecilkan di browser,
// lalu diunggah PARALEL lewat Penjaga Berkas (R2 privat). ADMIN mencetaknya dari halaman Antrean Cetak.
const MODAL_TUTUP = { isOpen: false, type: '', title: '', message: '' };
const MAKS_FOTO = 12;

export default function KirimBerkasPage() {
  const [kategori, setKategori] = useState([]);
  const [muatKategori, setMuatKategori] = useState(true);
  const [gagalKategori, setGagalKategori] = useState(false);
  const [dipilih, setDipilih] = useState(null);
  const [foto, setFoto] = useState([]); // { id, file, url, putaran }
  const [jumlahLembar, setJumlahLembar] = useState(1);
  const [jenisKertas, setJenisKertas] = useState('');
  const [catatan, setCatatan] = useState('');
  const [mengirim, setMengirim] = useState(false);
  const [progres, setProgres] = useState('');
  const [modal, setModal] = useState(MODAL_TUTUP);
  const idBerikut = useRef(1);
  const inputFile = useRef(null);
  const namaPengirim = localStorage.getItem('adminName') || '';

  const muatDaftarKategori = async () => {
    setMuatKategori(true);
    setGagalKategori(false);
    const { data, error } = await supabase.from('kategori_cetak').select('*').eq('is_active', true).order('urutan_tampil', { ascending: true });
    if (error) { setGagalKategori(true); setKategori([]); }
    else setKategori(data || []);
    setMuatKategori(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat daftar kategori sekali saat halaman dibuka
    muatDaftarKategori();
  }, []);

  // Alamat pratinjau dibersihkan saat halaman ditutup
  const fotoRef = useRef(foto);
  useEffect(() => { fotoRef.current = foto; });
  useEffect(() => () => fotoRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const tambahFoto = (daftar) => {
    const gambar = Array.from(daftar || []).filter((f) => f.type.startsWith('image/'));
    if (gambar.length === 0) return;
    setFoto((lama) => [...lama, ...gambar.map((file) => ({ id: idBerikut.current++, file, url: URL.createObjectURL(file), putaran: 0 }))].slice(0, MAKS_FOTO));
  };
  const putar = (id, arah) => setFoto((lama) => lama.map((f) => (f.id === id ? { ...f, putaran: (f.putaran + arah + 4) % 4 } : f)));
  const hapusFoto = (id) => setFoto((lama) => {
    const f = lama.find((x) => x.id === id);
    if (f) URL.revokeObjectURL(f.url);
    return lama.filter((x) => x.id !== id);
  });

  const reset = () => {
    foto.forEach((f) => URL.revokeObjectURL(f.url));
    setFoto([]);
    setDipilih(null);
    setJumlahLembar(1);
    setJenisKertas('');
    setCatatan('');
    if (inputFile.current) inputFile.current.value = '';
  };

  const kirim = async () => {
    if (!dipilih) { setModal({ isOpen: true, type: 'error', title: 'Pilih Jenis Dokumen', message: 'Pilih dulu jenis susunan cetak yang diinginkan.' }); return; }
    if (foto.length === 0) { setModal({ isOpen: true, type: 'error', title: 'Belum Ada Foto', message: 'Tambahkan minimal satu foto dokumen.' }); return; }
    if (dipilih.is_brosur && !(Number(jumlahLembar) >= 1)) { setModal({ isOpen: true, type: 'error', title: 'Jumlah Lembar', message: 'Isi jumlah lembar cetak brosur (minimal 1).' }); return; }

    setMengirim(true);
    setProgres('Membuat antrean...');
    let antreanId = null;
    const terunggah = []; // { storage_path, id }
    try {
      const { data: sesi } = await supabase.auth.getSession();
      const userId = sesi?.session?.user?.id;
      if (!userId) throw new Error('Sesi login berakhir. Silakan login kembali.');

      const { data: antrean, error: errAntrean } = await supabase.from('antrean_cetak').insert([{
        user_id: userId,
        kategori_id: dipilih.id,
        nama_pengirim_snapshot: namaPengirim || 'TANPA NAMA',
        nama_kategori_snapshot: dipilih.nama_kategori,
        kode_layout_snapshot: dipilih.kode_layout,
        jumlah_lembar: dipilih.is_brosur ? Number(jumlahLembar) : 1,
        jenis_kertas: dipilih.is_brosur ? (jenisKertas.trim() || null) : null,
        catatan: catatan.trim() || null,
      }]).select('id, nomor_antrean').single();
      if (errAntrean) throw errAntrean;
      antreanId = antrean.id;

      // Kecilkan + unggah + catat SEMUA foto bersamaan (bukan satu per satu)
      let selesai = 0;
      setProgres(`Mengunggah 0/${foto.length} foto...`);
      const hasil = await Promise.allSettled(foto.map(async (f, i) => {
        const kecil = await kompresFoto(f.file, f.putaran);
        const path = await unggahBerkas(antreanId, i + 1, kecil);
        const { data: baris, error } = await supabase.from('antrean_files').insert([{
          antrean_id: antreanId, storage_path: path, urutan: i + 1, ukuran_kb: Math.round(kecil.size / 1024),
        }]).select('id').single();
        if (error) { terunggah.push({ storage_path: path, id: null }); throw error; }
        terunggah.push({ storage_path: path, id: baris.id });
        selesai++;
        setProgres(`Mengunggah ${selesai}/${foto.length} foto...`);
      }));

      const gagal = hasil.filter((h) => h.status === 'rejected');
      if (gagal.length > 0) {
        const pesan = gagal[0].reason?.message || 'Koneksi terputus.';
        // Bersihkan yang sudah terlanjur terunggah lalu batalkan antreannya agar tidak setengah jadi
        await Promise.allSettled(terunggah.map(async (t) => {
          if (t.id) { await hapusBerkas(t.storage_path); await supabase.from('antrean_files').delete().eq('id', t.id); }
        }));
        await supabase.from('antrean_cetak').update({ status: 'BATAL' }).eq('id', antreanId);
        throw new Error(`${gagal.length} dari ${foto.length} foto gagal dikirim (${pesan}). Pengajuan dibatalkan, silakan coba kirim lagi.`);
      }

      reset();
      setModal({ isOpen: true, type: 'success', title: 'Terkirim ke Antrean!', message: `Nomor antrean ${antrean.nomor_antrean}. Berkas akan dicetak sesuai urutan masuk.` });
    } catch (err) {
      if (antreanId && terunggah.length === 0) {
        await supabase.from('antrean_cetak').update({ status: 'BATAL' }).eq('id', antreanId);
      }
      setModal({ isOpen: true, type: 'error', title: 'Gagal Mengirim', message: err?.message || 'Terjadi kesalahan saat mengirim. Periksa koneksi internet lalu coba lagi.' });
    }
    setProgres('');
    setMengirim(false);
  };

  const tutupModal = () => setModal(MODAL_TUTUP);

  const renderModal = () => {
    if (!modal.isOpen) return null;
    return createPortal(
      <div className="ui-overlay">
        <div className="absolute inset-0" onClick={tutupModal}></div>
        <div className="ui-modal">
          <div className="flex flex-col items-center text-center">
            {modal.type === 'success'
              ? <div className="ui-modal-icon-success"><CheckCircle2 className="w-6 h-6" /></div>
              : <div className="ui-modal-icon-danger"><AlertCircle className="w-6 h-6" /></div>}
            <h3 className="ui-modal-title">{modal.title}</h3>
            <p className="ui-modal-text">{modal.message}</p>
            <button onClick={tutupModal} className="ui-btn-primary w-full">{modal.type === 'success' ? 'Tutup' : 'Mengerti'}</button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <>
      {renderModal()}
      <div className="max-w-3xl mx-auto pb-12 space-y-6">
        <div>
          <h2 className="ui-page-title"><Send className="w-6 h-6 text-stone-500" /> Kirim Berkas Baru</h2>
          <p className="ui-page-subtitle">Pilih susunan cetak, tambahkan foto dokumen, lalu kirim ke antrean cetak.</p>
        </div>

        <div className="ui-card overflow-hidden">
          <div className="p-5 md:p-7 space-y-6">
            <div>
              <label className="ui-label">Pengirim</label>
              <div className="ui-input flex items-center bg-stone-100 text-stone-700 cursor-not-allowed select-none">{namaPengirim || '-'}</div>
            </div>

            <div>
              <label className="ui-label">Jenis Susunan Cetak</label>
              {muatKategori ? (
                <div className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</div>
              ) : gagalKategori ? (
                <div className="ui-alert-danger"><AlertCircle className="w-4 h-4 flex-shrink-0" /> Gagal terhubung ke server database. <button type="button" onClick={muatDaftarKategori} className="underline ml-1">Coba lagi</button></div>
              ) : kategori.length === 0 ? (
                <div className="ui-empty">Belum ada jenis susunan cetak yang tersedia.</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {kategori.map((k) => (
                    <button key={k.id} type="button" onClick={() => setDipilih(k)} disabled={mengirim} className={`${dipilih?.id === k.id ? 'ui-choice-active' : 'ui-choice'} !h-auto min-h-12 py-2`}>
                      {k.nama_kategori}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {dipilih?.is_brosur && (
              <div className="ui-panel p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label className="ui-label" htmlFor="jumlah-lembar">Jumlah Lembar</label><input id="jumlah-lembar" type="number" min="1" value={jumlahLembar} onChange={(e) => setJumlahLembar(e.target.value)} className="ui-input" /></div>
                <div><label className="ui-label" htmlFor="jenis-kertas">Jenis Kertas</label><input id="jenis-kertas" type="text" value={jenisKertas} onChange={(e) => setJenisKertas(e.target.value)} placeholder="HVS 80 gr / Art Paper..." className="ui-input" /></div>
              </div>
            )}

            <div>
              <label className="ui-label">Foto Dokumen ({foto.length}/{MAKS_FOTO})</label>
              <input ref={inputFile} id="input-foto" type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { tambahFoto(e.target.files); e.target.value = ''; }} />
              <label htmlFor="input-foto" className={`flex flex-col items-center justify-center gap-1.5 w-full py-8 rounded-lg border-2 border-dashed border-stone-300 bg-stone-50 text-stone-600 cursor-pointer hover:border-stone-400 transition-colors ${mengirim ? 'opacity-60 pointer-events-none' : ''}`}>
                <ImagePlus className="w-7 h-7 text-stone-400" />
                <span className="text-sm font-semibold text-stone-800">Pilih Gambar dari Perangkat</span>
                <span className="text-xs text-stone-500">Klik untuk membuka kamera / galeri foto. Bisa lebih dari satu.</span>
              </label>

              {foto.length > 0 && (
                <ul className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {foto.map((f, i) => (
                    <li key={f.id} className="ui-panel p-2 flex flex-col gap-2">
                      {/* Putaran ganjil: kotak gambar ditukar (75% × 133,33% dari kotak 4:3) lalu diputar, sehingga tepat memenuhi kotak */}
                      <div className="relative aspect-[4/3] bg-stone-200 rounded-md overflow-hidden">
                        <div className="absolute top-1/2 left-1/2 transition-transform" style={{ width: f.putaran % 2 ? '75%' : '100%', height: f.putaran % 2 ? '133.333%' : '100%', transform: `translate(-50%, -50%) rotate(${f.putaran * 90}deg)` }}>
                          <img src={f.url} alt={`Foto ${i + 1}`} className="w-full h-full object-contain" />
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-stone-600">#{i + 1}</span>
                        <div className="flex gap-1">
                          <button type="button" onClick={() => putar(f.id, -1)} disabled={mengirim} className="ui-btn-icon !w-8 !h-8" title="Putar ke kiri" aria-label={`Putar foto ${i + 1} ke kiri`}><RotateCcw className="w-4 h-4" /></button>
                          <button type="button" onClick={() => putar(f.id, 1)} disabled={mengirim} className="ui-btn-icon !w-8 !h-8" title="Putar ke kanan" aria-label={`Putar foto ${i + 1} ke kanan`}><RotateCw className="w-4 h-4" /></button>
                          <button type="button" onClick={() => hapusFoto(f.id)} disabled={mengirim} className="ui-btn-icon !w-8 !h-8 text-red-700" title="Hapus foto" aria-label={`Hapus foto ${i + 1}`}><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <label className="ui-label" htmlFor="catatan">Catatan (opsional)</label>
              <input id="catatan" type="text" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Mis. nama konsumen / keperluan cetak" className="ui-input" />
            </div>

            <div className="pt-2 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
              {progres && <span role="status" className="text-sm text-stone-600 sm:mr-auto">{progres}</span>}
              <button type="button" onClick={kirim} disabled={mengirim} className="ui-btn-primary w-full sm:w-auto px-8">
                {mengirim ? <><RefreshCw className="w-4 h-4 animate-spin" /> Mengirim...</> : <><Send className="w-4 h-4" /> Kirim ke Antrean</>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
