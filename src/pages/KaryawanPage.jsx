import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Users, UserPlus, RefreshCw, X, Edit, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PilihanDropdown from '../components/PilihanDropdown';
import KolomCari from '../components/KolomCari';
import { labelTanggal } from '../lib/payroll';

// SAKTI: Data Karyawan (khusus ADMIN). Akun yang dihubungkan di sini menerima notifikasi cutinya sendiri (lihat SQL 17).
const FORM_KOSONG = { id: null, nama: '', jabatan: '', akun: '', masuk: '' };
const MODAL_TUTUP = { isOpen: false, type: '', title: '', message: '', actionData: null };

const rapikan = (teks) => teks.trim().replace(/\s+/g, ' ').toUpperCase();

const pesanGagal = (error) => {
  if (!navigator.onLine) return 'Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.';
  if (error?.code === '23505') {
    return error.message?.includes('karyawan_akun_unik')
      ? 'Akun itu sudah dihubungkan ke karyawan lain. Pilih akun lain.'
      : 'Nama itu sudah ada di daftar. Bila memang dua orang berbeda, tambahkan pembeda di belakang namanya.';
  }
  return 'Data karyawan belum tersimpan. Coba lagi.';
};

export default function KaryawanPage() {
  const [rows, setRows] = useState([]);
  const [akun, setAkun] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [cari, setCari] = useState('');
  const [form, setForm] = useState(FORM_KOSONG);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pesan, setPesan] = useState(null); // { jenis: 'sukses' | 'gagal', teks }
  const [modal, setModal] = useState(MODAL_TUTUP);
  const isianNama = useRef(null);

  const tutupModal = () => setModal(MODAL_TUTUP);

  const muatData = async () => {
    setIsLoading(true);
    const [karyawan, daftarAkun] = await Promise.all([
      supabase.from('karyawan').select('id, nama, jabatan, user_id, tanggal_masuk').order('nama'),
      supabase.rpc('admin_daftar_akun'),
    ]);
    setGagal(Boolean(karyawan.error));
    if (!karyawan.error) setRows(karyawan.data || []);
    if (!daftarAkun.error) setAkun(daftarAkun.data || []);
    setIsLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat daftar sekali saat halaman dibuka
    muatData();
  }, []);

  const simpan = async (e) => {
    e.preventDefault();
    const isi = { nama: rapikan(form.nama), jabatan: rapikan(form.jabatan), user_id: form.akun || null, tanggal_masuk: form.masuk || null };
    if (!isi.nama || !isi.jabatan) {
      setPesan({ jenis: 'gagal', teks: 'Nama dan jabatan wajib diisi.' });
      return;
    }
    setIsSubmitting(true);
    setPesan(null);
    const { data, error } = form.id
      ? await supabase.from('karyawan').update(isi).eq('id', form.id).select('id')
      : await supabase.from('karyawan').insert([isi]).select('id');
    setIsSubmitting(false);
    if (error || !data?.length) {
      setPesan({ jenis: 'gagal', teks: pesanGagal(error) });
      return;
    }
    setPesan({ jenis: 'sukses', teks: `${isi.nama} (${isi.jabatan}) berhasil disimpan.` });
    setForm(FORM_KOSONG);
    isianNama.current?.focus(); // langsung siap untuk nama berikutnya
    muatData();
  };

  const ubah = (row) => {
    setForm({ id: row.id, nama: row.nama, jabatan: row.jabatan, akun: row.user_id || '', masuk: row.tanggal_masuk || '' });
    setPesan(null);
    isianNama.current?.focus();
    isianNama.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const executeDelete = async (row) => {
    tutupModal();
    const { data: deleted, error } = await supabase.from('karyawan').delete().eq('id', row.id).select('id');
    if (error || !deleted?.length) {
      setModal({ isOpen: true, type: 'error', title: 'Gagal Menghapus', message: error?.code === '23503' ? `${row.nama} punya data gaji atau absen. Bila sudah berhenti, nonaktifkan di Master Gaji supaya riwayatnya tetap ada.` : `${row.nama} belum terhapus. Periksa koneksi internet lalu coba lagi.`, actionData: null });
      return;
    }
    if (form.id === row.id) setForm(FORM_KOSONG);
    setPesan({ jenis: 'sukses', teks: `${row.nama} dihapus dari daftar.` });
    muatData();
  };

  const daftarJabatan = [...new Set(rows.map((r) => r.jabatan))].sort();
  const akunMilik = (id) => akun.find((a) => a.id === id);
  // ADMIN sudah punya loncengnya sendiri; satu akun hanya untuk satu karyawan
  const opsiAkun = [
    { value: '', label: 'Belum punya akun' },
    ...akun.filter((a) => a.role && a.role !== 'ADMIN' && !rows.some((r) => r.user_id === a.id && r.id !== form.id))
      .map((a) => ({ value: a.id, label: a.nama ? `${a.nama} (${a.email})` : a.email })),
  ];
  const kunci = cari.trim().toUpperCase();
  const tampil = kunci ? rows.filter((r) => `${r.nama} ${r.jabatan}`.includes(kunci)) : rows;

  const renderModal = () => {
    if (!modal.isOpen) return null;
    return createPortal(
      <div className="ui-overlay">
        <div className="absolute inset-0" onClick={tutupModal}></div>
        <div className="ui-modal">
          <div className="flex flex-col items-center text-center">
            <div className="ui-modal-icon-danger"><AlertCircle className="w-6 h-6" /></div>
            <h3 className="ui-modal-title">{modal.title}</h3>
            <p className="ui-modal-text">{modal.message}</p>
            <div className="flex w-full gap-3 justify-center">
              {modal.type === 'confirm_delete' ? (
                <><button onClick={tutupModal} className="ui-btn-secondary flex-1">Batal</button><button onClick={() => executeDelete(modal.actionData)} className="ui-btn-danger flex-1">Ya, Hapus</button></>
              ) : (
                <button onClick={tutupModal} className="ui-btn-primary w-full">Mengerti</button>
              )}
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <>
      {renderModal()}
      <div className="max-w-5xl mx-auto pb-12 space-y-6">
        <div className="ui-card">
          <div className="p-5 md:p-7">
            <div className="mb-7 flex justify-between items-start gap-4">
              <div>
                <h2 className="ui-page-title">{form.id ? 'Edit Data Karyawan' : 'Data Karyawan'}</h2>
                <p className="ui-page-subtitle">Daftar nama dan jabatan karyawan dealer</p>
              </div>
              {form.id && <span className="ui-badge-warning px-2 py-1 shrink-0"><Edit className="w-3.5 h-3.5" /> Mengedit Data</span>}
            </div>

            <form onSubmit={simpan} className="space-y-6">
              {pesan && (
                <div role="status" className={pesan.jenis === 'sukses' ? 'ui-alert-neutral' : 'ui-alert-danger'}>
                  {pesan.jenis === 'sukses' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />} {pesan.teks}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                <div><label htmlFor="karyawan-nama" className="ui-label">Nama Karyawan</label><input id="karyawan-nama" ref={isianNama} type="text" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} required autoComplete="off" placeholder="Contoh: AUFAR" className="ui-input uppercase placeholder:normal-case" /></div>
                <div>
                  <label htmlFor="karyawan-jabatan" className="ui-label">Jabatan</label>
                  <input id="karyawan-jabatan" type="text" list="daftar-jabatan" value={form.jabatan} onChange={(e) => setForm({ ...form, jabatan: e.target.value })} required autoComplete="off" placeholder="Contoh: STAFF ADMIN" className="ui-input uppercase placeholder:normal-case" />
                  <datalist id="daftar-jabatan">{daftarJabatan.map((j) => <option key={j} value={j} />)}</datalist>
                </div>
                <div>
                  <label htmlFor="karyawan-masuk" className="ui-label">Mulai Kerja (Opsional)</label>
                  <input id="karyawan-masuk" type="date" value={form.masuk} onChange={(e) => setForm({ ...form, masuk: e.target.value })} className="ui-input" />
                  <p className="mt-2 text-xs text-stone-500">Isi untuk karyawan baru, supaya hari sebelum tanggal ini tidak dihitung kosong di Rekap Absen.</p>
                </div>
                <div>
                  <label className="ui-label">Akun Login (Opsional)</label>
                  <PilihanDropdown value={form.akun} onChange={(v) => setForm({ ...form, akun: v })} options={opsiAkun} placeholder="Belum punya akun" />
                  <p className="mt-2 text-xs text-stone-500">Akun ini akan menerima notifikasi cuti karyawan tersebut, jadi pilih akun yang dipakai sendiri. Akun baru dibuat di <Link to="/settings" className="font-semibold text-stone-900 underline underline-offset-2">Pengaturan Akun</Link>.</p>
                </div>
              </div>
              <div className="pt-6 border-t border-stone-200 flex flex-col sm:flex-row justify-end items-center gap-3">
                {form.id && <button type="button" disabled={isSubmitting} onClick={() => { setForm(FORM_KOSONG); setPesan(null); }} className="ui-btn-secondary w-full sm:w-auto"><X className="w-4 h-4" /> Batal Edit</button>}
                <button type="submit" disabled={isSubmitting} className="ui-btn-primary w-full sm:w-auto px-8">{isSubmitting ? <><RefreshCw className="w-4 h-4 animate-spin" /> Memproses...</> : form.id ? <><Edit className="w-4 h-4" /> Simpan Perubahan</> : <><UserPlus className="w-4 h-4" /> Tambah Karyawan</>}</button>
              </div>
            </form>
          </div>
        </div>

        <div className="ui-card overflow-hidden">
          <div className="ui-card-header">
            <h3 className="ui-card-title"><Users className="w-4 h-4 text-stone-500" /> Daftar Karyawan <span className="font-normal text-stone-500 tabular-nums">({rows.length})</span></h3>
            <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
              <KolomCari value={cari} onChange={setCari} placeholder="Cari nama / jabatan..." label="Cari karyawan" />
              <button onClick={muatData} disabled={isLoading} className="ui-btn-sm w-full sm:w-auto"><RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Segarkan Data</button>
            </div>
          </div>
          <div className="ui-table-wrap ui-scroll-thin">
            <table className="ui-table">
              <thead className="ui-thead"><tr><th className="ui-th">Nama</th><th className="ui-th">Jabatan</th><th className="ui-th">Mulai Kerja</th><th className="ui-th">Akun Login</th><th className="ui-th text-right">Aksi</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {isLoading && rows.length === 0 ? (
                  <tr><td colSpan={5} className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</td></tr>
                ) : gagal ? (
                  <tr><td colSpan={5} className="ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.</td></tr>
                ) : tampil.length === 0 ? (
                  <tr><td colSpan={5} className="ui-empty">{kunci ? 'Tidak ada karyawan yang cocok.' : 'Belum ada karyawan. Isi nama dan jabatan di atas untuk menambahkan yang pertama.'}</td></tr>
                ) : tampil.map((row) => (
                  <tr key={row.id} className="ui-tr">
                    <td className="ui-td font-semibold text-stone-900">{row.nama}</td>
                    <td className="ui-td">{row.jabatan}</td>
                    <td className="ui-td whitespace-nowrap">{row.tanggal_masuk ? `${labelTanggal(row.tanggal_masuk)} ${row.tanggal_masuk.slice(0, 4)}` : <span className="text-stone-500">Belum diisi</span>}</td>
                    <td className="ui-td">{row.user_id ? (akunMilik(row.user_id)?.email || 'Terhubung') : <span className="text-stone-500">Belum punya akun</span>}</td>
                    <td className="ui-td whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => ubah(row)} className="ui-action"><Edit className="w-3.5 h-3.5" /> Edit</button>
                        <button onClick={() => setModal({ isOpen: true, type: 'confirm_delete', title: 'Yakin Ingin Menghapus?', message: `${row.nama} (${row.jabatan}) akan dihapus dari daftar karyawan. Riwayat cuti dan akun loginnya tidak ikut terhapus.`, actionData: row })} className="ui-action-danger"><Trash2 className="w-3.5 h-3.5" /> Del</button>
                      </div>
                    </td>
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
