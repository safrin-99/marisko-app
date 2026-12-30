import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, BarChart3, Edit, Target } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { daftarTanggal } from '../lib/absensi';
import { ambilSemua, bulanTersimpan, labelBulan, labelTanggal, muatKaryawan, pesanGagal, useMuat } from '../lib/payroll';
import { DAFTAR_KATEGORI } from '../lib/pilihanBastk';
import { BAGIAN, LOKASI, TARGET_CS, bagianDariJabatan, hitungLaporan, singkatLeasing, tebakKaryawan } from '../lib/penjualan';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';

// SAKTI: Semua angka dihitung dari Data SPA saat halaman dibuka, tidak disimpan. Jadi laporan selalu sama dengan datanya.
async function muatLaporan(bulan) {
  const tgl = daftarTanggal(bulan), awal = tgl[0], akhir = tgl.at(-1);
  const [baris, bastk, sales, target, karyawan] = await Promise.all([
    ambilSemua(() => supabase.from('spa_penjualan').select('id, bastk_id, kategori, tanggal_bastk, leasing, unit, jenis_motor, kecamatan, otr, nama_sales').gte('tanggal_bastk', awal).lte('tanggal_bastk', akhir).order('id')),
    ambilSemua(() => supabase.from('bastk_history').select('id, noSurat, kategori, spa:spa_penjualan(id)').gte('tglSerah', awal).lte('tglSerah', akhir).order('id')),
    ambilSemua(() => supabase.from('penjualan_sales').select('nama, karyawan_id, bagian, target').order('nama')),
    // Bulan yang belum punya target memakai target bulan terakhir sebelumnya
    supabase.from('penjualan_target').select('bulan, kategori, target').lte('bulan', awal).order('bulan', { ascending: false }).limit(3).then(({ data, error }) => { if (error) throw error; return data; }),
    muatKaryawan(),
  ]);
  const berlaku = target.filter((x) => x.bulan === target[0].bulan);
  return {
    bulan, karyawan,
    laporan: hitungLaporan({ bulan, baris, sales, target: berlaku }),
    targetDari: berlaku[0]?.bulan.slice(0, 7) || '',
    belumSpa: bastk.filter((b) => ![b.spa].flat().some(Boolean)).map((b) => ({ id: b.id, nomor: b.noSurat, lokasi: LOKASI[b.kategori] || b.kategori })),
  };
}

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

