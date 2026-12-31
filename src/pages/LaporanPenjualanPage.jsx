import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, BarChart3, Edit, Target } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { daftarTanggal } from '../lib/absensi';
import { ambilSemua, bulanTersimpan, labelBulan, labelTanggal, muatKaryawan, muatTarget, pesanGagal, useMuat } from '../lib/payroll';
import { DAFTAR_KATEGORI } from '../lib/pilihanBastk';
import { BAGIAN, LOKASI, LEASING_SINGKAT, hitungLaporan, isianTarget, susunTarget } from '../lib/penjualan';
import { useLeasing } from '../lib/leasing';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import AturSales from '../components/AturSales';
import TombolEksporSpa from '../components/TombolEksporSpa';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';

// SAKTI: Semua angka dihitung dari Data SPA saat halaman dibuka, tidak disimpan. Jadi laporan selalu sama dengan datanya.
async function muatLaporan(bulan) {
  const tgl = daftarTanggal(bulan), awal = tgl[0], akhir = tgl.at(-1);
  const [baris, bastk, sales, target, karyawan] = await Promise.all([
    ambilSemua(() => supabase.from('spa_penjualan').select('id, bastk_id, kategori, tanggal_bastk, leasing, unit, jenis_motor, kecamatan, otr, nama_sales').gte('tanggal_bastk', awal).lte('tanggal_bastk', akhir).order('id')),
    ambilSemua(() => supabase.from('bastk_history').select('id, noSurat, kategori, spa:spa_penjualan(id)').gte('tglSerah', awal).lte('tglSerah', akhir).order('id')),
    ambilSemua(() => supabase.from('penjualan_sales').select('nama, karyawan_id, bagian, target, masa_kerja').order('nama')),
    muatTarget(bulan),
    muatKaryawan(),
  ]);
  return {
    bulan, karyawan, sales,
    laporan: hitungLaporan({ bulan, baris, sales, target }),
    target, targetDari: target[0]?.bulan.slice(0, 7) || '',
    belumSpa: bastk.filter((b) => ![b.spa].flat().some(Boolean)).map((b) => ({ id: b.id, nomor: b.noSurat, lokasi: LOKASI[b.kategori] || b.kategori })),
  };
}

const ISIAN_TARGET = [['total', 'Total dealer dan semua Pos'], ['buol', 'Pos Buol'], ['lakea', 'Pos Lakea'], ['marketing', 'Marketing Induk']];
const persen = (n, dari) => (dari ? Math.round((n / dari) * 100) : 0);

function Batang({ nilai, dari }) {
  return <span aria-hidden="true" className="block h-1.5 w-full rounded-full bg-stone-100"><span className="block h-full rounded-full bg-stone-900" style={{ width: `${Math.min(100, persen(nilai, dari))}%` }}></span></span>;
}

