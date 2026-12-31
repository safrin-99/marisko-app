import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Wallet, RefreshCw, Edit, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { ambilSemua, labelTanggal, muatKaryawan, opsiKaryawan, pesanGagal } from '../lib/payroll';
import { bacaExcel } from '../lib/bacaExcel';
import { bacaSlipGaji } from '../lib/slipGaji';
import Modal from '../components/Modal';
import PilihBerkasExcel from '../components/PilihBerkasExcel';
import PilihanDropdown from '../components/PilihanDropdown';
import { KeadaanMuat } from '../components/KepalaPayroll';
import SaringKaryawan from '../components/SaringKaryawan';
import { SARING_KOSONG, STATUS_KERJA, bagiKaryawan, cocokSaring, hariIni, labelStatus, sedangMenyaring } from '../lib/karyawan';

// SAKTI: Master Gaji (khusus ADMIN, database juga menolak peran lain; lihat SQL 18).
const BARU = 'BARU';
const kata = (nama) => nama.toUpperCase().split(/[^A-Z]+/).filter((k) => k.length >= 4);

export default function MasterGajiPage() {
  const [karyawan, setKaryawan] = useState([]);
  const [master, setMaster] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [saring, setSaring] = useState(SARING_KOSONG);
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
        ambilSemua(() => supabase.from('payroll_master').select('karyawan_id, gaji_pokok, pot_bpjs').order('karyawan_id')),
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
    if (!edit.status_kerja) { setEdit({ ...edit, pesan: 'Pilih status kerjanya dulu.' }); return; }
    setIsSubmitting(true);
    const isi = { karyawan_id: edit.id, gaji_pokok: edit.gaji_pokok, pot_bpjs: edit.pot_bpjs, diubah_pada: new Date().toISOString() };
    // Status kerja disimpan di Data Karyawan, supaya hanya ada satu sumber (SQL 27)
    let { data, error } = await supabase.from('karyawan').update({ status_kerja: edit.status_kerja }).eq('id', edit.id).select('id');
    if (!error && data?.length) ({ data, error } = await supabase.from('payroll_master').upsert([isi]).select('karyawan_id'));
    setIsSubmitting(false);
    if (error || !data?.length) {
      setEdit({ ...edit, pesan: pesanGagal(error, 'Gaji belum tersimpan. Coba lagi.') });
      return;
    }
    setKaryawan((p) => p.map((k) => (k.id === edit.id ? { ...k, status_kerja: edit.status_kerja } : k)));
    setMaster((p) => ({ ...p, [edit.id]: isi }));
    setPesan({ jenis: 'sukses', teks: `Gaji ${edit.nama} tersimpan.` });
    setEdit(null);
  };

  const bagi = bagiKaryawan(karyawan, hariIni());
  const kelompok = [...bagi.kelompok, { kunci: 'KELUAR', judul: 'Karyawan Tidak Aktif', orang: bagi.keluar }].map((k) => ({ ...k, orang: k.orang.filter((o) => cocokSaring(saring, o)) })).filter((k) => k.orang.length);
  const jumlah = (orang, kolom) => orang.reduce((t, k) => t + (master[k.id]?.[kolom] || 0), 0);
  const belumDiisi = bagi.aktif.filter((k) => !master[k.id]).length;
  const menyaring = sedangMenyaring(saring);

  return (
    <>
      {edit && (
        <Modal judul={edit.nama} keterangan={edit.jabatan} onTutup={() => setEdit(null)} onSimpan={simpanEdit} isSubmitting={isSubmitting} pesan={edit.pesan}>
          <div><label className="ui-label">Status Kerja</label><PilihanDropdown value={edit.status_kerja} onChange={(v) => setEdit({ ...edit, status_kerja: v })} options={STATUS_KERJA} placeholder="Pilih tetap atau kontrak" /></div>
          <div><label htmlFor="gaji-pokok" className="ui-label">Gaji Pokok (Rp)</label><input id="gaji-pokok" inputMode="numeric" autoFocus value={formatRupiah(edit.gaji_pokok)} onChange={(e) => setEdit({ ...edit, gaji_pokok: parseNumber(e.target.value) })} className="ui-input-number" /></div>
          <div><label htmlFor="pot-bpjs" className="ui-label">Potongan BPJS per Bulan (Rp)</label><input id="pot-bpjs" inputMode="numeric" value={formatRupiah(edit.pot_bpjs)} onChange={(e) => setEdit({ ...edit, pot_bpjs: parseNumber(e.target.value) })} className="ui-input-number" /></div>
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
                          <PilihanDropdown ukuran="filter" label={`Simpan ${b.nama} ke`} value={b.pilih} disabled={!b.ikut} onChange={(v) => ubahBaris(i, { pilih: v })} options={[{ value: BARU, label: 'Tambah sebagai karyawan baru' }, ...opsiKaryawan(karyawan)]} placeholder="Pilih dulu" salah={b.ikut && !b.pilih} />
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

        <div className="ui-card px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
          <p className="text-sm text-stone-600 tabular-nums sm:mr-auto"><span className="font-semibold text-stone-900">Total gaji pokok {formatRupiah(jumlah(bagi.aktif, 'gaji_pokok'))}</span><span className="block text-xs">{bagi.aktif.length} karyawan aktif{belumDiisi > 0 && `, ${belumDiisi} belum diisi gajinya`}</span></p>
          <SaringKaryawan saring={saring} onChange={setSaring} orang={karyawan} />
          <button type="button" onClick={muatData} disabled={isLoading} className="ui-btn-sm w-full sm:w-auto"><RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Segarkan Data</button>
        </div>

        {(isLoading && !karyawan.length) || gagal ? <KeadaanMuat gagal={gagal} />
          : !kelompok.length && <div className="ui-card ui-empty">{menyaring ? 'Tidak ada karyawan yang cocok.' : <>Belum ada karyawan. Impor dari slip gaji, atau isi di <Link to="/karyawan" className="font-semibold text-stone-900 underline underline-offset-2">Data Karyawan</Link>.</>}</div>}

        {!gagal && kelompok.map((k) => (
          <div key={k.kunci} className="ui-card overflow-hidden">
            <div className="ui-card-header"><div>
              <h3 className="ui-card-title"><Wallet className="w-4 h-4 text-stone-500" /> {k.judul} <span className="font-normal text-stone-500 tabular-nums">({k.orang.length})</span></h3>
              {k.kunci === 'BELUM' && <p className="mt-1 text-xs text-red-800">Status tetap atau kontraknya belum dipilih. Selama itu gajinya dihitung sebagai karyawan tetap.</p>}
            </div></div>
            <div className="ui-table-wrap ui-scroll-thin">
              <table className="ui-table">
                <thead className="ui-thead"><tr><th className="ui-th">Nama</th><th className="ui-th">Jabatan</th><th className="ui-th text-right">Gaji Pokok</th><th className="ui-th text-right">BPJS</th><th className="ui-th text-right">Aksi</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {k.orang.map((o) => {
                    const m = master[o.id];
                    return (
                      <tr key={o.id} className="ui-tr">
                        <td className="ui-td font-semibold text-stone-900">{o.nama}{o.tanggal_keluar && <span className="block text-xs font-normal text-stone-500">Terakhir bekerja {labelTanggal(o.tanggal_keluar)} {o.tanggal_keluar.slice(0, 4)}</span>}</td>
                        <td className="ui-td">{o.jabatan}{k.kunci === 'KELUAR' && <span className="block text-xs text-stone-500">{labelStatus(o.status_kerja)}</span>}</td>
                        <td className="ui-td text-right font-mono tabular-nums">{m ? formatRupiah(m.gaji_pokok) : <span className="font-sans text-stone-500">Belum diisi</span>}</td>
                        <td className="ui-td text-right font-mono tabular-nums">{m ? formatRupiah(m.pot_bpjs) : '-'}</td>
                        <td className="ui-td text-right"><button type="button" aria-label={`${m ? 'Edit' : 'Isi'} gaji ${o.nama}`} onClick={() => setEdit({ id: o.id, nama: o.nama, jabatan: o.jabatan, status_kerja: o.status_kerja || '', gaji_pokok: m?.gaji_pokok || 0, pot_bpjs: m?.pot_bpjs || 0 })} className="ui-action"><Edit className="w-3.5 h-3.5" /> {m ? 'Edit' : 'Isi Gaji'}</button></td>
                      </tr>
                    );
                  })}
                </tbody>
                {!menyaring && k.kunci !== 'KELUAR' && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold"><td className="ui-td" colSpan={2}>Jumlah {k.judul}</td><td className="ui-td text-right font-mono tabular-nums">{formatRupiah(jumlah(k.orang, 'gaji_pokok'))}</td><td className="ui-td text-right font-mono tabular-nums">{formatRupiah(jumlah(k.orang, 'pot_bpjs'))}</td><td></td></tr></tfoot>}
              </table>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
