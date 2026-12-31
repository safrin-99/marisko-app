import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Users, UserPlus, UserMinus, UserX, RefreshCw, X, Edit, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import PilihanDropdown from '../components/PilihanDropdown';
import Modal from '../components/Modal';
import { KeadaanMuat } from '../components/KepalaPayroll';
import BuatAkunSales from '../components/BuatAkunSales';
import SaringKaryawan from '../components/SaringKaryawan';
import { labelTanggal } from '../lib/payroll';
import { SARING_KOSONG, STATUS_KERJA, bagiKaryawan, cocokSaring, hariIni, labelStatus, sedangMenyaring } from '../lib/karyawan';

// SAKTI: Data Karyawan (khusus ADMIN). Akun yang dihubungkan di sini menerima notifikasi cutinya sendiri (lihat SQL 17).
const FORM_KOSONG = { id: null, nama: '', jabatan: '', akun: '', masuk: '', status: '' };
const MODAL_TUTUP = { isOpen: false, type: '', title: '', message: '', actionData: null };

const tanggalLengkap = (t) => `${labelTanggal(t)} ${t.slice(0, 4)}`;
const rapikan = (teks) => teks.trim().replace(/\s+/g, ' ').toUpperCase();

const pesanGagal = (error) => {
  if (!navigator.onLine) return 'Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.';
  if (error?.code === '23505') {
    return error.message?.includes('karyawan_akun_unik')
      ? 'Akun itu sudah dihubungkan ke karyawan lain. Pilih akun lain.'
      : 'Nama itu sudah ada di daftar. Bila memang dua orang berbeda, tambahkan pembeda di belakang namanya.';
  }
  if (error?.message?.includes('karyawan_keluar_setelah_masuk')) return 'Tanggal terakhir bekerja tidak boleh sebelum tanggal mulai kerja.';
  return 'Data karyawan belum tersimpan. Coba lagi.';
};

