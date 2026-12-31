import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, RefreshCw, AlertCircle, ListChecks, Banknote, Edit, Lock, AlarmClock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { bulanTersimpan, labelBulan, labelTanggal, muatAbsen, pesanGagal, teksBelumLengkap } from '../lib/payroll';
import { KODE_HARI, KODE_SESI, MESIN, SESI, daftarTanggal, daftarTelat, hitungBulan, kunciHari } from '../lib/absensi';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';
import PilihanDropdown from '../components/PilihanDropdown';
import SaringKaryawan from '../components/SaringKaryawan';
import TombolLaporan from '../components/TombolLaporan';
import { SARING_KOSONG, cocokSaring, sedangMenyaring } from '../lib/karyawan';

// SAKTI: Kode dihitung dari jam mentah setiap kali dibuka; yang disimpan hanya koreksi admin (SQL 18).
// Jam yang kosong tidak ditebak: ditandai "?" dan belum dipotong sampai admin memutuskan.
const DATA_KOSONG = { orang: [], jam: {}, mesinOrang: {}, akhirMesin: {}, mesinAda: [], mesinTerpasang: [], koreksi: {}, hari: {}, cuti: {}, dasar: {}, terkunci: false };
const LABEL_CUTI = { TAHUNAN: 'cuti tahunan', MENIKAH: 'cuti menikah', MELAHIRKAN: 'cuti melahirkan', DUKA: 'cuti duka', SETENGAH_HARI_AWAL: 'setengah hari awal', SETENGAH_HARI_AKHIR: 'setengah hari akhir', LAINNYA: 'cuti lainnya' };
const WARNA = { '.': 'text-stone-400', L: 'text-amber-800 font-semibold', A: 'text-red-700 font-semibold', AS: 'text-red-700 font-semibold', '?': 'bg-brand text-brand-fg font-semibold rounded-sm' };

// Isi dropdown keterangan: kode, artinya, dan apakah memotong gaji
const opsiKode = (daftar) => daftar.map((k) => ({ value: k.value, label: k.value === '.' ? k.label : `${k.value}: ${k.label}`, keterangan: k.potong ? 'Dipotong' : 'Tidak dipotong' }));
const sebutKode = (potong) => Object.entries(Object.fromEntries([...KODE_HARI, ...KODE_SESI].filter((k) => k.value !== '.' && Boolean(k.potong) === potong).map((k) => [k.value, k.label.toLowerCase()]))).map(([kode, arti]) => `${kode} ${arti}`).join(', ');

const LABEL_SESI = Object.fromEntries(SESI.map(({ kunci, label }) => [kunci, label.toLowerCase()]));
const LABEL_TELAT = { pagi: 'Telat pagi', siang: 'Telat siang', sore: 'Pulang cepat' };
const lamaMenit = (m) => (m < 60 ? `${m} menit` : `${Math.floor(m / 60)} jam${m % 60 ? ` ${m % 60} menit` : ''}`);

