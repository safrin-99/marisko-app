import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../lib/angka';
import { bacaExcel } from '../lib/bacaExcel';
import { DAFTAR_KATEGORI } from '../lib/pilihanBastk';
import { ambilSemua, simpanBulan } from '../lib/payroll';
import { LOKASI, bacaSheetPenjualan, periksaImpor, siapSimpan } from '../lib/penjualan';
import PilihBerkasExcel from '../components/PilihBerkasExcel';
import PilihanDropdown from '../components/PilihanDropdown';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';

// SAKTI: Tidak ada yang tersimpan sebelum admin menekan Simpan. Data yang sudah ada di aplikasi tidak ditimpa
// kecuali admin mencentangnya, supaya perbaikan di Data SPA tidak hilang saat file yang sama diunggah lagi.
const OPSI_LOKASI = DAFTAR_KATEGORI.map((k) => ({ value: k, label: LOKASI[k] }));
const SARINGAN = [
  { value: 'periksa', label: 'Perlu dicek' }, { value: 'galat', label: 'Tidak bisa disimpan' }, { value: 'baru', label: 'Data baru' },
  { value: 'beda', label: 'Sudah ada, isinya beda' }, { value: 'sama', label: 'Sudah tersimpan' },
];
const STATUS = { galat: ['ui-badge-danger', 'Tidak bisa disimpan'], baru: ['ui-badge-success', 'Baru'], beda: ['ui-badge-warning', 'Isinya beda'], sama: ['ui-badge-neutral', 'Sudah tersimpan'] };
const BARIS_TAMPIL = 300;
const hariIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const geser = (tanggal, hari) => new Date(Date.parse(tanggal) + hari * 86400000).toISOString().slice(0, 10);
const tampilTanggal = (t) => (t ? t.split('-').reverse().join('/') : '-');

async function periksaKeServer(daftar) {
  const baris = daftar.flatMap((s) => s.baris.map((b) => ({ ...b, sheet: s.nama, data: { ...b.data, kategori: s.kategori } })));
  const tanggal = baris.map((b) => b.data.tanggal_bastk).filter((t) => t && t <= hariIni()).sort();
  if (!tanggal.length) return periksaImpor(baris, [], [], hariIni());
  // Satu tahun penuh, karena nomor BASTK harus unik per tahun
  const awal = `${geser(tanggal[0], -60).slice(0, 4)}-01-01`, akhir = `${tanggal.at(-1).slice(0, 4)}-12-31`;
  const [bastk, spa] = await Promise.all([
    ambilSemua(() => supabase.from('bastk_history').select('id, kategori, noSurat, tglSerah, jenisPembiayaan, noRangka, noMesin').gte('tglSerah', geser(tanggal[0], -60)).lte('tglSerah', geser(tanggal.at(-1), 60)).order('id')),
    ambilSemua(() => supabase.from('spa_penjualan').select('*').gte('tanggal_bastk', awal).lte('tanggal_bastk', akhir).order('id')),
  ]);
  return periksaImpor(baris, bastk, spa, hariIni());
}

