import React, { useMemo, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { RefreshCw, Trophy } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../lib/angka';
import { DIMENSI, judulKata, kelompokkan } from '../lib/dasbor';
import { hariIni } from '../lib/karyawan';
import { labelBulan, labelTanggal, useMuat } from '../lib/payroll';
import { bulanBerjalan } from '../lib/periode';
import { DaftarUrut, Kartu, Saklar } from '../components/dasbor/Bagian';
import Hitung from '../components/dasbor/Hitung';
import { persen, useTumbuh } from '../components/dasbor/alat';
import { KeadaanMuat } from '../components/KepalaPayroll';
import PilihBulan from '../components/PilihBulan';

// SAKTI: Penjualan milik akun yang login, disaring database (penjualan_saya di SQL 32). Peringkat hanya berisi panggilan dan
// jumlah unit: 5 teratas dan posisi sendiri, tanpa insentif dan tanpa daftar yang terbawah.
async function muatSaya(bulan) {
  const { data, error } = await supabase.rpc('penjualan_saya', { p_bulan: `${bulan}-01` });
  if (error) throw error;
  return data;
}

const RINCIAN = [
  { kunci: 'leasing', judul: 'Per Leasing', sebut: (k) => k },
  { kunci: 'motor', judul: 'Per Motor', sebut: (k) => k },
  { kunci: 'kecamatan', judul: 'Per Kecamatan', sebut: judulKata },
];

function Utama({ unit, target, D, bulan }) {
  const tumbuh = useTumbuh(), capai = persen(unit, target), posisi = D.saya?.posisi;
  return (
    <section className="rounded-3xl bg-stone-900 text-white p-6 sm:p-8 grid sm:grid-cols-[1fr_auto] gap-6">
      <div className="min-w-0">
        <p className="text-sm font-medium text-stone-300">Penjualan Anda, {labelBulan(bulan)}</p>
        <p className="mt-2 flex items-baseline gap-2.5"><span className="text-6xl font-extrabold tracking-[-0.04em] tabular-nums"><Hitung nilai={unit} /></span><span className="text-lg font-semibold text-stone-300">unit</span></p>
        {target > 0 && (
          <div className="mt-5">
            <p className="flex items-baseline justify-between gap-3 text-sm"><span className="text-stone-300">Target {formatRupiah(target)} unit</span><b className="tabular-nums"><Hitung nilai={capai} />%</b></p>
            <span aria-hidden="true" className="block mt-2 h-2.5 rounded-full bg-white/12 overflow-hidden"><span className="block h-full rounded-full bg-brand transition-[width] duration-1000 ease-out motion-reduce:transition-none" style={{ width: tumbuh ? `${Math.min(100, capai)}%` : 0 }}></span></span>
            <p className="mt-2.5 text-sm font-semibold">{unit >= target ? 'Target tercapai' : `Kurang ${formatRupiah(target - unit)} unit lagi`}</p>
          </div>
        )}
        <p className="mt-3 text-[13px] text-stone-400">Dihitung dari {labelTanggal(D.dari)} sampai {labelTanggal(D.sampai)}</p>
      </div>
      {posisi && unit > 0 && (
        <div className="sm:w-44 rounded-2xl bg-white/8 px-5 py-4 flex sm:flex-col items-center justify-center gap-x-4 gap-y-1 sm:text-center">
          <Trophy aria-hidden="true" className={`w-7 h-7 flex-shrink-0 ${posisi <= 3 ? 'text-brand' : 'text-stone-400'}`} />
          <div><p className="text-[13px] text-stone-300">Peringkat</p><p className="text-3xl font-extrabold tabular-nums">{posisi}<span className="text-base font-semibold text-stone-400"> dari {D.saya.dari}</span></p></div>
        </div>
      )}
    </section>
  );
}

function Peringkat({ D }) {
  const { teratas, saya } = D, puncak = teratas[0]?.unit || 0;
  const kalimat = !saya || !puncak ? '' : saya.atas === null ? 'Anda yang terbaik saat ini. Pertahankan.' : `Selisih Anda dengan posisi di atas ${saya.atas - saya.unit} unit, dan dengan peringkat pertama ${puncak - saya.unit} unit.`;
  return (
    <Kartu judul={D.bagian === 'CS' ? 'Counter Sales Terbaik' : 'Marketing Terbaik'} keterangan="Lima penjualan terbanyak bulan ini">
      {teratas.length === 0 ? <p className="px-2 py-8 text-center text-sm text-stone-500">Belum ada penjualan bulan ini. Jadilah yang pertama.</p> : (
        <ol className="space-y-1">
          {teratas.map((t) => (
            <li key={t.nama} className={`flex items-center gap-3 px-2.5 py-2.5 rounded-xl ${t.saya ? 'bg-brand/15' : ''}`}>
              <span className={`w-8 h-8 flex-shrink-0 rounded-full flex items-center justify-center text-sm font-extrabold tabular-nums ${t.posisi === 1 ? 'bg-brand text-brand-fg' : 'bg-stone-100 text-stone-700'}`}>{t.posisi}</span>
              <span className="flex-1 min-w-0 truncate text-sm font-semibold text-stone-900">{judulKata(t.nama)}{t.saya && <span className="font-normal text-stone-600"> (Anda)</span>}</span>
              <span className="text-sm tabular-nums"><b className="text-stone-900">{t.unit}</b> <span className="text-stone-500">unit</span></span>
            </li>
          ))}
        </ol>
      )}
      {kalimat && <p className="mt-3 mx-2 pt-3 border-t border-stone-100 text-sm text-stone-700">{kalimat}</p>}
    </Kartu>
  );
}

export default function PenjualanSayaPage() {
  const { state } = useLocation();
  const [bulan, setBulan] = useState(() => bulanBerjalan(hariIni()));
  const [jenis, setJenis] = useState('leasing');
  const { data: D, isLoading, gagal, muatUlang } = useMuat(muatSaya, bulan);
  const unit = useMemo(() => (D?.baris || []).reduce((t, r) => t + r.unit, 0), [D]);
  const rinci = RINCIAN.find((r) => r.kunci === jenis);

  // Akun bersama (mis. untuk Print Station) tidak mewakili satu orang, jadi berandanya tetap Kirim Berkas
  if (D && !D.terhubung && state?.beranda) return <Navigate to="/print/kirim" replace />;

  return (
    <div className="max-w-5xl mx-auto pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div><h2 className="ui-page-title">Penjualan Saya</h2><p className="ui-page-subtitle">Pencapaian dan peringkat Anda</p></div>
        <div className="flex items-center gap-2"><PilihBulan bulan={bulan} onChange={setBulan} /><button type="button" onClick={() => muatUlang()} disabled={isLoading} aria-label="Segarkan Data" className="ui-btn-icon"><RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} /></button></div>
      </div>
      {!D || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : !D.terhubung ? (
        <div className="ui-card ui-empty">Akun ini belum dihubungkan ke nama karyawan. Hubungi admin, atau buka <Link to="/print/kirim" className="font-semibold text-stone-900 underline underline-offset-2">Kirim Berkas</Link>.</div>
      ) : (
        <>
          <Utama unit={unit} target={D.target} D={D} bulan={bulan} />
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <Kartu judul="Rincian Penjualan" kanan={<Saklar label="Rincian penjualan" nilai={jenis} onChange={setJenis} pilihan={RINCIAN.map((r) => ({ value: r.kunci, label: r.judul.replace('Per ', '') }))} />}>
              <DaftarUrut key={jenis} total={unit} kosong="Belum ada penjualan bulan ini." baris={kelompokkan(D.baris, DIMENSI[jenis]).map((x) => ({ kunci: x.kunci, nama: rinci.sebut(x.kunci) || 'Belum diisi', unit: x.unit }))} />
            </Kartu>
            {D.saya && <Peringkat D={D} />}
          </div>
        </>
      )}
    </div>
  );
}
