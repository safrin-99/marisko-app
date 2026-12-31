import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Ban, CheckCircle2, Download, Edit, Lock, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../lib/angka';
import { ambilSemua, bulanTersimpan, labelBulan, muatGaji, muatKaryawan, opsiKaryawan, pesanGagal, useMuat } from '../lib/payroll';
import { PANJANG_REKENING, bacaQlola, bagiQlola, barisQlola, cocokkan, isiTemplat, rekeningSah } from '../lib/qlola';
import { SARING_KOSONG, cocokSaring, sedangMenyaring } from '../lib/karyawan';
import { bacaExcel } from '../lib/bacaExcel';
import { XLSX, unduhBerkas } from '../lib/unduh';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';
import PilihBerkasExcel from '../components/PilihBerkasExcel';
import PilihanDropdown from '../components/PilihanDropdown';
import SaringKaryawan from '../components/SaringKaryawan';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';

// SAKTI: File hanya dibuat dari gaji yang sudah dikunci, supaya yang ditransfer sama dengan slip.
async function muatHalaman(bulan) {
  const [gaji, karyawan, bank, tahan] = await Promise.all([
    muatGaji(bulan), muatKaryawan(),
    ambilSemua(() => supabase.from('payroll_bank').select('karyawan_id, id_qlola, nama, jabatan, email, rekening').order('karyawan_id')),
    ambilSemua(() => supabase.from('payroll_tahan').select('karyawan_id, alasan').eq('bulan', `${bulan}-01`).order('karyawan_id')),
  ]);
  return { ...gaji, karyawan, bank: Object.fromEntries(bank.map((b) => [b.karyawan_id, b])), tahan: Object.fromEntries(tahan.map((t) => [t.karyawan_id, t])) };
}
const LEWATI = 'LEWATI';
const KOLOM_BANK = [['nama', 'Nama Lengkap di Bank'], ['rekening', `Nomor Rekening (${PANJANG_REKENING} digit)`], ['id_qlola', 'ID Karyawan QLola (Opsional)'], ['jabatan', 'Jabatan (Opsional)'], ['email', 'Email']];
const gagalSimpan = (error, cadangan) => (error?.message?.includes('payroll_bank_rekening_unik') ? 'Nomor rekening itu sudah dipakai karyawan lain. Tidak ada yang tersimpan.' : pesanGagal(error, cadangan));

