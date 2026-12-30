import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Fingerprint, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ambilSemua, bulanTersimpan, labelBulan, labelTanggal, muatKaryawan, opsiKaryawan, pesanGagal, simpanBulan } from '../lib/payroll';
import { bacaExcel } from '../lib/bacaExcel';
import { MESIN, bacaLaporanMesin, daftarTanggal } from '../lib/absensi';
import PilihBerkasExcel from '../components/PilihBerkasExcel';
import PilihBulan from '../components/PilihBulan';
import PilihanDropdown from '../components/PilihanDropdown';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';

// SAKTI: Nomor ID di mesin Pos dan Induk bisa sama padahal orangnya beda, jadi pasangannya selalu per mesin.
const LEWATI = 'LEWATI';
const kunciId = (mesin, id) => `${mesin}-${id}`;
// Juga mengenali "StandardReportPOS.xls": kata huruf besar yang menempel di belakang huruf kecil
const tebakMesin = (nama) => MESIN.find((m) => new RegExp(`\\b${m.value}\\b`, 'i').test(nama.replace(/_/g, ' ')) || new RegExp(`[a-z]${m.value}(?![A-Za-z])`).test(nama))?.value || '';

export default function AbsensiPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const [karyawan, setKaryawan] = useState([]);
  const [pasangan, setPasangan] = useState([]);
  const [hariIsi, setHariIsi] = useState({}); // { 'POS-1': jumlah hari }
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const [pesan, setPesan] = useState(null);
  const [membaca, setMembaca] = useState(false);
  const [laporan, setLaporan] = useState(null); // { berkas, daftar: [{ sheet, mesin, mulai, selesai, orang }] }
  const [pilihan, setPilihan] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cari, setCari] = useState('');
  const [cariId, setCariId] = useState(''); // di daftar pasangan file yang baru diunggah

  const kartuLaporan = useRef(null);

  const muatData = useCallback(async (masihDipakai = () => true) => {
    setIsLoading(true);
    const tgl = daftarTanggal(bulan);
    try {
      const [k, m, j] = await Promise.all([
        muatKaryawan(),
        ambilSemua(() => supabase.from('absensi_mesin').select('mesin, id_mesin, nama_mesin, karyawan_id').order('mesin').order('id_mesin')),
        ambilSemua(() => supabase.from('absensi_jam').select('mesin, id_mesin, tanggal').gte('tanggal', tgl[0]).lte('tanggal', tgl.at(-1)).order('tanggal').order('mesin').order('id_mesin')),
      ]);
      if (!masihDipakai()) return; // bulan sudah diganti sebelum jawaban datang
      const n = {};
      j.forEach((r) => { const x = kunciId(r.mesin, r.id_mesin); n[x] = (n[x] || 0) + 1; });
      setKaryawan(k); setPasangan(m); setHariIsi(n); setGagal(false);
    } catch { if (!masihDipakai()) return; setGagal(true); }
    setIsLoading(false);
  }, [bulan]);

  useEffect(() => {
    let aktif = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat ulang saat bulan diganti
    muatData(() => aktif);
    return () => { aktif = false; };
  }, [muatData]);

  // SAKTI: Tombol Simpan Absen harus langsung terlihat setelah file dipilih. Dulu ada di bawah daftar panjang dan admin mengira unggahannya sudah tersimpan.
  useEffect(() => { if (laporan?.berkas) kartuLaporan.current?.scrollIntoView({ block: 'start' }); }, [laporan?.berkas]);

  const bacaBerkas = async (file) => {
    setMembaca(true); setPesan(null); setLaporan(null); setPilihan({}); setCariId('');
    try {
      const daftar = (await bacaExcel(file)).map((s) => ({ sheet: s.nama, mesin: tebakMesin(s.nama) || tebakMesin(file.name), ...bacaLaporanMesin(s.tampil) })).filter((l) => l.orang);
      if (daftar.length) setLaporan({ berkas: file.name, daftar });
      else setPesan({ jenis: 'gagal', teks: 'Laporan absen tidak ditemukan di file ini. Pilih file "Lap. Detail Absensi" yang diunduh dari mesin sidik jari.' });
    } catch {
      setPesan({ jenis: 'gagal', teks: 'File tidak bisa dibaca. Unduh ulang dari mesin sidik jari, lalu coba lagi.' });
    }
    setMembaca(false);
  };

  // Urutan: pilihan admin sekarang → pasangan yang sudah tersimpan → saran bila tepat satu karyawan punya kata yang persis sama
  const pilihanUntuk = (mesin, o) => {
    const k = kunciId(mesin, o.id);
    if (pilihan[k] !== undefined) return { nilai: pilihan[k] };
    const lama = pasangan.find((p) => p.mesin === mesin && p.id_mesin === o.id);
    if (lama) return { nilai: lama.karyawan_id || LEWATI, tersimpan: true, gantiNama: lama.nama_mesin !== o.nama ? lama.nama_mesin : '' };
    const cocok = karyawan.filter((c) => o.nama && c.nama.toUpperCase().split(/\s+/).includes(o.nama.toUpperCase()));
    return cocok.length === 1 ? { nilai: cocok[0].id, saran: true } : { nilai: '' };
  };
  const ubahMesin = (i, mesin) => setLaporan((p) => ({ ...p, daftar: p.daftar.map((l, n) => (n === i ? { ...l, mesin } : l)) }));

  const daftar = laporan?.daftar || [];
  const belumMesin = daftar.some((l) => !l.mesin);
  const mesinKembar = new Set(daftar.map((l) => l.mesin)).size !== daftar.length;
  const belumPilih = daftar.flatMap((l) => l.orang.filter((o) => !pilihanUntuk(l.mesin, o).nilai).map((o) => o.nama || `ID ${o.id}`));
  const sebutBelum = `${belumPilih.slice(0, 3).join(', ')}${belumPilih.length > 3 ? `, dan ${belumPilih.length - 3} lainnya` : ''}`;
  // Nomor yang belum pernah dipasangkan di atas. Urutannya tidak ikut pilihan yang sedang diisi, supaya baris tidak meloncat.
  const urutOrang = (l) => { const baru = (o) => !pasangan.some((p) => p.mesin === l.mesin && p.id_mesin === o.id); return [...l.orang.filter(baru), ...l.orang.filter((o) => !baru(o))]; };

  const simpan = async () => {
    setIsSubmitting(true); setPesan(null);
    const tersimpan = [];
    for (const l of daftar) {
      const { error } = await supabase.rpc('simpan_absensi', {
        p_mesin: l.mesin, p_mulai: l.mulai, p_selesai: l.selesai,
        p_data: l.orang.map((o) => { const { nilai } = pilihanUntuk(l.mesin, o); return { id: o.id, nama: o.nama, karyawan_id: nilai === LEWATI ? null : nilai, hari: o.hari }; }),
      });
      if (error) {
        setIsSubmitting(false);
        setPesan({ jenis: 'gagal', teks: `${tersimpan.length ? `${tersimpan.join(' dan ')} sudah tersimpan, tetapi ` : ''}${l.sheet} belum tersimpan. ${pesanGagal(error, 'Coba simpan lagi.')}` });
        return;
      }
      tersimpan.push(l.sheet);
    }
    const bulanFile = daftar[0].mulai.slice(0, 7);
    setIsSubmitting(false); setLaporan(null); setPilihan({});
    setPesan({ jenis: 'sukses', teks: `Absen ${tersimpan.join(' dan ')} tersimpan.`, lanjut: true });
    simpanBulan(bulanFile);
    if (bulanFile === bulan) muatData(); else setBulan(bulanFile);
  };

  const gantiPasangan = async (p, nilai) => {
    const karyawan_id = nilai === LEWATI ? null : nilai;
    const { data, error } = await supabase.from('absensi_mesin').update({ karyawan_id }).eq('mesin', p.mesin).eq('id_mesin', p.id_mesin).select('id_mesin');
    if (error || !data?.length) { setPesan({ jenis: 'gagal', teks: pesanGagal(error, 'Pasangan belum berubah. Coba lagi.') }); return; }
    setPasangan((s) => s.map((x) => (x.mesin === p.mesin && x.id_mesin === p.id_mesin ? { ...x, karyawan_id } : x)));
    setPesan({ jenis: 'sukses', teks: `ID ${p.id_mesin} (${p.nama_mesin}) di ${MESIN.find((m) => m.value === p.mesin).label} sekarang ${karyawan_id ? `milik ${karyawan.find((k) => k.id === karyawan_id)?.nama}` : 'dilewati'}.` });
  };

  const namaKaryawan = (id) => (id && id !== LEWATI ? karyawan.find((k) => k.id === id)?.nama : 'Dilewati');
  const tampil = pasangan.filter((p) => cocokCari(cari, p.id_mesin, p.nama_mesin, namaKaryawan(p.karyawan_id)));
  const opsiPasangan = [{ value: LEWATI, label: 'Lewati nomor ini' }, ...opsiKaryawan(karyawan)];

  return (
    <div className="max-w-6xl mx-auto pb-12 space-y-6">
      <div className="ui-card p-5 md:p-7">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="ui-page-title">Absensi Sidik Jari</h2>
            <p className="ui-page-subtitle">Unggah file absen yang diunduh dari mesin Induk dan Pos</p>
          </div>
          <PilihBerkasExcel label="Unggah File Absen" sibuk={membaca || isLoading} onPilih={bacaBerkas} />
        </div>
        {!isLoading && !gagal && karyawan.length === 0 && <div className="ui-alert-neutral mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>Isi dulu karyawannya di <Link to="/payroll/master" className="font-semibold text-stone-900 underline underline-offset-2">Master Gaji</Link>, supaya nomor ID mesin bisa dipasangkan.</span></div>}
        {pesan && (
          <div role="status" className={`mt-5 ${pesan.jenis === 'sukses' ? 'ui-alert-neutral' : 'ui-alert-danger'}`}>
            {pesan.jenis === 'sukses' ? <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
            <span>{pesan.teks} {pesan.lanjut && <Link to="/payroll/rekap" className="font-semibold text-stone-900 underline underline-offset-2">Buka Rekap Absen</Link>}</span>
          </div>
        )}
      </div>

      {laporan && (
        <div ref={kartuLaporan} className="ui-card overflow-hidden">
          <div className="ui-card-header"><div>
            <h3 className="ui-card-title">Pasangkan Nomor ID ke Karyawan</h3>
            <p className="mt-1 text-xs text-stone-500">{laporan.berkas}. Belum tersimpan sampai Anda menekan Simpan Absen.</p>
          </div><KolomCari value={cariId} onChange={setCariId} placeholder="Cari nama / ID mesin..." label="Cari nomor ID" /></div>
          {daftar.map((l, i) => (
            <div key={l.sheet} className="border-b border-stone-200">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 px-5 py-4">
                <p className="text-sm sm:mr-auto"><span className="font-semibold text-stone-900">{l.sheet}</span><span className="block text-xs text-stone-500">{labelTanggal(l.mulai)} sampai {labelTanggal(l.selesai)} {l.selesai.slice(0, 4)}, {l.orang.length} nomor ID</span></p>
                <span className="ui-filter-label">File ini dari</span>
                <PilihanDropdown ukuran="filter" value={l.mesin} onChange={(v) => ubahMesin(i, v)} options={MESIN} placeholder="Pilih mesin" className="w-full sm:w-44" />
              </div>
              <div className="overflow-auto max-h-56 sm:max-h-80 ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead"><tr><th className="ui-th">ID</th><th className="ui-th">Nama di Mesin</th><th className="ui-th text-right">Hari Terisi</th><th className="ui-th">Karyawan</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {urutOrang(l).filter((o) => cocokCari(cariId, o.id, o.nama)).map((o) => {
                      const p = pilihanUntuk(l.mesin, o);
                      return (
                        <tr key={o.id} className="ui-tr">
                          <td className="ui-td ui-docno">{o.id}</td>
                          <td className="ui-td font-semibold text-stone-900">{o.nama || '-'}</td>
                          <td className="ui-td text-right tabular-nums">{Object.keys(o.hari).length}</td>
                          <td className="ui-td min-w-64">
                            <PilihanDropdown ukuran="filter" label={`Karyawan untuk ID ${o.id} ${o.nama}`} value={p.nilai} onChange={(v) => setPilihan((s) => ({ ...s, [kunciId(l.mesin, o.id)]: v }))} options={opsiPasangan} placeholder="Pilih karyawan" salah={!p.nilai} />
                            {p.saran && <span className="block mt-1 text-xs text-amber-800">Saran dari nama, periksa dulu</span>}
                            {p.gantiNama && <span className="block mt-1 text-xs text-red-800">Dulu ID ini bernama {p.gantiNama}, periksa orangnya</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-end gap-3">
            {(belumMesin || mesinKembar || belumPilih.length > 0) && <p role="alert" className="text-sm text-red-800 sm:mr-auto">{belumMesin ? 'Pilih dulu file ini dari mesin mana.' : mesinKembar ? 'Dua laporan tidak boleh dari mesin yang sama.' : `Belum dipasangkan: ${sebutBelum}. Pilih orangnya atau Lewati nomor ini.`}</p>}
            <button type="button" onClick={() => { setLaporan(null); setPilihan({}); }} className="ui-btn-secondary">Batal</button>
            <button type="button" disabled={isSubmitting || belumMesin || mesinKembar || belumPilih.length > 0} onClick={simpan} className="ui-btn-primary">{isSubmitting ? 'Menyimpan...' : 'Simpan Absen'}</button>
          </div>
        </div>
      )}

      {!laporan && (
        <div className="ui-card overflow-hidden">
          <div className="ui-card-header">
            <h3 className="ui-card-title"><Fingerprint className="w-4 h-4 text-stone-500" /> Absen Tersimpan</h3>
            <div className="flex flex-col sm:flex-row sm:items-center gap-2"><KolomCari value={cari} onChange={setCari} placeholder="Cari nama / ID mesin..." label="Cari absen tersimpan" /><PilihBulan bulan={bulan} onChange={setBulan} /></div>
          </div>
          {!isLoading && !gagal && pasangan.length > 0 && Object.keys(hariIsi).length === 0 && (
            <div className="p-5 border-b border-stone-200"><div role="status" className="ui-alert-danger"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>Absen {labelBulan(bulan)} belum tersimpan. Daftar di bawah baru pasangan namanya. Unggah file absen, lalu tekan Simpan Absen.</span></div></div>
          )}
          <div className="overflow-auto max-h-[640px] ui-scroll-thin">
            <table className="ui-table">
              <thead className="ui-thead"><tr><th className="ui-th">Mesin</th><th className="ui-th">ID</th><th className="ui-th">Nama di Mesin</th><th className="ui-th text-right">Hari Terisi</th><th className="ui-th">Karyawan</th></tr></thead>
              <tbody className="divide-y divide-stone-100">
                {isLoading && pasangan.length === 0 ? (
                  <tr><td colSpan={5} className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</td></tr>
                ) : gagal ? (
                  <tr><td colSpan={5} className="ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.</td></tr>
                ) : pasangan.length === 0 ? (
                  <tr><td colSpan={5} className="ui-empty">Belum ada absen. Unggah file dari mesin sidik jari di atas.</td></tr>
                ) : tampil.length === 0 ? (
                  <tr><td colSpan={5} className="ui-empty">Tidak ada nama yang cocok.</td></tr>
                ) : tampil.map((p) => (
                  <tr key={kunciId(p.mesin, p.id_mesin)} className="ui-tr">
                    <td className="ui-td">{MESIN.find((m) => m.value === p.mesin).label}</td>
                    <td className="ui-td ui-docno">{p.id_mesin}</td>
                    <td className="ui-td font-semibold text-stone-900">{p.nama_mesin || '-'}</td>
                    <td className="ui-td text-right tabular-nums">{hariIsi[kunciId(p.mesin, p.id_mesin)] || <span className="text-stone-500">Belum ada</span>}</td>
                    <td className="ui-td min-w-64"><PilihanDropdown ukuran="filter" label={`Karyawan untuk ${p.mesin} ID ${p.id_mesin}`} value={p.karyawan_id || LEWATI} onChange={(v) => gantiPasangan(p, v)} options={opsiPasangan} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