export default function ImporPenjualanPage() {
  const [berkas, setBerkas] = useState(null); // { nama, daftar: [{ nama, kategori, baris, cadangan }] }
  const [hasil, setHasil] = useState([]);
  const [saringan, setSaringan] = useState('periksa');
  const [cari, setCari] = useState('');
  const [perbarui, setPerbarui] = useState(false);
  const [membaca, setMembaca] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pesan, setPesan] = useState(null);

  const periksa = async (nama, daftar) => {
    setMembaca(true);
    try {
      const h = await periksaKeServer(daftar);
      setBerkas({ nama, daftar }); setHasil(h); setPerbarui(false);
      setSaringan(h.some((x) => x.status === 'galat') ? 'galat' : h.some((x) => x.catatan.length) ? 'periksa' : 'baru');
    } catch {
      setPesan({ jenis: 'gagal', teks: navigator.onLine ? 'Data BASTK belum bisa dibaca dari server. Coba lagi sebentar.' : 'Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.' });
    }
    setMembaca(false);
  };

  const bacaBerkas = async (file) => {
    setMembaca(true); setPesan(null); setBerkas(null); setHasil([]); setCari('');
    let daftar;
    try { daftar = (await bacaExcel(file)).map(bacaSheetPenjualan).filter((s) => s?.baris.length); }
    catch { setMembaca(false); setPesan({ jenis: 'gagal', teks: 'File tidak bisa dibaca. Buka di Excel, simpan ulang sebagai .xlsx, lalu coba lagi.' }); return; }
    if (daftar.length) await periksa(file.name, daftar);
    else { setMembaca(false); setPesan({ jenis: 'gagal', teks: 'Data penjualan tidak ditemukan. Pilih file yang punya kolom No BASTK, Tanggal BASTK, Leasing, Pemohon, dan No. Rangka.' }); }
  };

  const ubahLokasi = (i, kategori) => periksa(berkas.nama, berkas.daftar.map((s, n) => (n === i ? { ...s, kategori } : s)));
  const banyak = (status) => hasil.filter((h) => h.status === status).length;
  const perluCek = hasil.filter((h) => h.catatan.length && h.status !== 'sama');
  const kirim = siapSimpan(hasil, perbarui);
  const tersaring = (saringan === 'periksa' ? perluCek : hasil.filter((h) => h.status === saringan)).filter((h) => cocokCari(cari, h.data.no_bastk, h.data.pemohon, h.data.nama_sales));

  const simpan = async () => {
    setIsSubmitting(true); setPesan(null);
    const { data, error } = await supabase.rpc('simpan_impor_spa', { p_data: kirim });
    setIsSubmitting(false);
    if (error || !data) {
      const berubah = error?.code === '23505' || error?.message?.includes('DATA_BERUBAH');
      setPesan({ jenis: 'gagal', teks: !navigator.onLine ? 'Tidak ada koneksi internet. Belum ada yang tersimpan.' : berubah ? 'Data SPA baru saja berubah di tempat lain, jadi belum ada yang tersimpan. Unggah filenya sekali lagi.' : 'Belum ada yang tersimpan. Coba simpan lagi.' });
      return;
    }
    simpanBulan(kirim.map((d) => d.tanggal_bastk).sort().at(-1).slice(0, 7));
    setBerkas(null); setHasil([]);
    setPesan({ jenis: 'sukses', teks: `${data.baru} transaksi baru tersimpan${data.diperbarui ? ` dan ${data.diperbarui} diperbarui` : ''}.` });
  };

  return (
    <div className="max-w-6xl mx-auto pb-12 space-y-6">
      <div className="ui-card p-5 md:p-7">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="ui-page-title">Impor Excel Penjualan</h2>
            <p className="ui-page-subtitle">Unggah file Data Penjualan, periksa, lalu simpan ke Data SPA</p>
          </div>
          <PilihBerkasExcel label="Unggah Excel" sibuk={membaca} onPilih={bacaBerkas} />
        </div>
        {pesan && (
          <div role="status" className={`mt-5 ${pesan.jenis === 'sukses' ? 'ui-alert-neutral' : 'ui-alert-danger'}`}>
            {pesan.jenis === 'sukses' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
            <span>{pesan.teks} {pesan.jenis === 'sukses' && <Link to="/penjualan/laporan" className="font-semibold text-stone-900 underline underline-offset-2">Buka Laporan Penjualan</Link>}</span>
          </div>
        )}
      </div>

      {!berkas && !membaca && (
        <div className="ui-card ui-empty"><FileSpreadsheet className="w-6 h-6 mx-auto mb-3 text-stone-400" /> Belum ada file. File yang sama boleh diunggah berulang kali, yang sudah tersimpan akan dilewati.</div>
      )}

      {berkas && (
        <>
          <div className="ui-card overflow-hidden">
            <div className="ui-card-header"><div>
              <h3 className="ui-card-title">Isi File</h3>
              <p className="mt-1 text-xs text-stone-500">{berkas.nama}. Belum ada yang tersimpan.</p>
            </div></div>
            {berkas.daftar.map((s, i) => (
              <div key={s.nama} className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4 border-b border-stone-200">
                <p className="text-sm sm:mr-auto"><span className="font-semibold text-stone-900">{s.nama}</span><span className="block text-xs text-stone-500">{s.baris.length} transaksi{s.cadangan > 0 && `, ${s.cadangan} nomor BASTK belum diisi`}</span></p>
                <span className="ui-filter-label">Lokasi</span>
                <PilihanDropdown ukuran="filter" value={s.kategori} onChange={(v) => ubahLokasi(i, v)} options={OPSI_LOKASI} placeholder="Pilih lokasi" className="w-full sm:w-44" />
              </div>
            ))}
            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 px-5 py-5">
              {[['Data baru', banyak('baru')], ['Perlu dicek', perluCek.length], ['Tidak bisa disimpan', banyak('galat')], ['Sudah tersimpan', banyak('sama') + banyak('beda')]].map(([label, n]) => (
                <div key={label}><dt className="text-[13px] text-stone-600">{label}</dt><dd className="mt-1 text-2xl font-semibold text-stone-900 tabular-nums">{formatRupiah(n)}</dd></div>
              ))}
            </dl>
          </div>

          <div className="ui-card overflow-hidden">
            <div className="ui-card-header">
              <h3 className="ui-card-title">Hasil Pemeriksaan</h3>
              <div className="flex flex-col sm:flex-row gap-2"><KolomCari value={cari} onChange={setCari} placeholder="Cari pemohon, BASTK, sales..." label="Cari hasil pemeriksaan" /><PilihanDropdown ukuran="filter" value={saringan} onChange={setSaringan} options={SARINGAN.map((s) => ({ ...s, label: `${s.label} (${s.value === 'periksa' ? perluCek.length : banyak(s.value)})` }))} placeholder="Tampilkan" className="w-full sm:w-60" /></div>
            </div>
            <div className="overflow-auto max-h-[560px] ui-scroll-thin">
              <table className="ui-table">
                <thead className="ui-thead"><tr><th className="ui-th">Baris Excel</th><th className="ui-th">No. BASTK</th><th className="ui-th">Tanggal</th><th className="ui-th">Pemohon</th><th className="ui-th">Sales</th><th className="ui-th">Status</th><th className="ui-th">Yang Perlu Dilihat</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {tersaring.length === 0 ? <tr><td colSpan={7} className="ui-empty">{cari.trim() ? 'Tidak ada yang cocok di kelompok ini.' : 'Tidak ada data di kelompok ini.'}</td></tr> : tersaring.slice(0, BARIS_TAMPIL).map((h) => {
                    const [kelas, teks] = STATUS[h.status];
                    const isi = [...h.galat, ...h.catatan, ...h.beda.map((b) => `${b.kolom}: ${b.lama} di aplikasi, ${b.baru} di Excel`)];
                    return (
                      <tr key={`${h.sheet}-${h.nomorBaris}`} className="ui-tr">
                        <td className="ui-td whitespace-nowrap"><span className="tabular-nums">{h.nomorBaris}</span><span className="block text-xs text-stone-500">{LOKASI[h.data.kategori]}</span></td>
                        <td className="ui-td ui-docno whitespace-nowrap">{h.data.no_bastk || '-'}</td>
                        <td className="ui-td whitespace-nowrap">{tampilTanggal(h.data.tanggal_bastk)}</td>
                        <td className="ui-td font-semibold text-stone-900">{h.data.pemohon || '-'}</td>
                        <td className="ui-td">{h.data.nama_sales || '-'}</td>
                        <td className="ui-td whitespace-nowrap"><span className={kelas}>{teks}</span></td>
                        <td className="ui-td min-w-72">{isi.length ? isi.map((x) => <span key={x} className="block">{x}</span>) : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {tersaring.length > BARIS_TAMPIL && <p className="px-5 py-3 border-t border-stone-200 text-xs text-stone-500">Menampilkan {BARIS_TAMPIL} dari {formatRupiah(tersaring.length)} baris. Semua baris tetap ikut disimpan.</p>}
            <div className="px-5 py-4 border-t border-stone-200 space-y-4">
              {banyak('beda') > 0 && (
                <label className="flex items-start gap-2.5 text-sm text-stone-700 cursor-pointer">
                  <input type="checkbox" checked={perbarui} onChange={(e) => setPerbarui(e.target.checked)} className="mt-0.5 w-4 h-4 accent-stone-900" />
                  <span>Ganti {banyak('beda')} data yang sudah ada dengan isi Excel. Bila tidak dicentang, isi di aplikasi tetap dipakai.</span>
                </label>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3">
                {perluCek.length > 0 && <p className="text-sm text-stone-600 sm:mr-auto">Data yang perlu dicek tetap disimpan sesuai Excel. Perbaiki nanti di Data SPA.</p>}
                <button type="button" onClick={() => { setBerkas(null); setHasil([]); }} className="ui-btn-secondary">Batal</button>
                <button type="button" disabled={isSubmitting || membaca || kirim.length === 0} onClick={simpan} className="ui-btn-primary">{isSubmitting ? 'Menyimpan...' : `Simpan ${formatRupiah(kirim.length)} Transaksi`}</button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
