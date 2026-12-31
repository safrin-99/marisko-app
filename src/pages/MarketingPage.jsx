import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Award, CalendarDays, Download, Edit, Lock, MapPin, Plus, RefreshCw, Settings, Trash2, Trophy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { bulanTersimpan, labelBulan, labelTanggal, muatMarketing, pesanGagal, useMuat } from '../lib/payroll';
import { cocokCari } from '../lib/cari';
import { hariIni, kelompokJabatan, sudahKeluar } from '../lib/karyawan';
import { labelHasil } from '../lib/marketing';
import { XLSX, unduhBerkas } from '../lib/unduh';
import FormJadwalMarketing from '../components/FormJadwalMarketing';
import KolomCari from '../components/KolomCari';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';

// SAKTI: Reward, uang pengganti, dan potongan canvasing di sini masuk otomatis ke Gaji Bulanan (muatGaji), jadi tidak diketik dua kali.
const BAGIAN = [['rekap', 'Rekap'], ['CANVASING', 'Canvasing'], ['STAY', 'Stay FIF'], ['poin', 'Poin My Hero']];
const NOMINAL = [['reward', 'Reward Kehadiran (Rp)'], ['minimal_unit', 'Minimal Jualan untuk Reward (unit)'], ['pot_tanpa_ktp', 'Potongan Tidak Dapat KTP (Rp)'], ['pot_tidak_ikut', 'Potongan Tidak Ikut Canvasing (Rp)'], ['tambah_pengganti', 'Uang Pengganti Canvasing (Rp)'], ['minimal_poin', 'Poin My Hero untuk Capai']];
const WARNA_REWARD = { CAPAI: 'ui-badge-success', 'BELUM PASTI': 'ui-badge-warning', 'TIDAK CAPAI': 'ui-badge-neutral' };