function GrafikHarian({ harian }) {
  const [pilih, setPilih] = useState(null);
  const tertinggi = Math.max(1, ...harian.map((h) => h.unit));
  const puncak = harian.find((h) => h.unit === tertinggi);
  const tampil = pilih || puncak;
  return (
    <div className="ui-card overflow-hidden">
      <div className="ui-card-header">
        <h3 className="ui-card-title"><BarChart3 className="w-4 h-4 text-stone-500" /> Penjualan Harian</h3>
        <p aria-live="polite" className="text-[13px] text-stone-600 tabular-nums">{pilih ? '' : 'Terbanyak '}{labelTanggal(tampil.tanggal)}: <b className="text-stone-900">{tampil.unit} unit</b></p>
      </div>
      <div className="px-3 sm:px-5 pt-5 pb-4">
        <div className="flex h-40 border-b border-stone-200" onMouseLeave={() => setPilih(null)}>
          {harian.map((h) => (
            <button key={h.tanggal} type="button" aria-label={`${labelTanggal(h.tanggal)}, ${h.unit} unit`} onMouseEnter={() => setPilih(h)} onFocus={() => setPilih(h)} onClick={() => setPilih(h)} onBlur={() => setPilih(null)} className="flex-1 h-full flex items-end px-px rounded-t outline-none focus-visible:ring-3 focus-visible:ring-brand/45">
              <span className={`block w-full max-w-6 mx-auto rounded-t ${h.tanggal === tampil.tanggal ? 'bg-brand' : 'bg-stone-900'}`} style={{ height: `${(h.unit / tertinggi) * 100}%` }}></span>
            </button>
          ))}
        </div>
        <div aria-hidden="true" className="mt-2 flex">
          {harian.map((h, i) => <span key={h.tanggal} className="flex-1 text-center text-[11px] text-stone-500 tabular-nums">{i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</span>)}
        </div>
      </div>
    </div>
  );
}

function TabelUrut({ judul, kolom, baris, cariApa }) {
  const [cari, setCari] = useState('');
  const tampil = baris.filter(([nama]) => cocokCari(cari, nama));
  return (
    <div className="ui-card overflow-hidden">
      <div className="ui-card-header"><h3 className="ui-card-title">{judul}</h3><KolomCari value={cari} onChange={setCari} placeholder={`Cari ${cariApa}...`} className="w-full sm:w-52" /></div>
      <div className="overflow-auto max-h-[440px] ui-scroll-thin">
        <table className="ui-table">
          <thead className="ui-thead"><tr>{kolom.map((k, i) => <th key={k} className={`ui-th ${i ? 'text-right' : ''}`}>{k}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-100">
            {tampil.length === 0 ? <tr><td colSpan={kolom.length} className="ui-empty">Tidak ada {cariApa} yang cocok.</td></tr> : tampil.map(([nama, ...angka]) => (
              <tr key={nama} className="ui-tr"><td className="ui-td font-semibold text-stone-900">{nama}</td>{angka.map((n, i) => <td key={kolom[i + 1]} className={`ui-td text-right tabular-nums ${i === angka.length - 1 ? 'font-semibold text-stone-900' : ''}`}>{n || '-'}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function LaporanPenjualanPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const { data, isLoading, gagal, muatUlang } = useMuat(muatLaporan, bulan);
  const leasing = useLeasing();
  const [cari, setCari] = useState('');
  const [form, setForm] = useState(null); // target bulan ini yang sedang diisi
  const [aturNama, setAturNama] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const tutup = useCallback(() => { setForm(null); setAturNama(''); }, []);
  const L = data?.laporan;

  const simpan = async () => {
    const susunan = susunTarget(form.target);
    if (susunan.galat) { setForm({ ...form, pesan: susunan.galat }); return; }
    setIsSubmitting(true);
    const { data: hasil, error } = await supabase.from('penjualan_target').upsert(susunan.baris.map((x) => ({ bulan: `${bulan}-01`, ...x }))).select('target');
    setIsSubmitting(false);
    if (error || !hasil?.length) { setForm({ ...form, pesan: pesanGagal(error, 'Belum tersimpan. Coba lagi.') }); return; }
    setForm(null);
    muatUlang();
  };

  const kolomLeasing = L ? L.leasing.filter((l) => l.unit || l.kunci in LEASING_SINGKAT) : [];
  const namaKaryawan = (id) => data.karyawan.find((k) => k.id === id)?.nama;
  const sales = L ? L.sales.filter((s) => cocokCari(cari, s.nama || 'Tanpa nama sales', namaKaryawan(s.karyawan_id), BAGIAN.find((b) => b.value === s.bagian)?.label)) : [];
  const belumDaftar = L ? L.sales.filter((s) => s.nama && !s.terdaftar).length : 0;

  return (
    <>
      {form && (
        <Modal judul={`Target ${labelBulan(bulan)}`} keterangan={data.targetDari && data.targetDari !== bulan ? `Belum diatur. Angka di bawah diambil dari ${labelBulan(data.targetDari)}; ubah lalu simpan.` : 'Berlaku untuk bulan ini. Atur lagi di bulan berikutnya.'} onTutup={tutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={form.pesan}>
          {ISIAN_TARGET.map(([k, label]) => (
            <div key={k}><label htmlFor={`target-${k}`} className="ui-label">{label} (unit)</label><input id={`target-${k}`} type="text" inputMode="numeric" value={form.target[k] || ''} onChange={(e) => setForm({ target: { ...form.target, [k]: parseNumber(e.target.value) } })} placeholder="0" className="ui-input-number" /></div>
          ))}
          <p aria-live="polite" className="text-sm text-stone-600">Dealer Induk: <b className="text-stone-900 tabular-nums">{formatRupiah(Math.max(0, form.target.total - form.target.buol - form.target.lakea))} unit</b>, yaitu total dikurangi kedua Pos. Target Marketing sudah termasuk di dalamnya.</p>
        </Modal>
      )}
      {aturNama && <AturSales nama={aturNama} atur={data.sales.find((x) => x.nama === aturNama)} karyawan={data.karyawan} onTutup={tutup} onTersimpan={() => { setAturNama(''); muatUlang(); }} />}

      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll
          judul="Laporan Penjualan" keterangan="Dihitung langsung dari Data SPA" isLoading={isLoading} onSegarkan={muatUlang}
          pilihan={<PilihBulan bulan={bulan} onChange={setBulan} />}
          tombol={<><TombolEksporSpa bulan={bulan} disabled={!data || !L.unit} /><button type="button" disabled={!data} onClick={() => setForm({ target: isianTarget(data.target) })} className="ui-btn-sm"><Target className="w-3.5 h-3.5" /> Atur Target</button></>}
        >
          {L && (
            <dl className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-5">
              <div><dt className="text-[13px] text-stone-600">Unit terjual</dt><dd className="mt-1 text-3xl font-semibold text-stone-900 tabular-nums">{formatRupiah(L.unit)}</dd></div>
              <div><dt className="text-[13px] text-stone-600">Target</dt><dd className="mt-1 text-3xl font-semibold text-stone-900 tabular-nums">{L.target ? formatRupiah(L.target) : '-'}</dd><dd className="mt-1 text-xs text-stone-500">{!L.target ? 'Belum diatur' : L.unit >= L.target ? 'Target tercapai' : `Kurang ${formatRupiah(L.target - L.unit)} unit`}{L.target > 0 && data.targetDari !== bulan && `, dari ${labelBulan(data.targetDari)}`}</dd></div>
              <div><dt className="text-[13px] text-stone-600">Nilai OTR (Rp)</dt><dd className="mt-1 text-xl sm:text-2xl sm:leading-9 font-semibold text-stone-900 tabular-nums">{formatRupiah(L.otr)}</dd></div>
              <div><dt className="text-[13px] text-stone-600">BASTK belum ada SPA</dt><dd className="mt-1 text-3xl font-semibold text-stone-900 tabular-nums">{formatRupiah(data.belumSpa.length)}</dd></div>
            </dl>
          )}
          {data?.belumSpa.length > 0 && L.unit > 0 && (
            <div className="ui-alert-neutral mt-5"><AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-800" /><span>BASTK ini belum dihitung sebagai penjualan: {data.belumSpa.slice(0, 12).map((b) => `${b.nomor} (${b.lokasi})`).join(', ')}{data.belumSpa.length > 12 && ` dan ${data.belumSpa.length - 12} lainnya`}.</span></div>
          )}
        </KepalaPayroll>

        {!data || gagal ? <KeadaanMuat gagal={gagal} /> : L.unit === 0 ? (
          <div className="ui-card ui-empty">Belum ada penjualan {labelBulan(bulan)}. <Link to="/penjualan/impor" className="font-semibold text-stone-900 underline underline-offset-2">Impor dari Excel</Link></div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="ui-card overflow-hidden">
                <div className="ui-card-header"><h3 className="ui-card-title">Per Lokasi</h3></div>
                <ul className="divide-y divide-stone-100">
                  {L.lokasi.map((x) => (
                    <li key={x.kategori} className="px-5 py-3.5">
                      <p className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold text-stone-900">{LOKASI[x.kategori]}</span><span className="tabular-nums text-stone-600"><b className="text-stone-900">{x.unit}</b> {x.target ? `dari ${x.target} unit, ${persen(x.unit, x.target)}%` : 'unit, target belum diatur'}</span></p>
                      {x.target > 0 && <span className="block mt-2"><Batang nilai={x.unit} dari={x.target} /></span>}
                      {x.kategori === 'BASTK INDUK' && L.marketing.target > 0 && <p className="mt-2 flex items-baseline justify-between gap-3 text-[13px] text-stone-600 tabular-nums"><span>Termasuk Marketing Induk</span><span><b className="text-stone-900">{L.marketing.unit}</b> dari {L.marketing.target} unit, {persen(L.marketing.unit, L.marketing.target)}%</span></p>}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="ui-card overflow-hidden">
                <div className="ui-card-header"><h3 className="ui-card-title">Per Leasing</h3></div>
                <ul className="divide-y divide-stone-100">
                  {kolomLeasing.map((l) => (
                    <li key={l.kunci} className="px-5 py-2.5">
                      <p className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold text-stone-900">{(l.kunci ? leasing.sebut(l.kunci, 'singkat') : 'Belum diisi')}</span><span className="tabular-nums text-stone-600"><b className="text-stone-900">{l.unit}</b> unit, {persen(l.unit, L.unit)}%</span></p>
                      <span className="block mt-1.5"><Batang nilai={l.unit} dari={L.unit} /></span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <GrafikHarian harian={L.harian} />

            <div className="ui-card overflow-hidden">
              <div className="ui-card-header"><div>
                <h3 className="ui-card-title">Per Sales</h3>
                {belumDaftar > 0 && <p className="mt-1 text-xs text-amber-800">{belumDaftar} nama belum dihubungkan ke karyawan. Tekan Atur di barisnya.</p>}
              </div><KolomCari value={cari} onChange={setCari} placeholder="Cari sales / bagian..." label="Cari sales" /></div>
              <div className="overflow-auto max-h-[640px] ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead"><tr><th className="ui-th">Sales</th><th className="ui-th">Bagian</th>{kolomLeasing.map((l) => <th key={l.kunci} className="ui-th text-right">{(l.kunci ? leasing.sebut(l.kunci, 'singkat') : 'Belum diisi')}</th>)}<th className="ui-th text-right">Total</th><th className="ui-th text-right">Target</th><th className="ui-th">Hasil</th><th className="ui-th text-right">Aksi</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {sales.length === 0 && <tr><td colSpan={kolomLeasing.length + 6} className="ui-empty">Tidak ada sales yang cocok.</td></tr>}
                    {sales.map((s) => (
                      <tr key={s.nama} className="ui-tr">
                        <td className="ui-td"><span className="font-semibold text-stone-900">{s.nama || 'Tanpa nama sales'}</span>{s.karyawan_id && <span className="block text-xs text-stone-500">{namaKaryawan(s.karyawan_id)}</span>}</td>
                        <td className="ui-td whitespace-nowrap">{BAGIAN.find((b) => b.value === s.bagian)?.label || '-'}</td>
                        {kolomLeasing.map((l) => <td key={l.kunci} className="ui-td text-right tabular-nums">{s.leasing[l.kunci] || '-'}</td>)}
                        <td className="ui-td text-right tabular-nums font-semibold text-stone-900">{s.unit}</td>
                        <td className="ui-td text-right tabular-nums">{s.target || '-'}</td>
                        <td className="ui-td whitespace-nowrap">{!s.target ? '-' : s.unit >= s.target ? <span className="ui-badge-success">Tercapai</span> : <span className="ui-badge-neutral">Kurang {s.target - s.unit}</span>}</td>
                        <td className="ui-td text-right">{s.nama && <button type="button" aria-label={`Atur ${s.nama}`} onClick={() => setAturNama(s.nama)} className="ui-action"><Edit className="w-3.5 h-3.5" /> Atur</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                  {!cari.trim() && <tfoot><tr className="border-t border-stone-200 font-semibold text-stone-900"><td className="ui-td">Jumlah</td><td className="ui-td"></td>{kolomLeasing.map((l) => <td key={l.kunci} className="ui-td text-right tabular-nums">{l.unit}</td>)}<td className="ui-td text-right tabular-nums">{L.unit}</td><td className="ui-td" colSpan={3}></td></tr></tfoot>}
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6 items-start">
              <TabelUrut judul="Per Jenis Motor" cariApa="jenis motor" kolom={['Jenis Motor', 'Induk', 'Buol', 'Lakea', 'Total']} baris={L.motor.map((m) => [m.nama || 'Belum diisi', ...DAFTAR_KATEGORI.map((k) => m[k]), m.unit])} />
              <TabelUrut judul="Per Kecamatan" cariApa="kecamatan" kolom={['Kecamatan', 'Unit']} baris={L.kecamatan.map((k) => [k.nama || 'Belum diisi', k.unit])} />
            </div>
          </>
        )}
      </div>
    </>
  );
}
