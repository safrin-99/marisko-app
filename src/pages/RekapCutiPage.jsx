import React, { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { CalendarRange, ChevronLeft, ChevronRight, Edit, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { ambilSemua, bulanTersimpan, muatAbsen, pesanGagal, useMuat } from '../lib/payroll';
import { hitungCutiSetahun } from '../lib/absensi';
import { JATAH_CUTI, sisaCuti } from '../lib/gaji';
import Modal from '../components/Modal';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';

// SAKTI: Cuti dihitung dari kode C di Rekap Absen dan cuti tahunan yang disetujui, tidak disimpan dua kali.
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

async function muatHalaman(tahun) {
  const [absen, atur] = await Promise.all([
    muatAbsen(`${tahun}-01-01`, `${tahun}-12-31`),
    ambilSemua(() => supabase.from('payroll_cuti').select('karyawan_id, jatah, dipakai_lain, keterangan').eq('tahun', tahun).order('karyawan_id')),
  ]);
  const khusus = Object.fromEntries(atur.map((a) => [a.karyawan_id, a]));
  const orang = absen.orang.filter((o) => o.aktif);
  const cuti = hitungCutiSetahun(absen, tahun, orang);
  return {
    cutiTanpaOrang: absen.cutiTanpaOrang,
    baris: orang.map((o) => {
      // Di rekap Excel hanya karyawan tetap yang punya jatah; kontrak mulai dari 0 dan bisa diubah per orang
      const { jatah, dipakai_lain, keterangan } = khusus[o.id] || { jatah: o.status_kerja === 'TETAP' ? JATAH_CUTI : 0, dipakai_lain: 0, keterangan: '' };
      const dipakai = cuti[o.id].reduce((t, n) => t + n, 0) + dipakai_lain;
      return { ...o, perBulan: cuti[o.id], jatah, dipakai_lain, keterangan, dipakai, ...sisaCuti({ jatah, dipakai, gaji: o.gaji }) };
    }),
  };
}

export default function RekapCutiPage() {
  const [tahun, setTahun] = useState(() => Number(bulanTersimpan().slice(0, 4)));
  const { data, isLoading, gagal, muatUlang } = useMuat(muatHalaman, tahun);
  const [cari, setCari] = useState('');
  const [form, setForm] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const tutup = useCallback(() => setForm(null), []);

  const simpan = async () => {
    setIsSubmitting(true);
    const { data: hasil, error } = await supabase.from('payroll_cuti').upsert([{ tahun, karyawan_id: form.id, jatah: form.jatah, dipakai_lain: form.dipakai_lain, keterangan: form.keterangan.trim() }]).select('karyawan_id');
    setIsSubmitting(false);
    if (error || !hasil?.length) { setForm({ ...form, pesan: pesanGagal(error, 'Jatah cuti belum tersimpan. Coba lagi.') }); return; }
    setForm(null);
    muatUlang();
  };

  const tampil = (data?.baris || []).filter((b) => cocokCari(cari, b.nama, b.jabatan));
  const total = data ? data.baris.reduce((t, b) => t + b.dibayar, 0) : 0;
  const pilihTahun = (
    <div className="flex items-center gap-1.5 shrink-0">
      <button type="button" aria-label="Tahun sebelumnya" onClick={() => setTahun(tahun - 1)} className="ui-btn-icon"><ChevronLeft className="w-4 h-4" /></button>
      <span aria-live="polite" className="min-w-16 text-center text-sm font-semibold text-stone-900">{tahun}</span>
      <button type="button" aria-label="Tahun berikutnya" onClick={() => setTahun(tahun + 1)} className="ui-btn-icon"><ChevronRight className="w-4 h-4" /></button>
    </div>
  );

  return (
    <>
      {form && (
        <Modal judul={form.nama} keterangan={`Cuti tahun ${tahun}`} onTutup={tutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={form.pesan}>
          <div><label htmlFor="cuti-jatah" className="ui-label">Jatah Setahun (Hari)</label><input id="cuti-jatah" inputMode="numeric" autoFocus value={form.jatah} onChange={(e) => setForm({ ...form, jatah: Math.min(parseNumber(e.target.value), 366) })} className="ui-input-number" /></div>
          <div><label htmlFor="cuti-lain" className="ui-label">Sudah Dipakai di Luar Aplikasi (Hari)</label><input id="cuti-lain" inputMode="numeric" value={form.dipakai_lain} onChange={(e) => setForm({ ...form, dipakai_lain: Math.min(parseNumber(e.target.value), 366) })} className="ui-input-number" /><p className="mt-1.5 text-xs text-stone-500">Untuk cuti di bulan yang absennya tidak diunggah ke aplikasi.</p></div>
          <div><label htmlFor="cuti-keterangan" className="ui-label">Keterangan (Opsional)</label><input id="cuti-keterangan" value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} autoComplete="off" className="ui-input" /></div>
        </Modal>
      )}
      <div className="max-w-7xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Rekap Cuti" keterangan="Cuti yang dipakai dan sisa jatah setiap karyawan setahun" pilihan={pilihTahun} isLoading={isLoading} onSegarkan={muatUlang}>
          {data?.cutiTanpaOrang.length > 0 && <div className="ui-alert-danger mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span>Cuti yang disetujui atas nama {data.cutiTanpaOrang.join(', ')} belum dihitung, karena namanya tidak sama dengan <Link to="/karyawan" className="font-semibold underline underline-offset-2">Data Karyawan</Link>.</span></div>}
        </KepalaPayroll>

        {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : data.baris.length === 0 ? (
          <div className="ui-card ui-empty">Belum ada karyawan aktif. Isi gajinya di <Link to="/payroll/master" className="font-semibold text-stone-900 underline underline-offset-2">Master Gaji</Link>.</div>
        ) : (
          <div className="ui-card overflow-hidden">
            <div className="ui-card-header"><div>
              <h3 className="ui-card-title"><CalendarRange className="w-4 h-4 text-stone-500" /> Cuti {tahun} <span className="font-normal text-stone-500 tabular-nums">({tampil.length} orang)</span></h3>
              <p className="mt-1 text-xs text-stone-500">Nilai sisa cuti = gaji pokok dibagi 30, dikali sisa hari. Tidak masuk ke gaji otomatis; bila dibayar, isi di Penerimaan Lain-lain.</p>
            </div><KolomCari value={cari} onChange={setCari} placeholder="Cari nama / jabatan..." label="Cari karyawan" /></div>
            <div className="overflow-auto max-h-[70vh] ui-scroll-thin">
              <table className="ui-table">
                <thead className="ui-thead !z-20"><tr><th className="ui-th sticky left-0 z-10 bg-stone-50">Nama</th>{BULAN.map((b) => <th key={b} className="ui-th px-2 text-right">{b}</th>)}<th className="ui-th px-3 text-right">Lainnya</th><th className="ui-th px-3 text-right">Dipakai</th><th className="ui-th px-3 text-right">Jatah</th><th className="ui-th px-3 text-right">Sisa</th><th className="ui-th text-right">Nilai Sisa</th><th className="ui-th text-right">Aksi</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {tampil.length === 0 && <tr><td colSpan={19} className="ui-empty">Tidak ada karyawan yang cocok.</td></tr>}
                  {tampil.map((b) => (
                    <tr key={b.id} className="ui-tr group">
                      <td className="ui-td sticky left-0 z-10 bg-white group-hover:bg-stone-50 min-w-40 max-w-40 sm:min-w-48 sm:max-w-48 font-semibold text-stone-900 shadow-[inset_-1px_0_0_var(--color-stone-200)]">{b.nama}{b.keterangan && <span className="block text-xs font-normal text-stone-500">{b.keterangan}</span>}</td>
                      {[...b.perBulan, b.dipakai_lain].map((n, i) => <td key={i} className={`ui-td text-right tabular-nums ${i === 12 ? 'px-3' : 'px-2'} ${n ? 'text-stone-900' : 'text-stone-400'}`}>{n}</td>)}
                      <td className="ui-td px-3 text-right tabular-nums font-semibold text-stone-900">{b.dipakai}</td>
                      <td className="ui-td px-3 text-right tabular-nums">{b.jatah}</td>
                      <td className={`ui-td px-3 text-right tabular-nums font-semibold ${b.sisa < 0 ? 'text-red-700' : 'text-stone-900'}`}>{b.sisa}</td>
                      <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(b.dibayar)}</td>
                      <td className="ui-td text-right"><button type="button" aria-label={`Atur cuti ${b.nama}`} onClick={() => setForm({ id: b.id, nama: b.nama, jatah: b.jatah, dipakai_lain: b.dipakai_lain, keterangan: b.keterangan })} className="ui-action"><Edit className="w-3.5 h-3.5" /> Atur</button></td>
                    </tr>
                  ))}
                </tbody>
                {!cari.trim() && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold"><td className="ui-td" colSpan={17}>Total nilai sisa cuti</td><td className="ui-td text-right font-mono tabular-nums">{formatRupiah(total)}</td><td></td></tr></tfoot>}
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