export default function MarketingPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const { data, isLoading, gagal, muatUlang } = useMuat(muatMarketing, bulan);
  const [bagian, setBagian] = useState('rekap');
  const [cari, setCari] = useState('');
  const [pesan, setPesan] = useState(null);
  const [form, setForm] = useState(null); // { jenis: 'jadwal' | 'hapus' | 'poin' | 'nominal', ... }
  const [sibuk, setSibuk] = useState('');
  const tutup = useCallback(() => setForm(null), []);
  const tersimpan = (teks) => { setForm(null); setPesan({ jenis: 'sukses', teks }); muatUlang(); };

  const orangKe = Object.fromEntries((data?.karyawan || []).map((k) => [k.id, k]));
  const nama = (id) => orangKe[id]?.nama || '-';
  const baris = (data?.baris || []).filter(({ o }) => cocokCari(cari, o.nama, data.panggilan[o.id]));
  const jumlah = (ambil) => (data?.baris || []).reduce((t, b) => t + ambil(b), 0);
  const jadwal = (data?.jadwal || []).filter((j) => j.jenis === bagian);
  const poin = Object.entries(data?.poin || {}).map(([id, n]) => ({ id, nama: nama(id), poin: n })).sort((a, b) => b.poin - a.poin || a.nama.localeCompare(b.nama));
  const penjual = (data?.karyawan || []).filter((k) => ['Marketing', 'CS'].includes(kelompokJabatan(k.jabatan)) && !sudahKeluar(k, `${bulan}-01`));
  const pilihan = (data?.karyawan || []).filter((k) => !sudahKeluar(k, data.periode.jualAwal)).sort((a, b) => (kelompokJabatan(b.jabatan) === 'Marketing') - (kelompokJabatan(a.jabatan) === 'Marketing') || a.nama.localeCompare(b.nama));
  const tarifNol = (data?.baris || []).some((b) => b.telat > 0 && b.n.potTelat === 0);

  const ekspor = async () => {
    setSibuk('ekspor'); setPesan(null);
    try {
      const [{ default: ExcelJS }, { buatMarketing }] = await Promise.all([import('exceljs'), import('../lib/marketingExcel')]);
      const buku = buatMarketing(ExcelJS, { data, bulan, judul: labelBulan(bulan).toUpperCase() });
      unduhBerkas(new Blob([await buku.xlsx.writeBuffer()], { type: XLSX }), `Absen Marketing ${labelBulan(bulan)}.xlsx`);
    } catch { setPesan({ jenis: 'gagal', teks: 'File Excel belum bisa dibuat. Periksa koneksi internet lalu coba lagi.' }); }
    setSibuk('');
  };

  const jalankan = async (query, cadangan, sukses) => {
    setSibuk('simpan');
    const { data: hasil, error } = await query;
    setSibuk('');
    if (error || !hasil?.length) { setForm((f) => f && { ...f, pesan: pesanGagal(error, cadangan) }); return; }
    tersimpan(sukses);
  };
  const simpanPoin = async () => {
    const isi = Object.entries(form.isi).filter(([, v]) => v !== null).map(([karyawan_id, n]) => ({ bulan: `${bulan}-01`, karyawan_id, poin: n }));
    const kosong = Object.entries(form.isi).filter(([id, v]) => v === null && data.poin[id] !== undefined).map(([id]) => id);
    if (kosong.length) { setSibuk('simpan'); const { error } = await supabase.from('marketing_poin').delete().eq('bulan', `${bulan}-01`).in('karyawan_id', kosong); setSibuk(''); if (error) { setForm({ ...form, pesan: pesanGagal(error, 'Poin belum tersimpan. Coba lagi.') }); return; } }
    if (!isi.length) { tersimpan('Poin tersimpan.'); return; }
    jalankan(supabase.from('marketing_poin').upsert(isi).select('karyawan_id'), 'Poin belum tersimpan. Coba lagi.', 'Poin tersimpan.');
  };

  const renderForm = () => {
    if (!form) return null;
    if (form.jenis === 'jadwal') return <FormJadwalMarketing jenis={bagian} jadwal={form.jadwal} periode={data.periode} karyawan={pilihan} onTutup={tutup} onTersimpan={tersimpan} />;
    if (form.jenis === 'hapus') return <Modal judul="Hapus Jadwal" keterangan={`${form.jadwal.tempat}, ${labelTanggal(form.jadwal.tanggal)}. Uang pengganti dan potongannya ikut hilang.`} onTutup={tutup} onSimpan={() => jalankan(supabase.from('marketing_jadwal').delete().eq('id', form.jadwal.id).select('id'), 'Jadwal belum terhapus. Coba lagi.', 'Jadwal dihapus.')} isSubmitting={sibuk === 'simpan'} pesan={form.pesan} labelSimpan="Hapus" labelProses="Menghapus..." />;
    if (form.jenis === 'poin') return (
      <Modal judul="Isi Poin My Hero" keterangan={`${labelBulan(bulan)}. Kosongkan yang tidak ada poinnya.`} lebar="sm:max-w-xl" onTutup={tutup} onSimpan={simpanPoin} isSubmitting={sibuk === 'simpan'} pesan={form.pesan}>
        {penjual.map((k) => <div key={k.id} className="flex items-center gap-3"><label htmlFor={`poin-${k.id}`} className="flex-1 min-w-0 text-sm text-stone-900">{k.nama}<span className="block text-xs text-stone-500">{k.jabatan}</span></label><input id={`poin-${k.id}`} inputMode="numeric" autoComplete="off" value={form.isi[k.id] == null ? '' : formatRupiah(form.isi[k.id])} onChange={(e) => setForm({ ...form, isi: { ...form.isi, [k.id]: /\d/.test(e.target.value) ? Math.min(parseNumber(e.target.value), 1e7) : null } })} className="ui-input-number !w-32" /></div>)}
      </Modal>
    );
    return (
      <Modal judul="Atur Nominal" keterangan="Berlaku untuk semua bulan yang belum dikunci" onTutup={tutup} onSimpan={() => jalankan(supabase.from('marketing_aturan').update({ ...form.isi, diubah_pada: new Date().toISOString() }).eq('id', true).select('id'), 'Nominal belum tersimpan. Coba lagi.', 'Nominal tersimpan.')} isSubmitting={sibuk === 'simpan'} pesan={form.pesan}>
        {NOMINAL.map(([k, label]) => <div key={k}><label htmlFor={`nominal-${k}`} className="ui-label">{label}</label><input id={`nominal-${k}`} inputMode="numeric" autoComplete="off" value={formatRupiah(form.isi[k])} onChange={(e) => setForm({ ...form, isi: { ...form.isi, [k]: parseNumber(e.target.value) } })} className="ui-input-number" /></div>)}
      </Modal>
    );
  };

  const angka = (n, gaya = '') => <td className={`ui-td px-3 text-right font-mono tabular-nums ${n ? gaya || 'text-stone-900' : 'text-stone-400'}`}>{formatRupiah(n)}</td>;
  const renderRekap = () => (
    <div className="ui-card overflow-hidden">
      <div className="ui-card-header"><div>
        <h3 className="ui-card-title"><Award className="w-4 h-4 text-stone-500" /> Rekap per Orang <span className="font-normal text-stone-500 tabular-nums">({baris.length})</span></h3>
        <p className="mt-1 text-xs text-stone-500">Reward: jualan minimal {data.aturan.minimal_unit} unit, tanpa telat dan tanpa alpa. Belum termasuk gaji pokok, cashbon, dan bonus lain di Gaji Bulanan.</p>
      </div><KolomCari value={cari} onChange={setCari} placeholder="Cari nama..." label="Cari marketing" /></div>
      <div className="overflow-auto max-h-[70vh] ui-scroll-thin">
        <table className="ui-table">
          <thead className="ui-thead"><tr><th className="ui-th sticky left-0 z-[1] bg-stone-50">Nama</th>{['Telat', 'Alpa', 'Jualan'].map((t) => <th key={t} className="ui-th px-3 text-right">{t}</th>)}<th className="ui-th px-3">Reward Kehadiran</th>{['Gaji % + Insentif', 'Uang Pengganti', 'Pot. Canvasing', 'Pot. Telat', 'Jumlah'].map((t) => <th key={t} className="ui-th px-3 text-right">{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-100">
            {baris.length === 0 && <tr><td colSpan={10} className="ui-empty">Tidak ada marketing yang cocok.</td></tr>}
            {baris.map((b) => (
              <tr key={b.o.id} className="ui-tr">
                <td className="ui-td sticky left-0 z-[1] bg-white min-w-40"><span className="font-semibold text-stone-900">{b.o.nama}</span>{data.panggilan[b.o.id] && <span className="block text-xs text-stone-500">{data.panggilan[b.o.id]}</span>}</td>
                <td className="ui-td px-3 text-right tabular-nums">{b.telat}</td>
                <td className="ui-td px-3 text-right tabular-nums">{b.alpa}{b.sp && <span className="block text-xs font-semibold text-red-800">{b.sp}</span>}</td>
                <td className="ui-td px-3 text-right tabular-nums">{b.unit}</td>
                <td className="ui-td px-3 min-w-44"><span className={WARNA_REWARD[b.reward.status]}>{b.reward.status}</span>{b.reward.nilai > 0 && <span className="ml-2 font-mono tabular-nums text-stone-900">{formatRupiah(b.reward.nilai)}</span>}{b.reward.alasan && <span className="block mt-0.5 text-xs text-stone-500">{b.reward.alasan}</span>}</td>
                {angka(b.gajiPersen + b.insentifUnit)}{angka(b.kanvas.tambah)}{angka(b.kanvas.potong, 'text-red-700')}{angka(b.n.potTelat, 'text-red-700')}{angka(b.total, b.total < 0 ? 'font-semibold text-red-700' : 'font-semibold text-stone-900')}
              </tr>
            ))}
          </tbody>
          {!cari.trim() && baris.length > 0 && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold"><td className="ui-td sticky left-0 bg-stone-50">Jumlah</td><td colSpan={2}></td><td className="ui-td px-3 text-right tabular-nums">{jumlah((b) => b.unit)}</td><td className="ui-td px-3 font-mono tabular-nums">{formatRupiah(jumlah((b) => b.reward.nilai))}</td>{[(b) => b.gajiPersen + b.insentifUnit, (b) => b.kanvas.tambah, (b) => b.kanvas.potong, (b) => b.n.potTelat, (b) => b.total].map((f, i) => <td key={i} className="ui-td px-3 text-right font-mono tabular-nums">{formatRupiah(jumlah(f))}</td>)}</tr></tfoot>}
        </table>
      </div>
    </div>
  );

  const renderJadwal = () => {
    const canvasing = bagian === 'CANVASING', hari = hariIni(), awal = hari >= data.periode.jualAwal && hari <= data.periode.tutup ? hari : data.periode.jualAwal;
    return (
      <div className="ui-card overflow-hidden">
        <div className="ui-card-header"><div>
          <h3 className="ui-card-title">{canvasing ? <MapPin className="w-4 h-4 text-stone-500" /> : <CalendarDays className="w-4 h-4 text-stone-500" />} {canvasing ? 'Jadwal Canvasing' : 'Jadwal Stay Kantor FIF'} <span className="font-normal text-stone-500 tabular-nums">({jadwal.length})</span></h3>
          <p className="mt-1 text-xs text-stone-500">{canvasing ? 'Potongan dan uang pengganti dihitung dari hasilnya' : 'Hanya jadwal, tidak memengaruhi gaji'}</p>
        </div>{!data.terkunci && <button type="button" onClick={() => { setPesan(null); setForm({ jenis: 'jadwal', jadwal: { tanggal: awal, tempat: canvasing ? 'PASAR DS. ' : 'STEY KANTOR FIF', peserta: [] } }); }} className="ui-btn-sm"><Plus className="w-3.5 h-3.5" /> Tambah Jadwal</button>}</div>
        {jadwal.length === 0 ? <p className="ui-empty">Belum ada jadwal {labelBulan(bulan)}.</p> : (
          <ul className="divide-y divide-stone-100">
            {jadwal.map((j) => (
              <li key={j.id} className="flex flex-col md:flex-row md:items-start gap-x-6 gap-y-3 px-5 py-4">
                <div className="md:w-52 shrink-0 text-sm"><p className="font-semibold text-stone-900">{j.tempat}</p><p className="text-stone-600">{labelTanggal(j.tanggal)} {j.tanggal.slice(0, 4)}</p></div>
                <ul className="flex-1 space-y-1.5 text-sm">
                  {j.peserta.map((p) => <li key={p.urut} className="flex flex-wrap justify-between gap-x-4"><span className="text-stone-900">{p.karyawan_id ? nama(p.karyawan_id) : p.nama_lain}{p.pengganti_id && <span className="text-stone-600">, diganti {nama(p.pengganti_id)}</span>}</span>{(canvasing || p.keterangan) && <span className={!p.hasil && canvasing ? 'text-red-800' : 'text-stone-600'}>{canvasing ? labelHasil(p) : p.keterangan}</span>}</li>)}
                </ul>
                {!data.terkunci && <div className="flex shrink-0 -ml-2.5 md:ml-0">
                  <button type="button" aria-label={`Edit ${j.tempat} ${labelTanggal(j.tanggal)}`} onClick={() => { setPesan(null); setForm({ jenis: 'jadwal', jadwal: j }); }} className="ui-action"><Edit className="w-3.5 h-3.5" /> Edit</button>
                  <button type="button" aria-label={`Hapus ${j.tempat} ${labelTanggal(j.tanggal)}`} onClick={() => { setPesan(null); setForm({ jenis: 'hapus', jadwal: j }); }} className="ui-action-danger"><Trash2 className="w-3.5 h-3.5" /> Hapus</button>
                </div>}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  const renderPoin = () => (
    <div className="ui-card overflow-hidden">
      <div className="ui-card-header"><div>
        <h3 className="ui-card-title"><Trophy className="w-4 h-4 text-stone-500" /> Poin My Hero <span className="font-normal text-stone-500 tabular-nums">({poin.length})</span></h3>
        <p className="mt-1 text-xs text-stone-500">Capai mulai {formatRupiah(data.aturan.minimal_poin)} poin. Tidak mengubah gaji. Untuk menahan pembayaran, pakai tombol Tahan di <Link to="/payroll/qlola" className="font-semibold underline underline-offset-2">Transfer QLola</Link>.</p>
      </div><button type="button" onClick={() => { setPesan(null); setForm({ jenis: 'poin', isi: Object.fromEntries(penjual.map((k) => [k.id, data.poin[k.id] ?? null])) }); }} className="ui-btn-sm"><Edit className="w-3.5 h-3.5" /> Isi Poin</button></div>
      <div className="ui-table-wrap ui-scroll-thin">
        <table className="ui-table">
          <thead className="ui-thead"><tr><th className="ui-th">Nama</th><th className="ui-th text-right">Poin</th><th className="ui-th">Keterangan</th></tr></thead>
          <tbody className="divide-y divide-stone-100">
            {poin.length === 0 && <tr><td colSpan={3} className="ui-empty">Belum ada poin {labelBulan(bulan)}.</td></tr>}
            {poin.map((p) => <tr key={p.id} className="ui-tr"><td className="ui-td font-semibold text-stone-900">{p.nama}</td><td className="ui-td text-right font-mono tabular-nums">{formatRupiah(p.poin)}</td><td className="ui-td">{p.poin >= data.aturan.minimal_poin ? <span className="ui-badge-success">CAPAI</span> : <span className="ui-badge-neutral">BELUM CAPAI</span>}</td></tr>)}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <>
      {renderForm()}
      <div className="max-w-7xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Marketing" keterangan="Absen, reward, canvasing, dan poin Marketing" pilihan={<PilihBulan bulan={bulan} onChange={(b) => { setPesan(null); setBulan(b); }} />} isLoading={isLoading} onSegarkan={muatUlang} pesan={pesan}
          tombol={data && !gagal && <>
            <button type="button" onClick={ekspor} disabled={isLoading || Boolean(sibuk)} className="ui-btn-sm">{sibuk === 'ekspor' ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} {sibuk === 'ekspor' ? 'Menyiapkan...' : 'Ekspor ke Excel'}</button>
            <button type="button" onClick={() => { setPesan(null); setForm({ jenis: 'nominal', isi: Object.fromEntries(NOMINAL.map(([k]) => [k, data.aturan[k]])) }); }} className="ui-btn-sm"><Settings className="w-3.5 h-3.5" /> Atur Nominal</button>
          </>}>
          {data?.terkunci && !gagal && <div className="ui-alert-neutral mt-5"><Lock className="w-4 h-4 flex-shrink-0" /><span>Gaji {labelBulan(bulan)} sudah dikunci. Yang dibayar adalah angka di <Link to="/payroll/gaji" className="font-semibold underline underline-offset-2">Gaji Bulanan</Link>, walau hitungan di sini berubah.</span></div>}
          {data && !gagal && !data.adaAbsen && <div className="ui-alert-danger mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>Absen {labelBulan(bulan)} belum diunggah, jadi telat dan alpa belum terhitung dan rewardnya belum bisa dipegang. Unggah di <Link to="/payroll/absensi" className="font-semibold underline underline-offset-2">Absensi</Link>.</span></div>}
          {data && !gagal && tarifNol && <div className="ui-alert-danger mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>Potongan telat Marketing masih Rp0. Isi nominalnya di <Link to="/payroll/jam" className="font-semibold underline underline-offset-2">Jam Kerja</Link>.</span></div>}
          {data && !gagal && <div role="group" aria-label="Bagian" className="mt-5 grid grid-cols-2 sm:flex gap-2">{BAGIAN.map(([kunci, label]) => <button key={kunci} type="button" aria-pressed={bagian === kunci} onClick={() => setBagian(kunci)} className={`${bagian === kunci ? 'ui-choice-active' : 'ui-choice'} sm:px-5`}>{label}</button>)}</div>}
        </KepalaPayroll>
        {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : bagian === 'rekap' ? renderRekap() : bagian === 'poin' ? renderPoin() : renderJadwal()}
      </div>
    </>
  );
}
