import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Edit, RefreshCw, X, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { kolomUntuk, rapikanNilai, bersihkanForm, periksaForm, hitungTotal, kolomKosong } from '../lib/formSusunan';

// SAKTI: Print Station — ADMIN mengoreksi antrean yang sudah Selesai (mis. salah ketik OTR / nama sales)
// lalu bisa langsung Cetak Ulang. Yang bisa diubah: data yang ikut tercetak (sesuai jenis susunannya),
// nama & bagian pengirim, jumlah lembar (Cetak Brosur), dan catatan. Foto & jenis susunan TIDAK diubah.
// Hanya ADMIN yang boleh mengubah antrean (aturan akses database + pemicu batasi_antrean_staf).
const PILIH_ANTREAN = '*, antrean_files(id, storage_path, urutan)';

export default function SuntingAntrean({ baris, onBatal, onTersimpan }) {
  const kodeLayout = baris.kode_layout_snapshot;
  const kolomForm = kolomUntuk(kodeLayout);
  const brosur = kodeLayout === 'layout_brosur';
  const [nama, setNama] = useState(baris.nama_pengirim_snapshot || '');
  const [bagian, setBagian] = useState(baris.bagian_pengirim || '');
  const [dataForm, setDataForm] = useState(() => ({ ...(baris.data_form || {}) }));
  const [jumlahLembar, setJumlahLembar] = useState(String(baris.jumlah_lembar || 1));
  const [catatan, setCatatan] = useState(baris.catatan || '');
  const [tandaiKosong, setTandaiKosong] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [galat, setGalat] = useState('');

  const isianKosong = tandaiKosong ? new Set(kolomKosong(kodeLayout, dataForm)) : new Set();
  // SAKTI: Teks disimpan apa adanya selama diketik dan hanya TAMPIL kapital lewat CSS. Mengubahnya di tengah ketikan membuat keyboard HP
  // menghapus atau mengulang kata saat spasi ditekan. Huruf kapital yang sebenarnya dipasang bersihkanForm saat disimpan.
  const ubahKolom = (k, nilai) => setDataForm((d) => ({ ...d, [k.kunci]: k.jenis === 'teks' ? nilai : rapikanNilai(k, nilai) }));

  const simpan = async () => {
    setGalat('');
    const namaBersih = nama.replace(/\s+/g, ' ').trim().toUpperCase();
    if (namaBersih.length < 2) { setGalat('Tulis nama Marketing / CS pengirim berkas ini.'); return; }
    if (brosur && !(Number(jumlahLembar) >= 1)) { setGalat('Isi jumlah cetak brosur (minimal 1 lembar).'); return; }
    const galatForm = kolomForm.length > 0 ? periksaForm(kodeLayout, dataForm) : null;
    if (galatForm) { setTandaiKosong(true); setGalat(galatForm); return; }

    const perubahan = {
      nama_pengirim_snapshot: namaBersih.slice(0, 60),
      bagian_pengirim: bagian === 'MARKETING' || bagian === 'CS' ? bagian : null,
      catatan: catatan.trim() || null,
      ...(brosur ? { jumlah_lembar: Math.floor(Number(jumlahLembar)) } : {}),
      // Hanya jenis berformulir — jenis lain (KK, Suami Istri, dll.) tidak memakai kolom ini
      ...(kolomForm.length > 0 ? { data_form: bersihkanForm(kodeLayout, dataForm) } : {}),
    };

    setMenyimpan(true);
    const { data, error } = await supabase.from('antrean_cetak').update(perubahan).eq('id', baris.id).select(PILIH_ANTREAN);
    setMenyimpan(false);
    if (error || !data || data.length === 0) {
      setGalat(/42501|tidak boleh/i.test(`${error?.code || ''} ${error?.message || ''}`)
        ? 'Hanya ADMIN yang boleh mengubah antrean.'
        : 'Perubahan belum tersimpan. Periksa koneksi internet lalu coba lagi.');
      return;
    }
    onTersimpan(data[0]);
  };

  return createPortal(
    <div className="ui-overlay">
      <div className="absolute inset-0" onClick={menyimpan ? undefined : onBatal}></div>
      <div className="ui-modal max-w-lg" role="dialog" aria-modal="true" aria-labelledby="judul-sunting-antrean">
        <div className="flex items-start justify-between gap-3 mb-1">
          <h3 id="judul-sunting-antrean" className="ui-modal-title flex items-center gap-2"><Edit className="w-5 h-5 text-stone-500" /> Edit Antrean #{baris.nomor_antrean}</h3>
          <button type="button" onClick={onBatal} disabled={menyimpan} className="ui-btn-icon !w-8 !h-8" aria-label="Tutup"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-sm text-stone-600 mb-5">{baris.nama_kategori_snapshot}. Foto dan jenis susunan tidak ikut diubah.</p>

        <div className="space-y-5">
          <div>
            <span className="ui-label" id="label-bagian-sunting">Bagian</span>
            <div className="grid grid-cols-2 gap-2 mb-4" role="radiogroup" aria-labelledby="label-bagian-sunting">
              {[{ nilai: 'MARKETING', label: 'Marketing' }, { nilai: 'CS', label: 'CS' }].map((p) => (
                <button key={p.nilai} type="button" role="radio" aria-checked={bagian === p.nilai} onClick={() => setBagian(p.nilai)} disabled={menyimpan} className={bagian === p.nilai ? 'ui-choice-active' : 'ui-choice'}>
                  {p.label}
                </button>
              ))}
            </div>
            <label className="ui-label" htmlFor="sunting-nama">Nama Marketing / CS *</label>
            <input id="sunting-nama" type="text" autoComplete="off" value={nama} autoCapitalize="characters" onChange={(e) => setNama(e.target.value)} disabled={menyimpan} className="ui-input uppercase placeholder:normal-case" />
          </div>

          {(kolomForm.length > 0 || brosur) && (
            <div className="ui-panel p-4">
              <span className="ui-label">{brosur ? 'Data Cetak Brosur' : 'Data Pengajuan'}</span>
              {!brosur && <p className="text-xs text-stone-500 mb-4">Ikut tercetak saat Cetak Ulang.</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {kolomForm.map((k) => (
                  <div key={k.kunci} className={k.lebar ? 'sm:col-span-2' : ''}>
                    <label className="ui-label" htmlFor={`sunting-${k.kunci}`}>{k.label}{k.satuan ? ` (${k.satuan})` : ''}{k.wajib ? ' *' : ''}</label>
                    <input
                      id={`sunting-${k.kunci}`}
                      type={k.jenis === 'hp' ? 'tel' : 'text'}
                      inputMode={k.jenis === 'hp' ? 'tel' : k.jenis === 'teks' ? undefined : 'numeric'}
                      autoComplete="off"
                      autoCapitalize={k.jenis === 'teks' ? 'characters' : undefined}
                      value={k.otomatis ? hitungTotal(dataForm) : (dataForm[k.kunci] || '')}
                      readOnly={k.otomatis}
                      onChange={(e) => ubahKolom(k, e.target.value)}
                      placeholder={k.contoh}
                      disabled={menyimpan}
                      aria-invalid={isianKosong.has(k.kunci) || undefined}
                      className={`ui-input ${k.jenis === 'teks' ? 'uppercase placeholder:normal-case' : ''} ${k.otomatis ? 'bg-stone-100 text-stone-700 cursor-not-allowed' : ''} ${isianKosong.has(k.kunci) ? '!border-red-500 !bg-red-50' : ''}`}
                    />
                    {isianKosong.has(k.kunci) && <p className="mt-1 text-xs font-semibold text-red-600">Wajib diisi</p>}
                  </div>
                ))}
                {brosur && (
                  <div className="sm:col-span-2">
                    <label className="ui-label" htmlFor="sunting-jumlah-lembar">Jumlah Cetak (Berapa Lembar) *</label>
                    <input id="sunting-jumlah-lembar" type="number" min="1" inputMode="numeric" value={jumlahLembar} onChange={(e) => setJumlahLembar(e.target.value)} disabled={menyimpan} className="ui-input" />
                  </div>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="ui-label" htmlFor="sunting-catatan">Catatan (Opsional)</label>
            <input id="sunting-catatan" type="text" value={catatan} onChange={(e) => setCatatan(e.target.value)} disabled={menyimpan} placeholder="Mis. nama konsumen / keperluan cetak" className="ui-input" />
          </div>

          {galat && <div className="ui-alert-danger" role="alert"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {galat}</div>}

          <div className="flex gap-3">
            <button type="button" onClick={onBatal} disabled={menyimpan} className="ui-btn-secondary flex-1">Batal</button>
            <button type="button" onClick={simpan} disabled={menyimpan} className="ui-btn-primary flex-1">
              {menyimpan ? <><RefreshCw className="w-4 h-4 animate-spin" /> Menyimpan...</> : 'Simpan'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