export default function KaryawanPage() {
  const [rows, setRows] = useState([]);
  const [akun, setAkun] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [saring, setSaring] = useState(SARING_KOSONG);
  const [keluar, setKeluar] = useState(null); // { row, tanggal, pesan }
  const [form, setForm] = useState(FORM_KOSONG);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pesan, setPesan] = useState(null); // { jenis: 'sukses' | 'gagal', teks }
  const [modal, setModal] = useState(MODAL_TUTUP);
  const isianNama = useRef(null);

  const tutupModal = () => setModal(MODAL_TUTUP);

  const muatData = async () => {
    setIsLoading(true);
    const [karyawan, daftarAkun] = await Promise.all([
      supabase.from('karyawan').select('id, nama, jabatan, user_id, tanggal_masuk, tanggal_keluar, status_kerja').order('nama'),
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
    const isi = { nama: rapikan(form.nama), jabatan: rapikan(form.jabatan), user_id: form.akun || null, tanggal_masuk: form.masuk || null, status_kerja: form.status || null };
    if (!isi.nama || !isi.jabatan || !isi.status_kerja) {
      setPesan({ jenis: 'gagal', teks: 'Nama, jabatan, dan status kerja wajib diisi.' });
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
    setForm({ id: row.id, nama: row.nama, jabatan: row.jabatan, akun: row.user_id || '', masuk: row.tanggal_masuk || '', status: row.status_kerja || '' });
    setPesan(null);
    isianNama.current?.focus();
    isianNama.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // Ubah satu keterangan langsung dari tabel. Hasil: teks kesalahan, atau kosong bila tersimpan
  const ubahCepat = async (row, isi, sukses) => {
    setIsSubmitting(true); setPesan(null);
    const { data, error } = await supabase.from('karyawan').update(isi).eq('id', row.id).select('id');
    setIsSubmitting(false);
    if (error || !data?.length) return pesanGagal(error);
    setRows((p) => p.map((r) => (r.id === row.id ? { ...r, ...isi } : r)));
    if (form.id === row.id) setForm(FORM_KOSONG);
    setPesan({ jenis: 'sukses', teks: sukses });
    return '';
  };
  const cepat = async (...isi) => { const salah = await ubahCepat(...isi); if (salah) setPesan({ jenis: 'gagal', teks: salah }); };
  const simpanKeluar = async () => {
    const { row, tanggal } = keluar;
    const salah = !tanggal ? 'Isi tanggal terakhir bekerja.' : await ubahCepat(row, { tanggal_keluar: tanggal }, tanggal > hariIni() ? `${row.nama} terakhir bekerja ${tanggalLengkap(tanggal)}. Pindah ke Tidak Aktif pada tanggal itu.` : `${row.nama} dipindahkan ke Karyawan Tidak Aktif.`);
    setKeluar((k) => (salah ? k && { ...k, pesan: salah } : null));
  };
  const tutupKeluar = useCallback(() => setKeluar(null), []);

  const executeDelete = async (row) => {
    tutupModal();
    const { data: deleted, error } = await supabase.from('karyawan').delete().eq('id', row.id).select('id');
    if (error || !deleted?.length) {
      setModal({ isOpen: true, type: 'error', title: 'Gagal Menghapus', message: error?.code === '23503' ? `${row.nama} punya data gaji atau absen. Bila sudah berhenti, pakai tombol Keluar supaya riwayatnya tetap ada.` : `${row.nama} belum terhapus. Periksa koneksi internet lalu coba lagi.`, actionData: null });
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
  const bagi = bagiKaryawan(rows, hariIni());
  const kelompok = bagi.kelompok.map((k) => ({ ...k, orang: k.orang.filter((r) => cocokSaring(saring, r)) })).filter((k) => k.orang.length);
  const tidakAktif = bagi.keluar.filter((r) => cocokSaring(saring, r));
  const menyaring = sedangMenyaring(saring);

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
      {keluar && (
        <Modal judul={`${keluar.row.nama} Keluar`} keterangan={keluar.row.jabatan} onTutup={tutupKeluar} onSimpan={simpanKeluar} isSubmitting={isSubmitting} pesan={keluar.pesan}>
          <div><label htmlFor="tanggal-keluar" className="ui-label">Tanggal Terakhir Bekerja</label><input id="tanggal-keluar" type="date" autoFocus required min={keluar.row.tanggal_masuk || undefined} value={keluar.tanggal} onChange={(e) => setKeluar({ ...keluar, tanggal: e.target.value })} className="ui-input" /></div>
          <p className="text-sm leading-relaxed text-stone-600">Absen dan gajinya tetap dihitung sampai tanggal ini, sesudahnya tidak ikut lagi. Riwayatnya tidak terhapus.</p>
          {keluar.row.user_id && <p className="ui-alert-danger"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>Akun loginnya ({akunMilik(keluar.row.user_id)?.email || 'terhubung'}) tetap bisa masuk. Tutup di <Link to="/settings" className="font-semibold underline underline-offset-2">Pengaturan Akun</Link>.</span></p>}
        </Modal>
      )}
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
                <div><label className="ui-label">Status Kerja</label><PilihanDropdown value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={STATUS_KERJA} placeholder="Pilih tetap atau kontrak" /></div>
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

        <div className="ui-card px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <p className="text-sm text-stone-600 tabular-nums sm:mr-auto"><span className="font-semibold text-stone-900">{bagi.aktif.length} karyawan aktif</span>{bagi.keluar.length > 0 && `, ${bagi.keluar.length} tidak aktif`}</p>
          <SaringKaryawan saring={saring} onChange={setSaring} orang={rows} />
          <button type="button" onClick={muatData} disabled={isLoading} className="ui-btn-sm w-full sm:w-auto"><RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Segarkan Data</button>
        </div>

        {!gagal && <BuatAkunSales orang={bagi.aktif} onSelesai={muatData} />}

        {(isLoading && !rows.length) || gagal ? <KeadaanMuat gagal={gagal} />
          : !kelompok.length && !tidakAktif.length && <div className="ui-card ui-empty">{menyaring ? 'Tidak ada karyawan yang cocok.' : 'Belum ada karyawan. Isi nama dan jabatan di atas untuk menambahkan yang pertama.'}</div>}

        {!gagal && kelompok.map((k) => (
          <div key={k.kunci} className="ui-card overflow-hidden">
            <div className="ui-card-header"><div>
              <h3 className="ui-card-title"><Users className="w-4 h-4 text-stone-500" /> {k.judul} <span className="font-normal text-stone-500 tabular-nums">({k.orang.length})</span></h3>
              {k.kunci === 'BELUM' && <p className="mt-1 text-xs text-red-800">Pilih Tetap atau Kontrak. Selama belum dipilih, gajinya dihitung sebagai karyawan tetap.</p>}
            </div></div>
            <div className="ui-table-wrap ui-scroll-thin">
              <table className="ui-table">
                <thead className="ui-thead"><tr><th className="ui-th sticky left-0 z-[1] bg-stone-50">Nama</th><th className="ui-th">Jabatan</th><th className="ui-th">Mulai Kerja</th><th className="ui-th">Akun Login</th><th className="ui-th text-right">Aksi</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {k.orang.map((row) => (
                    <tr key={row.id} className="ui-tr">
                      <td className="ui-td sticky left-0 z-[1] bg-white font-semibold text-stone-900">{row.nama}{row.tanggal_keluar && <span className="block text-xs font-normal text-stone-500">Terakhir bekerja {tanggalLengkap(row.tanggal_keluar)}</span>}</td>
                      <td className="ui-td">{row.jabatan}</td>
                      <td className="ui-td whitespace-nowrap">{row.tanggal_masuk ? tanggalLengkap(row.tanggal_masuk) : <span className="text-stone-500">Belum diisi</span>}</td>
                      <td className="ui-td">{row.user_id ? (akunMilik(row.user_id)?.email || 'Terhubung') : <span className="text-stone-500">Belum punya akun</span>}</td>
                      <td className="ui-td whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {k.kunci === 'BELUM' && STATUS_KERJA.map((s) => <button key={s.value} type="button" disabled={isSubmitting} aria-label={`${row.nama}: karyawan ${s.label.toLowerCase()}`} onClick={() => cepat(row, { status_kerja: s.value }, `${row.nama} disimpan sebagai karyawan ${s.label.toLowerCase()}.`)} className="ui-btn-sm">{s.label}</button>)}
                          <button type="button" onClick={() => ubah(row)} className="ui-action"><Edit className="w-3.5 h-3.5" /> Edit</button>
                          <button type="button" aria-label={`${row.nama} keluar`} onClick={() => { setPesan(null); setKeluar({ row, tanggal: row.tanggal_keluar || hariIni() }); }} className="ui-action"><UserMinus className="w-3.5 h-3.5" /> Keluar</button>
                          <button type="button" onClick={() => setModal({ isOpen: true, type: 'confirm_delete', title: 'Yakin Ingin Menghapus?', message: `${row.nama} (${row.jabatan}) akan dihapus dari daftar karyawan. Bila sudah berhenti, pakai tombol Keluar. Riwayat cuti dan akun loginnya tidak ikut terhapus.`, actionData: row })} className="ui-action-danger"><Trash2 className="w-3.5 h-3.5" /> Del</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        {!gagal && tidakAktif.length > 0 && (
          <div className="ui-card overflow-hidden">
            <div className="ui-card-header"><div>
              <h3 className="ui-card-title"><UserX className="w-4 h-4 text-stone-500" /> Karyawan Tidak Aktif <span className="font-normal text-stone-500 tabular-nums">({tidakAktif.length})</span></h3>
              <p className="mt-1 text-xs text-stone-500">Sudah keluar. Tidak ikut absen dan gaji setelah tanggal terakhir bekerja.</p>
            </div></div>
            <div className="ui-table-wrap ui-scroll-thin">
              <table className="ui-table">
                <thead className="ui-thead"><tr><th className="ui-th sticky left-0 z-[1] bg-stone-50">Nama</th><th className="ui-th">Jabatan</th><th className="ui-th">Status</th><th className="ui-th">Mulai Kerja</th><th className="ui-th">Terakhir Bekerja</th><th className="ui-th text-right">Aksi</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {tidakAktif.map((row) => (
                    <tr key={row.id} className="ui-tr">
                      <td className="ui-td sticky left-0 z-[1] bg-white font-semibold text-stone-700">{row.nama}</td>
                      <td className="ui-td">{row.jabatan}</td>
                      <td className="ui-td">{labelStatus(row.status_kerja)}</td>
                      <td className="ui-td whitespace-nowrap">{row.tanggal_masuk ? tanggalLengkap(row.tanggal_masuk) : <span className="text-stone-500">Belum diisi</span>}</td>
                      <td className="ui-td whitespace-nowrap">{tanggalLengkap(row.tanggal_keluar)}</td>
                      <td className="ui-td whitespace-nowrap"><div className="flex items-center justify-end gap-1">
                        <button type="button" aria-label={`Ubah tanggal keluar ${row.nama}`} onClick={() => { setPesan(null); setKeluar({ row, tanggal: row.tanggal_keluar }); }} className="ui-action"><Edit className="w-3.5 h-3.5" /> Ubah Tanggal</button>
                        <button type="button" disabled={isSubmitting} aria-label={`Aktifkan lagi ${row.nama}`} onClick={() => cepat(row, { tanggal_keluar: null }, `${row.nama} aktif lagi.`)} className="ui-action"><UserPlus className="w-3.5 h-3.5" /> Aktifkan Lagi</button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