export default function QlolaPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const { data, isLoading, gagal, muatUlang } = useMuat(muatHalaman, bulan);
  const [saring, setSaring] = useState(SARING_KOSONG);
  const [pesan, setPesan] = useState(null);
  const [form, setForm] = useState(null); // { jenis: 'bank' | 'tahan', baris, isi | alasan, pesan }
  const [impor, setImpor] = useState(null); // { berkas, baris: [{ ...bank, pilih, mirip }] }
  const [sibuk, setSibuk] = useState(''); // 'baca' | 'simpan' | 'ekspor'
  const tutup = useCallback(() => setForm(null), []);

  const { masuk, tidak } = bagiQlola(data?.baris || [], data?.bank || {}, data?.tahan || {});
  const total = masuk.reduce((t, b) => t + b.bersih, 0);
  const tampil = (daftar) => daftar.filter((b) => cocokSaring(saring, b));

  const ekspor = async () => {
    setSibuk('ekspor'); setPesan(null);
    try {
      const [{ default: JSZip }, templat] = await Promise.all([import('jszip'), fetch('/templat-qlola.xlsx').then((r) => { if (!r.ok) throw new Error('templat'); return r.arrayBuffer(); })]);
      const isi = await isiTemplat(JSZip, templat, masuk.map((b) => barisQlola(b, data.bank[b.karyawan_id])));
      unduhBerkas(new Blob([isi], { type: XLSX }), `Payroll QLola ${labelBulan(bulan)}.xlsx`);
      setPesan({ jenis: 'sukses', teks: `File QLola dibuat: ${masuk.length} orang, Rp ${formatRupiah(total)}.${tidak.length ? ` ${tidak.length} orang tidak masuk, lihat daftarnya di bawah.` : ''}` });
    } catch (e) {
      setPesan({ jenis: 'gagal', teks: e.message?.includes('tidak sama dengan slip') ? `${e.message}. File tidak dibuat.` : 'File QLola belum bisa dibuat. Periksa koneksi internet lalu coba lagi.' });
    }
    setSibuk('');
  };

  // ---------- Impor data rekening dari file QLola lama ----------
  const bacaBerkas = async (file) => {
    setSibuk('baca'); setPesan(null); setImpor(null);
    try {
      const baris = bacaQlola(await bacaExcel(file));
      if (!baris?.length) setPesan({ jenis: 'gagal', teks: 'Ini bukan file QLola. Kolom pertamanya harus "ID Karyawan", "Nama Lengkap", sampai "No rekening".' });
      else setImpor({ berkas: file.name, baris: baris.map((b) => { const c = cocokkan(b.nama, data.karyawan); return { ...b, mirip: c.mirip, pilih: !rekeningSah(b.rekening) ? LEWATI : c.id || (c.mirip ? '' : LEWATI) }; }) });
    } catch { setPesan({ jenis: 'gagal', teks: 'File tidak bisa dibaca. Pastikan file Excel tidak rusak dan tidak berkata sandi.' }); }
    setSibuk('');
  };
  const ikut = (impor?.baris || []).filter((b) => b.pilih !== LEWATI), belumPilih = ikut.filter((b) => !b.pilih).length;
  const kembar = new Set(ikut.map((b) => b.pilih)).size !== ikut.length || new Set(ikut.map((b) => b.rekening)).size !== ikut.length;
  const simpanImpor = async () => {
    setSibuk('simpan'); setPesan(null);
    const { data: hasil, error } = await supabase.from('payroll_bank').upsert(ikut.map((b) => ({ karyawan_id: b.pilih, id_qlola: b.id_qlola, nama: b.nama, jabatan: b.jabatan, email: b.email, rekening: b.rekening }))).select('karyawan_id');
    setSibuk('');
    if (error || !hasil?.length) { setPesan({ jenis: 'gagal', teks: gagalSimpan(error, 'Data rekening belum tersimpan, tidak ada yang berubah. Coba lagi.') }); return; }
    setImpor(null);
    setPesan({ jenis: 'sukses', teks: `Data rekening ${hasil.length} karyawan tersimpan.` });
    muatUlang();
  };

  // ---------- Popup ----------
  const bukaBank = (b) => { setPesan(null); setForm({ jenis: 'bank', baris: b, isi: { id_qlola: '', nama: b.nama.split(',')[0].replace(/[^A-Za-z ]/g, ''), jabatan: b.jabatan, email: '', rekening: '', ...data.bank[b.karyawan_id] } }); };
  const simpanForm = async () => {
    const id = form.baris.karyawan_id;
    let query;
    if (form.jenis === 'bank') {
      const isi = Object.fromEntries(KOLOM_BANK.map(([k]) => [k, form.isi[k].trim()]));
      isi.rekening = isi.rekening.replace(/[\s.-]/g, ''); isi.id_qlola ||= '0';
      const salah = !isi.nama ? 'Isi nama lengkap di bank.' : !rekeningSah(isi.rekening) ? `Nomor rekening harus ${PANJANG_REKENING} angka.` : !/^\d{1,12}$/.test(isi.id_qlola) ? 'ID karyawan hanya boleh angka.' : !/^\S+@\S+\.\S+$/.test(isi.email) ? 'Isi email yang benar. Kolom ini wajib di QLola.' : '';
      if (salah) { setForm({ ...form, pesan: salah }); return; }
      query = supabase.from('payroll_bank').upsert([{ karyawan_id: id, ...isi }]);
    } else {
      if (!form.alasan.trim()) { setForm({ ...form, pesan: 'Isi alasan ditahan.' }); return; }
      query = supabase.from('payroll_tahan').upsert([{ bulan: `${bulan}-01`, karyawan_id: id, alasan: form.alasan.trim() }]);
    }
    setSibuk('simpan');
    const { data: hasil, error } = await query.select('karyawan_id');
    setSibuk('');
    if (error || !hasil?.length) { setForm({ ...form, pesan: gagalSimpan(error, 'Belum tersimpan. Coba lagi.') }); return; }
    setPesan({ jenis: 'sukses', teks: form.jenis === 'bank' ? `Data rekening ${form.baris.nama} tersimpan.` : `Gaji ${form.baris.nama} ditahan dan tidak masuk file QLola.` });
    setForm(null); muatUlang();
  };
  const lepas = async (b) => {
    setSibuk('simpan'); setPesan(null);
    const { data: hasil, error } = await supabase.from('payroll_tahan').delete().eq('bulan', `${bulan}-01`).eq('karyawan_id', b.karyawan_id).select('karyawan_id');
    setSibuk('');
    if (error || !hasil?.length) { setPesan({ jenis: 'gagal', teks: pesanGagal(error, 'Belum bisa dilepas. Coba lagi.') }); return; }
    setPesan({ jenis: 'sukses', teks: `Gaji ${b.nama} tidak ditahan lagi.` });
    muatUlang();
  };

  const renderTabel = (judul, Ikon, keterangan, daftar) => daftar.length > 0 && (
    <div className="ui-card overflow-hidden">
      <div className="ui-card-header"><div>
        <h3 className="ui-card-title"><Ikon className="w-4 h-4 text-stone-500" /> {judul} <span className="font-normal text-stone-500 tabular-nums">({daftar.length})</span></h3>
        <p className="mt-1 text-xs text-stone-500">{keterangan}</p>
      </div></div>
      <div className="overflow-auto max-h-[640px] ui-scroll-thin">
        <table className="ui-table">
          <thead className="ui-thead"><tr><th className="ui-th sticky left-0 z-[1] bg-stone-50">Nama</th><th className="ui-th">Rekening</th><th className="ui-th text-right">Total Diterima</th><th className="ui-th text-right">Aksi</th></tr></thead>
          <tbody className="divide-y divide-stone-100">
            {daftar.map((b) => {
              const bank = data.bank[b.karyawan_id];
              return (
                <tr key={b.karyawan_id} className="ui-tr">
                  <td className="ui-td sticky left-0 z-[1] bg-white min-w-44"><span className="font-semibold text-stone-900">{b.nama}</span><span className="block text-xs text-stone-500">{b.jabatan}</span>{b.alasan && <span className="block text-xs text-red-800">{b.alasan.teks}</span>}</td>
                  <td className="ui-td whitespace-nowrap">{bank ? <><span className="font-mono tabular-nums text-stone-900">{bank.rekening}</span><span className="block text-xs text-stone-500">{bank.nama}</span></> : <span className="text-stone-500">Belum diisi</span>}</td>
                  <td className={`ui-td text-right font-mono tabular-nums font-semibold ${b.bersih < 0 ? 'text-red-700' : 'text-stone-900'}`}>{formatRupiah(b.bersih)}</td>
                  <td className="ui-td text-right whitespace-nowrap">
                    <button type="button" aria-label={`Data rekening ${b.nama}`} onClick={() => bukaBank(b)} className="ui-action"><Edit className="w-3.5 h-3.5" /> {bank ? 'Edit' : 'Isi Rekening'}</button>
                    {b.alasan?.jenis === 'tahan'
                      ? <button type="button" disabled={Boolean(sibuk)} aria-label={`Lepas gaji ${b.nama}`} onClick={() => lepas(b)} className="ui-action"><CheckCircle2 className="w-3.5 h-3.5" /> Lepas</button>
                      : b.bersih > 0 && <button type="button" aria-label={`Tahan gaji ${b.nama}`} onClick={() => { setPesan(null); setForm({ jenis: 'tahan', baris: b, alasan: '' }); }} className="ui-action"><Ban className="w-3.5 h-3.5" /> Tahan</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <>
      {form?.jenis === 'bank' && (
        <Modal judul={form.baris.nama} keterangan="Data rekening untuk file QLola" onTutup={tutup} onSimpan={simpanForm} isSubmitting={sibuk === 'simpan'} pesan={form.pesan}>
          {KOLOM_BANK.map(([k, label], i) => <div key={k}><label htmlFor={`bank-${k}`} className="ui-label">{label}</label><input id={`bank-${k}`} autoFocus={!i} inputMode={k === 'rekening' || k === 'id_qlola' ? 'numeric' : undefined} autoComplete="off" value={form.isi[k]} onChange={(e) => setForm({ ...form, isi: { ...form.isi, [k]: e.target.value } })} className={`ui-input ${k === 'rekening' ? 'font-mono' : ''}`} /></div>)}
        </Modal>
      )}
      {form?.jenis === 'tahan' && (
        <Modal judul="Tahan Pembayaran" keterangan={`${form.baris.nama}, Rp ${formatRupiah(form.baris.bersih)}, gaji ${labelBulan(bulan)}`} onTutup={tutup} onSimpan={simpanForm} isSubmitting={sibuk === 'simpan'} pesan={form.pesan} labelSimpan="Tahan">
          <div><label htmlFor="alasan-tahan" className="ui-label">Alasan</label><input id="alasan-tahan" autoFocus autoComplete="off" value={form.alasan} onChange={(e) => setForm({ ...form, alasan: e.target.value })} placeholder="Contoh: poin belum cukup" className="ui-input" /></div>
          <p className="text-sm leading-relaxed text-stone-600">Orang ini tidak masuk file QLola bulan ini. Gaji dan slipnya tidak berubah.</p>
        </Modal>
      )}

      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Transfer QLola" keterangan="File gaji untuk diunggah ke aplikasi QLola" pilihan={<PilihBulan bulan={bulan} onChange={(b) => { setPesan(null); setBulan(b); }} />} isLoading={isLoading} onSegarkan={muatUlang} pesan={pesan}
          tombol={data && !gagal && <button type="button" disabled={!data.kunci || !masuk.length || isLoading || Boolean(sibuk)} onClick={ekspor} className="ui-btn-primary">{sibuk === 'ekspor' ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} {sibuk === 'ekspor' ? 'Menyiapkan...' : 'Ekspor QLola'}</button>}>
          {data && !gagal && <>
            <dl className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5">
              {[['Total ditransfer', `Rp ${formatRupiah(total)}`], ['Masuk file', `${masuk.length} orang`], ['Tidak masuk', `${tidak.length} orang`]].map(([label, n]) => <div key={label}><dt className="text-[13px] text-stone-600">{label}</dt><dd className="mt-1 text-xl font-semibold text-stone-900 tabular-nums">{n}</dd></div>)}
            </dl>
            {!data.kunci && data.baris.length > 0 && <div className="ui-alert-neutral mt-5"><Lock className="w-4 h-4 flex-shrink-0" /><span>Gaji {labelBulan(bulan)} belum dikunci, jadi daftar ini masih bisa berubah. Kunci dulu di <Link to="/payroll/gaji" className="font-semibold underline underline-offset-2">Gaji Bulanan</Link> untuk mengekspor.</span></div>}
          </>}
        </KepalaPayroll>

        {impor && (
          <div className="ui-card overflow-hidden">
            <div className="ui-card-header"><div>
              <h3 className="ui-card-title">Periksa Sebelum Disimpan <span className="font-normal text-stone-500 tabular-nums">({ikut.length} dari {impor.baris.length})</span></h3>
              <p className="mt-1 text-xs text-stone-500">{impor.berkas}. Belum ada yang tersimpan. Salah pilih berarti gaji masuk ke rekening orang lain.</p>
            </div></div>
            <div className="ui-table-wrap ui-scroll-thin">
              <table className="ui-table">
                <thead className="ui-thead"><tr><th className="ui-th">Nama di File</th><th className="ui-th">Rekening</th><th className="ui-th">Simpan ke</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {impor.baris.map((b, i) => {
                    const lama = data?.bank[b.pilih], sah = rekeningSah(b.rekening);
                    return (
                      <tr key={i} className={`ui-tr ${b.pilih === LEWATI ? 'opacity-60' : ''}`}>
                        <td className="ui-td"><span className="font-semibold text-stone-900">{b.nama}</span><span className="block text-xs text-stone-500">{b.jabatan}, {b.email}</span></td>
                        <td className="ui-td whitespace-nowrap font-mono tabular-nums">{b.rekening}{!sah && <span className="block font-sans text-xs text-red-800">Harus {PANJANG_REKENING} angka</span>}{lama && lama.rekening !== b.rekening && <span className="block text-xs text-red-800">sekarang {lama.rekening}</span>}</td>
                        <td className="ui-td min-w-64">
                          <PilihanDropdown ukuran="filter" label={`Simpan ${b.nama} ke`} value={b.pilih} disabled={!sah} onChange={(v) => setImpor((p) => ({ ...p, baris: p.baris.map((x, n) => (n === i ? { ...x, pilih: v } : x)) }))} options={[{ value: LEWATI, label: 'Lewati' }, ...opsiKaryawan(data?.karyawan || [])]} placeholder="Pilih dulu" salah={!b.pilih} />
                          {b.mirip && !b.pilih && <span className="block mt-1 text-xs text-red-800">Mirip dengan {b.mirip}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-4 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-end gap-3">
              {(belumPilih > 0 || kembar) && <p role="alert" className="text-sm text-red-800 sm:mr-auto">{belumPilih > 0 ? `${belumPilih} nama belum dipilih.` : 'Satu karyawan atau rekening dipakai dua kali.'}</p>}
              <button type="button" onClick={() => setImpor(null)} className="ui-btn-secondary">Batal</button>
              <button type="button" disabled={Boolean(sibuk) || !ikut.length || belumPilih > 0 || kembar} onClick={simpanImpor} className="ui-btn-primary">{sibuk === 'simpan' ? 'Menyimpan...' : `Simpan ${ikut.length} Rekening`}</button>
            </div>
          </div>
        )}

        {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : (
          <>
            <div className="ui-card px-5 py-3.5 flex flex-col md:flex-row md:items-center gap-3">
              <SaringKaryawan saring={saring} onChange={setSaring} orang={data.baris} />
              {!impor && <div className="md:ml-auto"><PilihBerkasExcel label="Impor Data Rekening" sibuk={sibuk === 'baca'} onPilih={bacaBerkas} /></div>}
            </div>
            {data.baris.length === 0 && <div className="ui-card ui-empty">Belum ada gaji {labelBulan(bulan)}. Isi dulu di <Link to="/payroll/master" className="font-semibold text-stone-900 underline underline-offset-2">Master Gaji</Link>.</div>}
            {sedangMenyaring(saring) && !tampil(data.baris).length && <div className="ui-card ui-empty">Tidak ada karyawan yang cocok.</div>}
            {renderTabel('Tidak Masuk File', AlertCircle, 'Tidak ikut ditransfer lewat QLola. Bayar atau selesaikan terpisah.', tampil(tidak))}
            {renderTabel('Masuk File', CheckCircle2, 'Ditransfer sesuai Total Diterima di slip.', tampil(masuk))}
          </>
        )}
      </div>
    </>
  );
}
