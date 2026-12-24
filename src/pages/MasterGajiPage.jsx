import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, RefreshCw, Search, Edit, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { ambilSemua, muatKaryawan, pesanGagal } from '../lib/payroll';
import { bacaExcel } from '../lib/bacaExcel';
import { bacaSlipGaji } from '../lib/slipGaji';
import Modal from '../components/Modal';
import PilihBerkasExcel from '../components/PilihBerkasExcel';
import PilihanDropdown from '../components/PilihanDropdown';

// SAKTI: Master Gaji (khusus ADMIN, database juga menolak peran lain; lihat SQL 18).
const BARU = 'BARU';
const STATUS = [{ value: 'TETAP', label: 'Tetap' }, { value: 'KONTRAK', label: 'Kontrak' }];
const kata = (nama) => nama.toUpperCase().split(/[^A-Z]+/).filter((k) => k.length >= 4);

export default function MasterGajiPage() {
  const [karyawan, setKaryawan] = useState([]);
  const [master, setMaster] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [cari, setCari] = useState('');
  const [pesan, setPesan] = useState(null); // { jenis: 'sukses' | 'gagal', teks }
  const [impor, setImpor] = useState(null); // { berkas, periode, baris: [{ ...slip, ikut, pilih, mirip }] }
  const [membaca, setMembaca] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [edit, setEdit] = useState(null);

  const muatData = async () => {
    setIsLoading(true);
    try {
      const [k, m] = await Promise.all([
        muatKaryawan(),
        ambilSemua(() => supabase.from('payroll_master').select('karyawan_id, status_kerja, gaji_pokok, pot_bpjs, aktif').order('karyawan_id')),
      ]);
      setKaryawan(k);
      setMaster(Object.fromEntries(m.map((r) => [r.karyawan_id, r])));
      setGagal(false);
    } catch { setGagal(true); }
    setIsLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat daftar sekali saat halaman dibuka
    muatData();
  }, []);

  const bacaBerkas = async (file) => {
    setMembaca(true);
    setPesan(null);
    setImpor(null);
    try {
      const slip = bacaSlipGaji(await bacaExcel(file));
      if (!slip) {
        setPesan({ jenis: 'gagal', teks: 'Daftar gaji tidak ditemukan di file ini. Pilih file yang punya kolom "Nama Karyawan" dan "Gaji Pokok".' });
      } else {
        const samaPersis = new Set(slip.baris.map((b) => b.nama));
        const baris = slip.baris.map((b) => {
          const ada = karyawan.find((k) => k.nama.toUpperCase() === b.nama);
          // Nama yang mirip tidak diputuskan otomatis: salah pilih berarti gaji masuk ke orang lain
          const mirip = ada ? null : karyawan.find((k) => !samaPersis.has(k.nama.toUpperCase()) && kata(k.nama).some((w) => kata(b.nama).includes(w)));
          return { ...b, ikut: true, pilih: ada ? ada.id : mirip ? '' : BARU, mirip: mirip?.nama };
        });
        setImpor({ berkas: file.name, periode: slip.periode, baris });
      }
    } catch {
      setPesan({ jenis: 'gagal', teks: 'File tidak bisa dibaca. Pastikan file Excel tidak rusak dan tidak berkata sandi.' });
    }
    setMembaca(false);
  };

  const ubahBaris = (i, isi) => setImpor((p) => ({ ...p, baris: p.baris.map((b, n) => (n === i ? { ...b, ...isi } : b)) }));
  const ikut = impor ? impor.baris.filter((b) => b.ikut) : [];
  const belumPilih = ikut.filter((b) => !b.pilih).length;
  const dipakai = ikut.map((b) => (b.pilih === BARU ? `${BARU}-${b.nama}` : b.pilih)).filter(Boolean);
  const kembar = dipakai.length !== new Set(dipakai).size;

  const simpanImpor = async () => {
    setIsSubmitting(true);
    setPesan(null);
    const { data, error } = await supabase.rpc('impor_master_gaji', {
      p_data: ikut.map((b) => ({ karyawan_id: b.pilih === BARU ? null : b.pilih, nama: b.nama, jabatan: b.jabatan, status_kerja: b.status_kerja, gaji_pokok: b.gaji_pokok, pot_bpjs: b.pot_bpjs })),
    });
    setIsSubmitting(false);
    if (error) {
      setPesan({ jenis: 'gagal', teks: pesanGagal(error, 'Master gaji belum tersimpan, tidak ada yang berubah. Coba lagi.') });
      return;
    }
    setImpor(null);
    setPesan({ jenis: 'sukses', teks: `Gaji ${data} karyawan tersimpan. Periksa kembali angkanya di daftar bawah.` });
    muatData();
  };

  const simpanEdit = async () => {
    setIsSubmitting(true);
    const isi = { karyawan_id: edit.id, status_kerja: edit.status_kerja, gaji_pokok: edit.gaji_pokok, pot_bpjs: edit.pot_bpjs, aktif: edit.aktif, diubah_pada: new Date().toISOString() };
    const { data, error } = await supabase.from('payroll_master').upsert([isi]).select('karyawan_id');
    setIsSubmitting(false);
    if (error || !data?.length) {
      setEdit({ ...edit, pesan: pesanGagal(error, 'Gaji belum tersimpan. Coba lagi.') });
      return;
    }
    setMaster((p) => ({ ...p, [edit.id]: isi }));
    setPesan({ jenis: 'sukses', teks: `Gaji ${edit.nama} tersimpan.` });
    setEdit(null);
  };

  const kunci = cari.trim().toUpperCase();
  const tampil = karyawan.filter((k) => `${k.nama} ${k.jabatan}`.toUpperCase().includes(kunci));
  const aktif = karyawan.filter((k) => master[k.id]?.aktif);
  const total = aktif.reduce((t, k) => t + master[k.id].gaji_pokok, 0);

  return (
    <>
      {edit && (
        <Modal judul={edit.nama} keterangan={edit.jabatan} onTutup={() => setEdit(null)} onSimpan={simpanEdit} isSubmitting={isSubmitting} pesan={edit.pesan}>
          <div><label className="ui-label">Status Kerja</label><PilihanDropdown value={edit.status_kerja} onChange={(v) => setEdit({ ...edit, status_kerja: v })} options={STATUS} /></div>
          <div><label htmlFor="gaji-pokok" className="ui-label">Gaji Pokok (Rp)</label><input id="gaji-pokok" inputMode="numeric" autoFocus value={formatRupiah(edit.gaji_pokok)} onChange={(e) => setEdit({ ...edit, gaji_pokok: parseNumber(e.target.value) })} className="ui-input-number" /></div>
          <div><label htmlFor="pot-bpjs" className="ui-label">Potongan BPJS per Bulan (Rp)</label><input id="pot-bpjs" inputMode="numeric" value={formatRupiah(edit.pot_bpjs)} onChange={(e) => setEdit({ ...edit, pot_bpjs: parseNumber(e.target.value) })} className="ui-input-number" /></div>
          <label className="flex items-start gap-2.5 text-sm text-stone-700"><input type="checkbox" checked={edit.aktif} onChange={(e) => setEdit({ ...edit, aktif: e.target.checked })} className="mt-0.5 w-4 h-4 accent-stone-900" /><span>Masih bekerja<span className="block text-xs text-stone-500">Hilangkan centang bila sudah berhenti. Data lamanya tetap tersimpan.</span></span></label>
        </Modal>
      )}

      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <div className="ui-card p-5 md:p-7">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h2 className="ui-page-title">Master Gaji</h2>
              <p className="ui-page-subtitle">Gaji pokok dan potongan BPJS tetap setiap karyawan</p>
            </div>
            <PilihBerkasExcel label="Impor dari Slip Gaji" sibuk={membaca || isLoading} onPilih={bacaBerkas} />
          </div>
          {pesan && (
            <div role="status" className={`mt-5 ${pesan.jenis === 'sukses' ? 'ui-alert-neutral' : 'ui-alert-danger'}`}>
              {pesan.jenis === 'sukses' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />} {pesan.teks}
            </div>
          )}
        </div>

        {impor && (
          <div className="ui-card overflow-hidden">
            <div className="ui-card-header">
              <div>
                <h3 className="ui-card-title">Periksa Sebelum Disimpan <span className="font-normal text-stone-500 tabular-nums">({ikut.length} dari {impor.baris.length})</span></h3>
                <p className="mt-1 text-xs text-stone-500">{impor.berkas}. Belum ada yang tersimpan.</p>
              </div>
            </div>
            {impor.periode && <div className="ui-alert-danger mx-5 mt-4"><AlertCircle className="w-4 h-4 flex-shrink-0" /> Kop slip di file ini tertulis {impor.periode}. Pastikan gaji pokoknya masih berlaku sekarang.</div>}
            <div className="ui-table-wrap ui-scroll-thin mt-2">
              <table className="ui-table">
                <thead className="ui-thead"><tr><th className="ui-th">Ikut</th><th className="ui-th">Nama di File</th><th className="ui-th">Simpan ke</th><th className="ui-th">Status</th><th className="ui-th text-right">Gaji Pokok</th><th className="ui-th text-right">BPJS</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {impor.baris.map((b, i) => {
                    const lama = master[b.pilih];
                    return (
                      <tr key={i} className={`ui-tr ${b.ikut ? '' : 'opacity-50'}`}>
                        <td className="ui-td"><input type="checkbox" aria-label={`Ikutkan ${b.nama}`} checked={b.ikut} onChange={(e) => ubahBaris(i, { ikut: e.target.checked })} className="w-4 h-4 accent-stone-900" /></td>
                        <td className="ui-td"><span className="font-semibold text-stone-900">{b.nama}</span><span className="block text-xs text-stone-500">{b.jabatan}</span></td>
                        <td className="ui-td min-w-64">
                          <select aria-label={`Simpan ${b.nama} ke`} value={b.pilih} disabled={!b.ikut} onChange={(e) => ubahBaris(i, { pilih: e.target.value })} className={`ui-filter-date ${b.ikut && !b.pilih ? 'border-red-700' : ''}`}>
                            <option value="" disabled>Pilih dulu</option>
                            <option value={BARU}>Tambah sebagai karyawan baru</option>
                            {karyawan.map((k) => <option key={k.id} value={k.id}>{k.nama} ({k.jabatan})</option>)}
                          </select>
                          {b.mirip && !b.pilih && <span className="block mt-1 text-xs text-red-800">Mirip dengan {b.mirip} di Data Karyawan</span>}
                        </td>
                        <td className="ui-td">{b.status_kerja === 'TETAP' ? 'Tetap' : 'Kontrak'}</td>
                        <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(b.gaji_pokok)}{lama && lama.gaji_pokok !== b.gaji_pokok && <span className="block text-xs text-stone-500">sekarang {formatRupiah(lama.gaji_pokok)}</span>}</td>
                        <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(b.pot_bpjs)}{lama && lama.pot_bpjs !== b.pot_bpjs && <span className="block text-xs text-stone-500">sekarang {formatRupiah(lama.pot_bpjs)}</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-4 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-end gap-3">
              {(belumPilih > 0 || kembar) && <p role="alert" className="text-sm text-red-800 sm:mr-auto">{belumPilih > 0 ? `${belumPilih} nama belum dipilih.` : 'Satu karyawan dipilih untuk dua baris.'}</p>}
              <button type="button" onClick={() => setImpor(null)} className="ui-btn-secondary">Batal</button>
              <button type="button" disabled={isSubmitting || !ikut.length || belumPilih > 0 || kembar} onClick={simpanImpor} className="ui-btn-primary">{isSubmitting ? 'Menyimpan...' : `Simpan ${ikut.length} Karyawan`}</button>
            </div>
          </div>
        )}

        <div className="ui-card overflow-hidden">
          <div className="ui-card-header">
            <h3 className="ui-card-title"><Wallet className="w-4 h-4 text-stone-500" /> Daftar Gaji <span className="font-normal text-stone-500 tabular-nums">({aktif.length} aktif)</span></h3>
            <div className="flex flex-col sm:flex-row items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-64"><Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" /><input type="text" aria-label="Cari karyawan" placeholder="Cari nama / jabatan..." value={cari} onChange={(e) => setCari(e.target.value)} className="ui-search" /></div>
              <button onClick={muatData} disabled={isLoading} className="ui-btn-sm w-full sm:w-auto"><RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Segarkan Data</button>
            </div>
          </div>
          <div className="overflow-auto max-h-[640px] ui-scroll-thin">
            <table className="ui-table">
              <thead className="ui-thead"><tr><th className="ui-th">Nama</th><th className="ui-th">Jabatan</th><th className="ui-th">Status</th><th className="ui-th text-right">Gaji Pokok</th><th className="ui-th text-right">BPJS</th><th className="ui-th text-right">Aksi</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {isLoading && karyawan.length === 0 ? (
                  <tr><td colSpan={6} className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</td></tr>
                ) : gagal ? (
                  <tr><td colSpan={6} className="ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.</td></tr>
                ) : tampil.length === 0 ? (
                  <tr><td colSpan={6} className="ui-empty">{kunci ? 'Tidak ada karyawan yang cocok.' : <>Belum ada karyawan. Impor dari slip gaji, atau isi di <Link to="/karyawan" className="font-semibold text-stone-900 underline underline-offset-2">Data Karyawan</Link>.</>}</td></tr>
                ) : tampil.map((k) => {
                  const m = master[k.id];
                  return (
                    <tr key={k.id} className="ui-tr">
                      <td className="ui-td font-semibold text-stone-900">{k.nama}{m && !m.aktif && <span className="ui-badge-neutral ml-2">Berhenti</span>}</td>
                      <td className="ui-td">{k.jabatan}</td>
                      <td className="ui-td">{m ? (m.status_kerja === 'TETAP' ? 'Tetap' : 'Kontrak') : <span className="text-stone-500">Belum diisi</span>}</td>
                      <td className="ui-td text-right font-mono tabular-nums">{m ? formatRupiah(m.gaji_pokok) : '-'}</td>
                      <td className="ui-td text-right font-mono tabular-nums">{m ? formatRupiah(m.pot_bpjs) : '-'}</td>
                      <td className="ui-td text-right"><button onClick={() => setEdit({ id: k.id, nama: k.nama, jabatan: k.jabatan, status_kerja: 'TETAP', gaji_pokok: 0, pot_bpjs: 0, aktif: true, ...m })} className="ui-action"><Edit className="w-3.5 h-3.5" /> {m ? 'Edit' : 'Isi Gaji'}</button></td>
                    </tr>
                  );
                })}
              </tbody>
              {aktif.length > 0 && !kunci && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold"><td className="ui-td" colSpan={3}>Total gaji pokok karyawan aktif</td><td className="ui-td text-right font-mono tabular-nums">{formatRupiah(total)}</td><td colSpan={2}></td></tr></tfoot>}
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