function TabelUrut({ judul, kolom, baris, kosong }) {
  return (
    <div className="ui-card overflow-hidden">
      <div className="ui-card-header"><h3 className="ui-card-title">{judul}</h3></div>
      <div className="overflow-auto max-h-[440px] ui-scroll-thin">
        <table className="ui-table">
          <thead className="ui-thead"><tr>{kolom.map((k, i) => <th key={k} className={`ui-th ${i ? 'text-right' : ''}`}>{k}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-100">
            {baris.length === 0 ? <tr><td colSpan={kolom.length} className="ui-empty">{kosong}</td></tr> : baris.map(([nama, ...angka]) => (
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
  const [form, setForm] = useState(null); // { jenis: 'target' | 'sales', ... }
  const [isSubmitting, setIsSubmitting] = useState(false);
  const tutup = useCallback(() => setForm(null), []);
  const L = data?.laporan;

  const bukaSales = (s) => {
    const saran = s.terdaftar ? null : tebakKaryawan(s.nama, data.karyawan);
    const bagian = s.bagian || (s.nama === 'KANTOR' ? 'KANTOR' : saran ? bagianDariJabatan(saran.jabatan) : '');
    setForm({ jenis: 'sales', nama: s.nama, karyawan_id: s.karyawan_id || saran?.id || '', saran: Boolean(saran), bagian, target: s.terdaftar ? s.target : bagian === 'CS' ? TARGET_CS : 0 });
  };
  const pilihKaryawan = (id) => {
    const k = data.karyawan.find((x) => x.id === id);
    const bagian = k ? bagianDariJabatan(k.jabatan) : form.bagian;
    setForm({ ...form, karyawan_id: id, saran: false, bagian, target: form.target || (bagian === 'CS' ? TARGET_CS : 0) });
  };
  const simpan = async () => {
    setIsSubmitting(true);
    const [tabel, isi] = form.jenis === 'target'
      ? ['penjualan_target', DAFTAR_KATEGORI.map((kategori) => ({ bulan: `${bulan}-01`, kategori, target: form.target[kategori] }))]
      : ['penjualan_sales', [{ nama: form.nama, karyawan_id: form.karyawan_id || null, bagian: form.bagian, target: form.target }]];
    const { data: hasil, error } = await supabase.from(tabel).upsert(isi).select('target');
    setIsSubmitting(false);
    if (error || !hasil?.length) { setForm({ ...form, pesan: pesanGagal(error, 'Belum tersimpan. Coba lagi.') }); return; }
    setForm(null);
    muatUlang();
  };

  const kolomLeasing = L ? L.leasing.filter((l) => l.unit || singkatLeasing(l.kunci) !== l.kunci || l.kunci === 'FIF') : [];
  const belumDaftar = L ? L.sales.filter((s) => s.nama && !s.terdaftar).length : 0;

  return (
    <>
      {form?.jenis === 'target' && (
        <Modal judul="Target Penjualan" keterangan={`${labelBulan(bulan)}. Bulan berikutnya memakai angka ini sampai diganti.`} onTutup={tutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={form.pesan}>
          {DAFTAR_KATEGORI.map((k) => (
            <div key={k}><label htmlFor={`target-${k}`} className="ui-label">{LOKASI[k]} (unit)</label><input id={`target-${k}`} type="text" inputMode="numeric" value={form.target[k] || ''} onChange={(e) => setForm({ ...form, target: { ...form.target, [k]: parseNumber(e.target.value) } })} placeholder="0" className="ui-input-number" /></div>
          ))}
        </Modal>
      )}
      {form?.jenis === 'sales' && (
        <Modal judul={form.nama} keterangan="Hubungkan nama di Excel ke Data Karyawan. Berlaku untuk semua bulan." onTutup={tutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={form.pesan} nonaktif={!form.bagian}>
          <div>
            <label htmlFor="sales-karyawan" className="ui-label">Karyawan</label>
            <select id="sales-karyawan" value={form.karyawan_id} onChange={(e) => pilihKaryawan(e.target.value)} className="ui-input">
              <option value="">Belum dihubungkan</option>
              {data.karyawan.map((k) => <option key={k.id} value={k.id}>{k.nama} ({k.jabatan})</option>)}
            </select>
            {form.saran && <p className="mt-1 text-xs text-amber-800">Saran dari nama, periksa dulu</p>}
          </div>
          <div>
            <label htmlFor="sales-bagian" className="ui-label">Bagian</label>
            <select id="sales-bagian" value={form.bagian} onChange={(e) => setForm({ ...form, bagian: e.target.value, target: form.target || (e.target.value === 'CS' ? TARGET_CS : 0) })} className="ui-input">
              <option value="" disabled>Pilih bagian</option>
              {BAGIAN.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
          </div>
          <div><label htmlFor="sales-target" className="ui-label">Target per bulan (unit)</label><input id="sales-target" type="text" inputMode="numeric" value={form.target || ''} onChange={(e) => setForm({ ...form, target: parseNumber(e.target.value) })} placeholder="Tanpa target" className="ui-input-number" /></div>
        </Modal>
      )}

      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll
          judul="Laporan Penjualan" keterangan="Dihitung langsung dari Data SPA" isLoading={isLoading} onSegarkan={muatUlang}
          pilihan={<PilihBulan bulan={bulan} onChange={setBulan} />}
          tombol={<button type="button" disabled={!data} onClick={() => setForm({ jenis: 'target', target: Object.fromEntries(L.lokasi.map((x) => [x.kategori, x.target])) })} className="ui-btn-sm"><Target className="w-3.5 h-3.5" /> Atur Target</button>}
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
                    </li>
                  ))}
                </ul>
              </div>
              <div className="ui-card overflow-hidden">
                <div className="ui-card-header"><h3 className="ui-card-title">Per Leasing</h3></div>
                <ul className="divide-y divide-stone-100">
                  {kolomLeasing.map((l) => (
                    <li key={l.kunci} className="px-5 py-2.5">
                      <p className="flex items-baseline justify-between gap-3 text-sm"><span className="font-semibold text-stone-900">{singkatLeasing(l.kunci)}</span><span className="tabular-nums text-stone-600"><b className="text-stone-900">{l.unit}</b> unit, {persen(l.unit, L.unit)}%</span></p>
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
              </div></div>
              <div className="overflow-auto max-h-[640px] ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead"><tr><th className="ui-th">Sales</th><th className="ui-th">Bagian</th>{kolomLeasing.map((l) => <th key={l.kunci} className="ui-th text-right">{singkatLeasing(l.kunci)}</th>)}<th className="ui-th text-right">Total</th><th className="ui-th text-right">Target</th><th className="ui-th">Hasil</th><th className="ui-th text-right">Aksi</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {L.sales.map((s) => (
                      <tr key={s.nama} className="ui-tr">
                        <td className="ui-td"><span className="font-semibold text-stone-900">{s.nama || 'Tanpa nama sales'}</span>{s.karyawan_id && <span className="block text-xs text-stone-500">{data.karyawan.find((k) => k.id === s.karyawan_id)?.nama}</span>}</td>
                        <td className="ui-td whitespace-nowrap">{BAGIAN.find((b) => b.value === s.bagian)?.label || '-'}</td>
                        {kolomLeasing.map((l) => <td key={l.kunci} className="ui-td text-right tabular-nums">{s.leasing[l.kunci] || '-'}</td>)}
                        <td className="ui-td text-right tabular-nums font-semibold text-stone-900">{s.unit}</td>
                        <td className="ui-td text-right tabular-nums">{s.target || '-'}</td>
                        <td className="ui-td whitespace-nowrap">{!s.target ? '-' : s.unit >= s.target ? <span className="ui-badge-success">Tercapai</span> : <span className="ui-badge-neutral">Kurang {s.target - s.unit}</span>}</td>
                        <td className="ui-td text-right">{s.nama && <button type="button" aria-label={`Atur ${s.nama}`} onClick={() => bukaSales(s)} className="ui-action"><Edit className="w-3.5 h-3.5" /> Atur</button>}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr className="border-t border-stone-200 font-semibold text-stone-900"><td className="ui-td">Jumlah</td><td className="ui-td"></td>{kolomLeasing.map((l) => <td key={l.kunci} className="ui-td text-right tabular-nums">{l.unit}</td>)}<td className="ui-td text-right tabular-nums">{L.unit}</td><td className="ui-td" colSpan={3}></td></tr></tfoot>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[3fr_2fr] gap-6 items-start">
              <TabelUrut judul="Per Jenis Motor" kolom={['Jenis Motor', 'Induk', 'Buol', 'Lakea', 'Total']} baris={L.motor.map((m) => [m.nama || 'Belum diisi', ...DAFTAR_KATEGORI.map((k) => m[k]), m.unit])} />
              <TabelUrut judul="Per Kecamatan" kolom={['Kecamatan', 'Unit']} baris={L.kecamatan.map((k) => [k.nama || 'Belum diisi', k.unit])} />
            </div>
          </>
        )}
      </div>
    </>
  );
}