export default function RekapAbsenPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const [data, setData] = useState(DATA_KOSONG);
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [pesan, setPesan] = useState('');
  const [saring, setSaring] = useState(SARING_KOSONG);
  const [form, setForm] = useState(null); // { jenis: 'orang' | 'hari' | 'dasar', ... }
  const [isSubmitting, setIsSubmitting] = useState(false);

  const tanggal = useMemo(() => daftarTanggal(bulan), [bulan]);

  const muatData = useCallback(async (masihDipakai = () => true) => {
    setIsLoading(true);
    try {
      const hasil = await muatAbsen(tanggal[0], tanggal.at(-1));
      if (!masihDipakai()) return; // bulan sudah diganti sebelum jawaban datang
      setData(hasil); setGagal(false);
    } catch { if (!masihDipakai()) return; setGagal(true); }
    setIsLoading(false);
  }, [tanggal]);

  useEffect(() => {
    let aktif = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat ulang saat bulan diganti
    muatData(() => aktif);
    return () => { aktif = false; };
  }, [muatData]);

  const hitung = useMemo(() => {
    // Yang tampil: belum keluar, dan gajinya sudah diisi atau punya nomor ID mesin
    const hasil = hitungBulan(data, bulan, data.orang.filter((o) => !o.keluar && (o.punyaGaji || !o.tanpaMesin)));
    const { hari, baris, catatan } = hasil;
    const periksa = baris.flatMap(({ o, kode }) => kode.map((h, i) => ({ o, h, tanggal: tanggal[i] })).filter((x) => x.h.periksa));
    // Satu sesi kosong pada 4 orang atau lebih biasanya satu kejadian (mesin mati, hujan, rapat): ditawarkan sekali untuk semua
    const massal = tanggal.flatMap((t) => SESI.map(({ kunci, label }) => ({ tanggal: t, kunci, label, jumlah: periksa.filter((x) => x.tanggal === t && !x.h.kosong && x.h[kunci] === '?').length }))).filter((m) => m.jumlah >= 4);
    return { hari, baris, catatan, periksa, massal, telat: daftarTelat(hasil, bulan, data.jam), total: baris.reduce((t, b) => t + b.n.total, 0) };
  }, [data, bulan, tanggal]);

  // Satu saringan untuk semua daftar. Hitungan tetap dari semua orang, yang disaring hanya tampilannya
  const mencari = sedangMenyaring(saring);
  const cocok = ({ o }) => cocokSaring(saring, o);
  const tampil = { periksa: hitung.periksa.filter(cocok), telat: hitung.telat.orang.filter(cocok), baris: hitung.baris.filter(cocok) };
  const adaData = Object.keys(data.jam).length > 0;
  const mesinKurang = MESIN.filter((m) => data.mesinTerpasang.includes(m.value) && !data.mesinAda.includes(m.value));
  const petunjukCuti = (o, t) => { const c = data.cuti[kunciHari(o.id, t)]; return c ? `Cuti disetujui: ${LABEL_CUTI[c] || c.toLowerCase()}` : ''; };

  // ---------- Menyimpan ----------
  const simpanKoreksi = async (o, t, isi) => {
    const k = kunciHari(o.id, t), lama = data.koreksi[k] || {};
    const baru = { karyawan_id: o.id, tanggal: t, kode_hari: lama.kode_hari || null, pagi: lama.pagi || null, siang: lama.siang || null, sore: lama.sore || null, catatan: lama.catatan || '', ...isi };
    const kosong = !baru.kode_hari && !baru.pagi && !baru.siang && !baru.sore && !baru.catatan;
    const { data: hasil, error } = kosong
      ? await supabase.from('absensi_koreksi').delete().eq('karyawan_id', o.id).eq('tanggal', t).select('tanggal')
      : await supabase.from('absensi_koreksi').upsert([{ ...baru, diubah_pada: new Date().toISOString() }]).select('tanggal');
    if (error || (!kosong && !hasil?.length)) return pesanGagal(error, 'Koreksi belum tersimpan. Coba lagi.');
    setData((p) => { const koreksi = { ...p.koreksi }; if (kosong) delete koreksi[k]; else koreksi[k] = baru; return { ...p, koreksi }; });
    return '';
  };
  const cepat = async (x, isi) => { if (isSubmitting) return; setIsSubmitting(true); setPesan(await simpanKoreksi(x.o, x.tanggal, isi)); setIsSubmitting(false); };
  const simpanHari = async (isi) => {
    const { data: hasil, error } = await supabase.from('absensi_hari').upsert([isi]).select('tanggal');
    if (error || !hasil?.length) return pesanGagal(error, 'Pengaturan tanggal belum tersimpan. Coba lagi.');
    setData((p) => ({ ...p, hari: { ...p.hari, [isi.tanggal]: isi } }));
    return '';
  };
  const beriToleransi = async (m) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setPesan(await simpanHari({ libur: null, toleransi_pagi: false, toleransi_siang: false, toleransi_sore: false, keterangan: '', ...data.hari[m.tanggal], tanggal: m.tanggal, [`toleransi_${m.kunci}`]: true }));
    setIsSubmitting(false);
  };
  const isiTandaTanya = (h, kode) => Object.fromEntries(SESI.filter(({ kunci }) => h[kunci] === '?').map(({ kunci }) => [kunci, kode]));

  const simpanForm = async () => {
    setIsSubmitting(true);
    let salah = '';
    if (form.jenis === 'orang') {
      const penuh = Boolean(form.kode_hari);
      salah = await simpanKoreksi(form.o, form.tanggal, { kode_hari: form.kode_hari || null, pagi: penuh ? null : form.pagi || null, siang: penuh ? null : form.siang || null, sore: penuh ? null : form.sore || null, catatan: form.catatan.trim() });
    } else if (form.jenis === 'hari') {
      const isi = { tanggal: form.tanggal, libur: form.libur === '' ? null : form.libur === 'YA', toleransi_pagi: form.toleransi_pagi, toleransi_siang: form.toleransi_siang, toleransi_sore: form.toleransi_sore, keterangan: form.keterangan.trim() };
      salah = await simpanHari(isi);
    } else {
      const ikutGaji = form.dasar === form.o.gaji && !form.keterangan.trim();
      const isi = { bulan: tanggal[0], karyawan_id: form.o.id, dasar: form.dasar, keterangan: form.keterangan.trim() };
      const { data: hasil, error } = ikutGaji
        ? await supabase.from('payroll_bulan').delete().eq('bulan', tanggal[0]).eq('karyawan_id', form.o.id).select('karyawan_id')
        : await supabase.from('payroll_bulan').upsert([isi]).select('karyawan_id');
      if (error || (!ikutGaji && !hasil?.length)) salah = pesanGagal(error, 'Dasar potongan belum tersimpan. Coba lagi.');
      else setData((p) => { const dasar = { ...p.dasar }; if (ikutGaji) delete dasar[form.o.id]; else dasar[form.o.id] = isi; return { ...p, dasar }; });
    }
    setIsSubmitting(false);
    if (salah) setForm((f) => f && { ...f, pesan: salah }); else setForm(null);
  };

  const bukaOrang = (o, t) => { const k = data.koreksi[kunciHari(o.id, t)] || {}; setForm({ jenis: 'orang', o, tanggal: t, kode_hari: k.kode_hari || '', pagi: k.pagi || '', siang: k.siang || '', sore: k.sore || '', catatan: k.catatan || '' }); };
  const bukaHari = (t) => { const h = data.hari[t] || {}; setForm({ jenis: 'hari', tanggal: t, libur: h.libur == null ? '' : h.libur ? 'YA' : 'TIDAK', toleransi_pagi: !!h.toleransi_pagi, toleransi_siang: !!h.toleransi_siang, toleransi_sore: !!h.toleransi_sore, keterangan: h.keterangan || '' }); };
  const tutupForm = useCallback(() => setForm(null), []);

  const renderForm = () => {
    if (!form) return null;
    const umum = { onTutup: tutupForm, onSimpan: simpanForm, isSubmitting, pesan: form.pesan };
    if (form.jenis === 'orang') {
      const jam = data.jam[kunciHari(form.o.id, form.tanggal)] || [];
      const petunjuk = petunjukCuti(form.o, form.tanggal);
      return (
        <Modal {...umum} judul={form.o.nama} keterangan={labelTanggal(form.tanggal)}>
          <p className="ui-alert-neutral">{jam.length ? <span>Jam sidik jari: <span className="font-mono">{jam.join(', ')}</span></span> : 'Tidak ada sidik jari pada tanggal ini'}</p>
          {petunjuk && <p className="text-sm text-stone-700">{petunjuk}</p>}
          <div><label className="ui-label">Sepanjang Hari</label><PilihanDropdown value={form.kode_hari} onChange={(v) => setForm({ ...form, kode_hari: v })} options={[{ value: '', label: 'Masuk, ikuti jam per sesi' }, ...opsiKode(KODE_HARI)]} /></div>
          {!form.kode_hari && SESI.map(({ kunci, label }) => (
            <div key={kunci}><label className="ui-label">{label}</label><PilihanDropdown value={form[kunci]} onChange={(v) => setForm({ ...form, [kunci]: v })} options={[{ value: '', label: 'Otomatis dari jam' }, ...opsiKode(KODE_SESI)]} /></div>
          ))}
          <div><label htmlFor="koreksi-catatan" className="ui-label">Catatan (Opsional)</label><input id="koreksi-catatan" value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} autoComplete="off" placeholder="Contoh: pameran di Lakea" className="ui-input" /></div>
        </Modal>
      );
    }
    if (form.jenis === 'telat') return (
      <Modal judul={form.x.o.nama} keterangan={`${form.x.rincian.length} kali di ${labelBulan(bulan)}, potongan Rp ${formatRupiah(form.x.n.potTelat)}`} onTutup={tutupForm}>
        <ul className="max-h-[55vh] overflow-y-auto ui-scroll-thin divide-y divide-stone-100">
          {form.x.rincian.map((r) => (
            <li key={`${r.tanggal}${r.kunci}`} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <p><span className="font-semibold text-stone-900">{labelTanggal(r.tanggal)}</span><span className="block text-xs text-stone-500">{LABEL_TELAT[r.kunci]}{r.jam ? <>, absen <span className="font-mono">{r.jam}</span> dari batas <span className="font-mono">{r.batas}</span></> : ', ditetapkan admin'}</span></p>
              <p className="shrink-0 text-right tabular-nums text-stone-900">{r.menit ? lamaMenit(r.menit) : ''}{r.kunci !== 'sore' && r.menit >= 120 && <span className="block text-xs text-red-800">Mungkin izin setengah hari</span>}</p>
            </li>
          ))}
        </ul>
      </Modal>
    );
    if (form.jenis === 'hari') return (
      <Modal {...umum} judul={labelTanggal(form.tanggal)} keterangan="Berlaku untuk semua karyawan">
        <div><label className="ui-label">Hari Kerja</label><PilihanDropdown value={form.libur} onChange={(v) => setForm({ ...form, libur: v })} options={[{ value: '', label: 'Otomatis (libur bila Minggu atau tidak ada absen)' }, { value: 'TIDAK', label: 'Hari kerja' }, { value: 'YA', label: 'Libur' }]} /></div>
        <fieldset><legend className="ui-label">Toleransi (telat dan jam kosong dianggap hadir bagi yang masuk)</legend>
          <div className="flex gap-5">{SESI.map(({ kunci, label }) => <label key={kunci} className="flex items-center gap-2 text-sm text-stone-700"><input type="checkbox" checked={form[`toleransi_${kunci}`]} onChange={(e) => setForm({ ...form, [`toleransi_${kunci}`]: e.target.checked })} className="w-4 h-4 accent-stone-900" />{label}</label>)}</div>
        </fieldset>
        <div><label htmlFor="hari-keterangan" className="ui-label">Keterangan (Opsional)</label><input id="hari-keterangan" value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} autoComplete="off" placeholder="Contoh: hujan deras" className="ui-input" /></div>
      </Modal>
    );
    return (
      <Modal {...umum} judul={form.o.nama} keterangan={`Dasar potongan izin dan alpa untuk ${labelBulan(bulan)} saja. Izin dipotong dasar dibagi 30 per hari, alpa 10%. Gaji pokok di master: ${formatRupiah(form.o.gaji)}.`}>
        <div><label htmlFor="dasar-potongan" className="ui-label">Dasar Potongan (Rp)</label><input id="dasar-potongan" inputMode="numeric" autoFocus value={formatRupiah(form.dasar)} onChange={(e) => setForm({ ...form, dasar: parseNumber(e.target.value) })} className="ui-input-number" /></div>
        <div><label htmlFor="dasar-keterangan" className="ui-label">Keterangan (Opsional)</label><input id="dasar-keterangan" value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} autoComplete="off" placeholder="Contoh: CS tidak target, memakai insentif" className="ui-input" /></div>
      </Modal>
    );
  };

  const tombolCepat = (x) => (x.h.kosong
    ? [['Hadir', { pagi: '.', siang: '.', sore: '.' }], ['PD', { kode_hari: 'PD' }], ['Izin', { kode_hari: 'I' }], ['Sakit', { kode_hari: 'S' }], ['Cuti', { kode_hari: 'C' }], ['Alpa', { kode_hari: 'A' }]]
    : [['Hadir', isiTandaTanya(x.h, '.')], ['PD', isiTandaTanya(x.h, 'PD')], ['IJK', isiTandaTanya(x.h, 'IJK')], ['Telat', isiTandaTanya(x.h, 'L')]]);

  return (
    <>
      {renderForm()}
      <div className="max-w-7xl mx-auto pb-12 space-y-6">
        <div className="ui-card p-5 md:p-7">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <h2 className="ui-page-title">Rekap Absen</h2>
              <p className="ui-page-subtitle">Keterlambatan, izin, dan potongan karyawan per bulan</p>
            </div>
            <div className="flex flex-wrap items-center gap-2"><PilihBulan bulan={bulan} onChange={setBulan} /><button onClick={() => muatData()} disabled={isLoading} className="ui-btn-sm"><RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Segarkan Data</button>{!gagal && adaData && <TombolLaporan bulan={bulan} disabled={isLoading} onGagal={setPesan} />}</div>
          </div>
          {pesan && <div role="alert" className="ui-alert-danger mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {pesan}</div>}
          {!isLoading && data.tutup < tanggal.at(-1) && <div className="ui-alert-neutral mt-5"><CalendarCheck className="w-4 h-4 flex-shrink-0" /><span>Dihitung sampai {labelTanggal(data.tutup)} karena tutup buku. Absen sesudahnya tidak dihitung. Ubah tanggalnya di <Link to="/payroll/gaji" className="font-semibold underline underline-offset-2">Gaji Bulanan</Link>.</span></div>}
          {!isLoading && data.terkunci && <div className="ui-alert-neutral mt-5"><Lock className="w-4 h-4 flex-shrink-0" /><span>Gaji {labelBulan(bulan)} sudah dikunci. Koreksi di sini tidak mengubah gajinya sampai kuncinya dibuka di <Link to="/payroll/gaji" className="font-semibold underline underline-offset-2">Gaji Bulanan</Link>.</span></div>}
          {!isLoading && adaData && mesinKurang.map((m) => <div key={m.value} className="ui-alert-danger mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>Absen {m.label} bulan {labelBulan(bulan)} belum diunggah, jadi karyawannya belum dihitung. Unggah di <Link to="/payroll/absensi" className="font-semibold underline underline-offset-2">Absensi</Link>.</span></div>)}
          {!isLoading && adaData && hitung.catatan.belumLengkap.map((a) => <div key={a.mesin} className="ui-alert-neutral mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>{teksBelumLengkap(a)}. Jam yang belum ada tidak dihitung dulu. Unggah file terbarunya setelah jam pulang.</span></div>)}
          {!isLoading && adaData && hitung.catatan.liburOtomatis.map((l) => (
            <div key={l.tanggal} className="ui-alert-neutral mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span className="mr-auto">{labelTanggal(l.tanggal)} dianggap libur karena {l.jumlah ? `hanya ${l.jumlah} dari ${hitung.catatan.jumlahOrang} orang yang absen` : 'tidak ada yang absen'}.</span><button type="button" onClick={() => bukaHari(l.tanggal)} className="ui-action shrink-0">Atur</button></div>
          ))}
        </div>

        {isLoading ? (
          <div role="status" className="ui-card ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</div>
        ) : gagal ? (
          <div className="ui-card ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.</div>
        ) : !adaData ? (
          <div className="ui-card ui-empty">Belum ada absen untuk {labelBulan(bulan)}. Unggah file dari mesin sidik jari di <Link to="/payroll/absensi" className="font-semibold text-stone-900 underline underline-offset-2">Absensi</Link>.</div>
        ) : (
          <>
            {/* Menempel di atas saat digulir, supaya tabel Kehadiran bisa disaring tanpa kembali ke atas */}
            <div className="ui-card sticky -top-4 md:-top-6 z-30 px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <SaringKaryawan saring={saring} onChange={setSaring} orang={hitung.baris.map(({ o }) => o)} />
              <p role="status" className="text-xs text-stone-500 tabular-nums">{mencari ? `${tampil.baris.length} dari ${hitung.baris.length} orang` : `${hitung.baris.length} orang`}</p>
              {mencari && <button type="button" onClick={() => setSaring(SARING_KOSONG)} className="ui-action ml-auto">Tampilkan Semua</button>}
            </div>
            {tampil.baris.length === 0 && <div className="ui-card ui-empty">Tidak ada karyawan yang cocok.</div>}
            {tampil.periksa.length > 0 && (
              <div className="ui-card overflow-hidden">
                <div className="ui-card-header"><div>
                  <h3 className="ui-card-title"><ListChecks className="w-4 h-4 text-stone-500" /> Perlu Diputuskan <span className="font-normal text-stone-500 tabular-nums">({tampil.periksa.length})</span></h3>
                  <p className="mt-1 text-xs text-stone-500">Jamnya kosong di mesin. Belum dipotong sampai Anda memilih. PD (perjalanan dinas) dan IJK (izin jam kerja) tidak dipotong. CM, CML, dan ID ada di Rincian.</p>
                </div></div>
                {!mencari && hitung.massal.length > 0 && (
                  <ul className="bg-stone-50 border-b border-stone-200 divide-y divide-stone-200">
                    {hitung.massal.map((m) => (
                      <li key={`${m.tanggal}${m.kunci}`} className="flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-2 px-5 py-3 text-sm">
                        <p className="sm:mr-auto"><span className="font-semibold text-stone-900">{labelTanggal(m.tanggal)}, {m.label.toLowerCase()}</span> kosong pada {m.jumlah} orang<span className="block text-xs text-stone-500">Toleransi menganggap semua yang masuk hari itu hadir di sesi ini, termasuk yang telat</span></p>
                        <button type="button" disabled={isSubmitting} onClick={() => beriToleransi(m)} className="ui-btn-sm self-start sm:self-auto">Beri Toleransi</button>
                      </li>
                    ))}
                  </ul>
                )}
                <ul className="max-h-80 overflow-y-auto ui-scroll-thin divide-y divide-stone-100">
                  {tampil.periksa.map((x) => {
                    const jam = data.jam[kunciHari(x.o.id, x.tanggal)] || [], petunjuk = petunjukCuti(x.o, x.tanggal);
                    return (
                      <li key={kunciHari(x.o.id, x.tanggal)} className="flex flex-col md:flex-row md:items-center gap-x-4 gap-y-2 px-5 py-3">
                        <p className="text-sm md:mr-auto"><span className="font-semibold text-stone-900">{x.o.nama}</span>, {labelTanggal(x.tanggal)}
                          <span className="block text-xs text-stone-500">{x.h.kosong ? 'Tidak ada sidik jari seharian' : <>{SESI.filter(({ kunci }) => x.h[kunci] === '?').map((s) => s.label).join(' dan ')} kosong. Jam yang ada: <span className="font-mono">{jam.join(', ')}</span></>}{petunjuk && `. ${petunjuk}`}</span></p>
                        <div className="flex flex-wrap gap-1.5">
                          {tombolCepat(x).map(([label, isi]) => <button key={label} type="button" disabled={isSubmitting} aria-label={`${label}: ${x.o.nama} ${labelTanggal(x.tanggal)}`} onClick={() => cepat(x, isi)} className="ui-btn-sm">{label}</button>)}
                          <button type="button" onClick={() => bukaOrang(x.o, x.tanggal)} className="ui-action h-9">Rincian</button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {tampil.telat.length > 0 && (
              <div className="ui-card overflow-hidden">
                <div className="ui-card-header"><div>
                  <h3 className="ui-card-title"><AlarmClock className="w-4 h-4 text-stone-500" /> Terlambat dan Pulang Cepat <span className="font-normal text-stone-500 tabular-nums">({tampil.telat.length} orang)</span></h3>
                  <p className="mt-1 text-xs text-stone-500">Dihitung otomatis dari jam sidik jari dan batas di Jam Kerja. Tepat di batas belum telat.</p>
                </div></div>
                {!mencari && hitung.telat.bersama.length > 0 && (
                  <ul className="bg-stone-50 border-b border-stone-200 divide-y divide-stone-200">
                    {hitung.telat.bersama.map((m) => (
                      <li key={`${m.tanggal}${m.kunci}`} className="flex flex-col sm:flex-row sm:items-center gap-x-4 gap-y-2 px-5 py-3 text-sm">
                        <p className="sm:mr-auto"><span className="font-semibold text-stone-900">{labelTanggal(m.tanggal)}, {LABEL_SESI[m.kunci]}</span> {m.kunci === 'sore' ? 'pulang cepat' : 'telat'} {m.telat} dari {m.hadir} orang<span className="block text-xs text-stone-500">Bila ada sebab bersama seperti hujan atau acara, beri toleransi supaya tidak dipotong</span></p>
                        <button type="button" disabled={isSubmitting} aria-label={`Beri toleransi ${labelTanggal(m.tanggal)}, ${LABEL_SESI[m.kunci]}`} onClick={() => beriToleransi(m)} className="ui-btn-sm self-start sm:self-auto">Beri Toleransi</button>
                      </li>
                    ))}
                  </ul>
                )}
                <ul className="max-h-[420px] overflow-y-auto ui-scroll-thin divide-y divide-stone-100">
                  {tampil.telat.map((x) => (
                    <li key={x.o.id} className="flex items-center gap-4 px-5 py-3">
                      <div className="mr-auto text-sm">
                        <p className="font-semibold text-stone-900">{x.o.nama}</p>
                        <p className="text-xs text-stone-500">{SESI.filter(({ kunci }) => x.n[kunci]).map(({ kunci }, i) => `${i ? LABEL_TELAT[kunci].toLowerCase() : LABEL_TELAT[kunci]} ${x.n[kunci]} dari ${x.hadir[kunci]} hari`).join(', ')}. Jumlahnya {lamaMenit(x.menit)}.</p>
                        {x.selalu.length > 0 && <p className="text-xs text-red-800">Hampir setiap hari lewat batas {x.selalu.map((k) => LABEL_SESI[k]).join(' dan ')}. Pastikan batasnya cocok untuk {x.o.jabatan || 'jabatannya'}.</p>}
                      </div>
                      <p className="shrink-0 font-mono text-sm tabular-nums text-stone-900">{formatRupiah(x.n.potTelat)}</p>
                      <button type="button" aria-label={`Rincian telat ${x.o.nama}`} onClick={() => setForm({ jenis: 'telat', x })} className="ui-action h-9">Rincian</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {tampil.baris.length > 0 && <>
            <div className="ui-card overflow-hidden">
              <div className="ui-card-header"><div>
                <h3 className="ui-card-title"><CalendarCheck className="w-4 h-4 text-stone-500" /> Kehadiran <span className="font-normal text-stone-500 tabular-nums">({tampil.baris.length} orang)</span></h3>
                <p className="mt-1 text-xs text-stone-500">Klik kotak untuk mengoreksi satu orang, atau klik tanggal untuk libur dan toleransi.</p>
              </div></div>
              <div className="overflow-auto max-h-[70vh] ui-scroll-thin">
                <table className="border-collapse text-xs">
                  <thead className="sticky top-0 z-20 bg-stone-50">
                    <tr>
                      <th className="sticky left-0 z-10 bg-stone-50 px-4 py-2 text-left font-medium text-stone-600 min-w-40 max-w-40 sm:min-w-52 sm:max-w-52 shadow-[inset_0_-1px_0_var(--color-stone-200)]">Nama</th>
                      {tanggal.map((t) => {
                        const h = hitung.hari[t], toleransi = h.toleransi_pagi || h.toleransi_siang || h.toleransi_sore;
                        return <th key={t} className="p-0 shadow-[inset_0_-1px_0_var(--color-stone-200)]"><button type="button" aria-label={`Atur ${labelTanggal(t)}${h.lewatTutup ? ', setelah tutup buku' : h.libur ? ', libur' : ''}${toleransi ? ', ada toleransi' : ''}`} title={h.keterangan || undefined} disabled={h.lewatTutup} onClick={() => bukaHari(t)} className={`w-9 h-9 font-mono tabular-nums hover:bg-stone-200 ${h.libur ? 'text-stone-400 bg-stone-100' : 'text-stone-900'} ${toleransi ? 'underline decoration-2 underline-offset-4' : ''}`}>{Number(t.slice(8))}</button></th>;
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {tampil.baris.map(({ o, kode }) => (
                      <tr key={o.id}>
                        <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-2 text-left align-top min-w-40 max-w-40 sm:min-w-52 sm:max-w-52 shadow-[inset_-1px_0_0_var(--color-stone-200)]"><span className="block font-semibold text-stone-900 truncate" title={o.nama}>{o.nama}</span><span className="block font-normal text-stone-500 truncate">{o.tanpaMesin ? 'Tanpa mesin, dianggap hadir' : o.jabatan}</span></th>
                        {kode.map((h, i) => (
                          <td key={tanggal[i]} className={`p-0 ${h.libur || h.belumMasuk ? 'bg-stone-100' : ''}`}>
                            {!h.libur && !h.belumMasuk && (
                              <button type="button" title={data.koreksi[kunciHari(o.id, tanggal[i])]?.catatan || undefined} onClick={() => bukaOrang(o, tanggal[i])} aria-label={`${o.nama} ${labelTanggal(tanggal[i])}: ${h.penuh ? h.pagi : SESI.map(({ kunci, label }) => `${label} ${h[kunci] === '.' ? 'hadir' : h[kunci] || 'kosong'}`).join(', ')}`} className={`flex flex-col items-stretch justify-center w-9 h-14 px-1 text-center font-mono leading-4 hover:bg-stone-100 ${h.dikoreksi ? 'shadow-[inset_0_2px_0_var(--color-stone-400)]' : ''}`}>
                                {h.penuh ? <span className={WARNA[h.pagi] || 'text-stone-900 font-semibold'}>{h.pagi}</span> : SESI.map(({ kunci }) => <span key={kunci} className={WARNA[h[kunci]] || 'text-stone-900 font-semibold'}>{h[kunci] === '.' ? '·' : h[kunci] || '\u00a0'}</span>)}
                              </button>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-5 py-3 border-t border-stone-200 text-xs text-stone-600">Tiga baris di tiap kotak adalah pagi, siang, dan sore. Titik berarti hadir, ? belum diputuskan, kotak abu-abu libur atau di luar masa kerjanya. <span className="block mt-1">Tidak dipotong: {sebutKode(false)}.</span><span className="block">Dipotong: {sebutKode(true)}.</span><span className="block mt-1">Garis di atas kotak berarti sudah dikoreksi. Batas jam tiap jabatan diatur di <Link to="/payroll/jam" className="font-semibold text-stone-900 underline underline-offset-2">Jam Kerja</Link>.</span></p>
            </div>

            <div className="ui-card overflow-hidden">
              <div className="ui-card-header"><div>
                <h3 className="ui-card-title"><Banknote className="w-4 h-4 text-stone-500" /> Potongan Absen</h3>
                {hitung.periksa.length > 0 && <p className="mt-1 text-xs text-red-800">Belum final, masih ada {hitung.periksa.length} yang perlu diputuskan.</p>}
              </div></div>
              <div className="overflow-auto max-h-[640px] ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead"><tr><th className="ui-th">Nama</th>{['Telat Pagi', 'Telat Siang', 'Pulang Cepat', 'Cuti', 'Sakit', 'Izin', 'Izin ½', 'Alpa', 'Alpa ½'].map((j) => <th key={j} className="ui-th px-2.5 text-right">{j}</th>)}<th className="ui-th text-right">Dasar Potongan</th><th className="ui-th text-right">Pot. Izin</th><th className="ui-th text-right">Pot. Alpa</th><th className="ui-th text-right">Pot. Telat</th><th className="ui-th text-right">Total</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {tampil.baris.map(({ o, n, dasar, khusus }) => (
                      <tr key={o.id} className="ui-tr">
                        <td className="ui-td min-w-52 font-semibold text-stone-900">{o.nama}</td>
                        {[n.pagi, n.siang, n.sore, n.C, n.S, n.I, n.IS, n.A, n.AS].map((v, i) => <td key={i} className={`ui-td px-2.5 text-right tabular-nums ${v ? '' : 'text-stone-400'}`}>{v}</td>)}
                        <td className="ui-td text-right whitespace-nowrap"><button type="button" aria-label={`Ubah dasar potongan ${o.nama}`} onClick={() => setForm({ jenis: 'dasar', o, dasar, keterangan: khusus?.keterangan || '' })} className="ui-action font-mono"><Edit className="w-3.5 h-3.5" /> {formatRupiah(dasar)}</button>{khusus?.keterangan && <span className="block text-xs text-stone-500">{khusus.keterangan}</span>}{!dasar && n.I + n.IS + n.A + n.AS > 0 && <span className="block text-xs text-red-800">Isi dulu, potongannya masih 0</span>}</td>
                        {[n.potIzin, n.potAlpa, n.potTelat].map((v, i) => <td key={i} className="ui-td text-right font-mono tabular-nums">{formatRupiah(v)}</td>)}
                        <td className="ui-td text-right font-mono tabular-nums font-semibold text-stone-900">{formatRupiah(n.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {!mencari && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold"><td className="ui-td" colSpan={14}>Total potongan {labelBulan(bulan)}</td><td className="ui-td text-right font-mono tabular-nums">{formatRupiah(hitung.total)}</td></tr></tfoot>}
                </table>
              </div>
            </div>
            </>}
          </>
        )}
      </div>
    </>
  );
}
