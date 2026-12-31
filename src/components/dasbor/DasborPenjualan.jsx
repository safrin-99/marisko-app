import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, RefreshCw, TrendingDown, TrendingUp, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { formatRupiah } from '../../lib/angka';
import { ambilSemua, labelBulan, labelTanggal, simpanBulan, useMuat } from '../../lib/payroll';
import { LOKASI } from '../../lib/penjualan';
import { useLeasing } from '../../lib/leasing';
import { bulanAwal, bulanMundur, hitungDasbor, judulKata, modelMotor, rupiahPendek, trenBulanan } from '../../lib/dasbor';
import PilihBulan from '../PilihBulan';
import AksesCepat from './AksesCepat';
import Hitung from './Hitung';
import { DaftarUrut, GrafikBatang, Kartu, Saklar } from './Bagian';
import { persen, useTumbuh } from './alat';

const hariSekarang = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const akhirBulan = (bulan) => { const [t, b] = bulan.split('-').map(Number); return new Date(Date.UTC(t, b, 0)).toISOString().slice(0, 10); };

// Penjualan 13 bulan sampai `sampai` diambil sekaligus, jadi ganti bulan dan saringan tidak perlu menunggu server
async function muatPenjualan(sampai) {
  const [baris, sales, target, tutup] = await Promise.all([
    ambilSemua(() => supabase.from('spa_penjualan').select('id, kategori, tanggal_bastk, leasing, unit, jenis_motor, warna, kecamatan, pekerjaan, otr, dp_stor, tenor, angsuran, nama_sales, pemohon, created_at').gte('tanggal_bastk', `${bulanMundur(sampai, 12)}-01`).lte('tanggal_bastk', akhirBulan(sampai)).order('id')),
    ambilSemua(() => supabase.from('penjualan_sales').select('nama, target, bagian').order('nama')),
    ambilSemua(() => supabase.from('penjualan_target').select('bulan, kategori, target').order('bulan', { ascending: false }).order('kategori')),
    ambilSemua(() => supabase.from('payroll_tutup').select('bulan, tanggal').order('bulan')),
  ]);
  return { baris, sales, target, tutup: Object.fromEntries(tutup.map((t) => [t.bulan.slice(0, 7), t.tanggal])), pada: new Date() };
}

// Kepala Pos dan Koordinator: hanya penjualan timnya, disaring database menurut jabatan akun yang login (SQL 33)
async function muatTim(sampai) {
  const { data, error } = await supabase.rpc('penjualan_tim', { p_sampai: `${sampai}-01` });
  if (error) throw error;
  return { baris: [], sales: [], target: [], ...data, pada: new Date() };
}

// Warna menempel pada leasingnya, bukan pada peringkatnya, jadi tidak berubah saat bulan atau saringan berganti
const WARNA_LEASING = { ADIRA: 'bg-seri-1', FIF: 'bg-seri-2', CASH: 'bg-seri-3', MANDALA: 'bg-seri-4' };
const URUTAN_LEASING = Object.keys(WARNA_LEASING);
const warnaLeasing = (k) => WARNA_LEASING[k] || 'bg-seri-5';
const urutanLeasing = (k) => (URUTAN_LEASING.includes(k) ? URUTAN_LEASING.indexOf(k) : 9);
const PILIHAN_LOKASI = [{ value: undefined, label: 'Semua lokasi' }, ...Object.entries(LOKASI).map(([value, label]) => ({ value, label }))];

const namaTim = ({ kategori, bagian }) => (bagian === 'CS' ? 'CS Dealer Induk' : bagian === 'MARKETING' ? 'Marketing Dealer Induk' : LOKASI[kategori] || judulKata(kategori.replace('BASTK ', '')));

function Selisih({ sekarang, lalu, gelap }) {
  const p = lalu > 0 ? Math.round(((sekarang - lalu) / lalu) * 100) : null;
  if (p === null) return null;
  const Ikon = p < 0 ? TrendingDown : TrendingUp;
  const warna = p === 0 ? (gelap ? 'text-stone-300' : 'text-stone-600') : p > 0 ? (gelap ? 'text-green-300' : 'text-green-800') : (gelap ? 'text-red-300' : 'text-red-800');
  return <span className={`inline-flex items-center gap-1 font-bold tabular-nums ${warna}`}>{p !== 0 && <Ikon className="w-4 h-4" />}{p > 0 ? 'Naik ' : p < 0 ? 'Turun ' : 'Sama, '}{Math.abs(p)}%</span>;
}

// Tiga jawaban yang paling sering dicari. Yang sedang disaring tidak diulang, karena sudah jelas dari saringannya.
function Utama({ D, lokasi, saring, sebutLeasing, tim }) {
  const tumbuh = useTumbuh();
  const puncak = D.harian.reduce((a, h) => (h.unit > a.unit ? h : a));
  const capai = persen(D.unit, D.target);
  const { pembanding: P } = D;
  const teratas = [
    saring.motor === undefined && ['Motor terlaris', D.motor.find((m) => saring.model === undefined || modelMotor(m.kunci) === saring.model), (k) => k],
    saring.leasing === undefined && ['Leasing terbanyak', D.leasing.find((l) => l.kunci !== 'CASH'), sebutLeasing],
    saring.kecamatan === undefined && ['Kecamatan terbanyak', D.kecamatan[0], judulKata],
  ].filter((t) => t && t[1]);
  return (
    <section className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,9fr)] gap-x-10 gap-y-8 p-6 sm:p-8 rounded-3xl bg-stone-900 text-white">
      <div className="flex flex-col">
        <p className="text-sm font-medium text-stone-300">Unit terjual{lokasi && `, ${lokasi}`}</p>
        <p className="mt-1 text-7xl sm:text-[88px] leading-none font-extrabold tracking-[-0.05em] tabular-nums"><Hitung nilai={D.unit} /></p>
        {P && <p className="mt-4 text-sm text-stone-300"><Selisih gelap sekarang={D.unit} lalu={P.unit} /> {P.unit > 0 ? 'dari' : 'Belum ada di'} {P.penuh ? labelBulan(P.bulan) : `1 sampai ${P.sampai} ${labelBulan(P.bulan)}`}{P.unit > 0 && ` (${formatRupiah(P.unit)} unit)`}</p>}
        <dl className="my-6 divide-y divide-white/10 border-y border-white/10">
          {teratas.map(([label, x, sebut]) => (
            <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
              <dt className="flex-shrink-0 text-stone-300">{label}</dt>
              <dd className="min-w-0 text-right font-bold">{sebut(x.kunci) || 'Belum diisi'}<span className="ml-2 font-medium text-stone-300 tabular-nums whitespace-nowrap"><Hitung nilai={x.unit} /> unit</span></dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto">
          {D.target > 0 ? (
            <>
              <p className="flex items-baseline justify-between gap-3 text-sm"><span className="text-stone-300">Target {formatRupiah(D.target)} unit</span><b className="tabular-nums"><Hitung nilai={capai} />%</b></p>
              <span aria-hidden="true" className="block mt-2 h-2.5 rounded-full bg-white/12 overflow-hidden"><span className="block h-full rounded-full bg-brand transition-[width] duration-1000 ease-out motion-reduce:transition-none" style={{ width: tumbuh ? `${Math.min(100, capai)}%` : 0 }}></span></span>
              <p className="mt-2 text-[13px] text-stone-400">{D.unit >= D.target ? 'Target tercapai' : `Kurang ${formatRupiah(D.target - D.unit)} unit lagi`}</p>
              {!tim && D.targetDari !== D.bulan && <p className="mt-1 text-[13px] text-stone-300">Masih memakai target {labelBulan(D.targetDari)}. <Link to="/penjualan/laporan" onClick={() => simpanBulan(D.bulan)} className="font-semibold text-white underline underline-offset-4 decoration-stone-500 hover:decoration-white">Atur target</Link></p>}
            </>
          ) : !tim && D.unit === D.unitSebulan && (
            <p className="text-sm text-stone-300">Target bulan ini belum diatur. <Link to="/penjualan/laporan" onClick={() => simpanBulan(D.bulan)} className="font-semibold text-white underline underline-offset-4 decoration-stone-500 hover:decoration-white">Atur target</Link></p>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <p className="mb-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm"><span className="font-medium text-stone-300">Penjualan per hari</span>{puncak.unit > 0 && <span className="text-stone-300">Terbanyak {labelTanggal(puncak.tanggal)}, <b className="text-white tabular-nums">{puncak.unit} unit</b></span>}</p>
        <GrafikBatang gelap tinggi="h-48 sm:h-56 lg:h-80" label="Penjualan per hari" data={D.harian.map((h, i) => ({ kunci: h.tanggal, nilai: h.unit, sumbu: i === 0 || ((i + 1) % 5 === 0 && i < D.harian.length) ? i + 1 : '', judul: labelTanggal(h.tanggal), isi: h.nanti ? 'Belum terjadi' : `${h.unit} unit${h.otr ? `, Rp${rupiahPendek(h.otr)}` : ''}` }))} />
      </div>
    </section>
  );
}

const keRupiah = (n) => `Rp${rupiahPendek(n)}`, kePersen = (n) => `${Math.round(n)}%`, keRata = (n) => `${n.toLocaleString('id-ID', { maximumFractionDigits: 1 })} unit`;
function Angka({ label, nilai, keterangan }) {
  return (
    <div className="min-w-0 px-5 sm:px-6 py-5">
      <dt className="text-[13px] font-medium text-stone-600">{label}</dt>
      <dd className="mt-1.5 text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-stone-900 tabular-nums leading-tight">{nilai}</dd>
      <dd className="mt-1 text-[13px] text-stone-500">{keterangan}</dd>
    </div>
  );
}

function Leasing({ daftar, total, sebut, dipilih, onPilih }) {
  const tumbuh = useTumbuh();
  const urut = [...daftar].sort((a, z) => urutanLeasing(a.kunci) - urutanLeasing(z.kunci));
  return (
    <div className="px-2">
      <div aria-hidden="true" className="flex gap-0.5 h-4 mt-1 mb-3">
        {urut.map((l) => <span key={l.kunci} title={`${sebut(l.kunci)}, ${l.unit} unit`} className={`h-full rounded-[4px] transition-[flex-grow,opacity] duration-700 ease-out motion-reduce:transition-none ${warnaLeasing(l.kunci)} ${dipilih !== undefined && dipilih !== l.kunci ? 'opacity-30' : ''}`} style={{ flex: `${tumbuh ? l.unit : 1} 1 0%` }}></span>)}
      </div>
      <ul className="-mx-2 divide-y divide-stone-100">
        {daftar.map((l) => {
          const aktif = dipilih === l.kunci;
          return (
            <li key={l.kunci} className="py-0.5">
              <button type="button" aria-pressed={aktif} onClick={() => onPilih(aktif ? undefined : l.kunci)} className={`w-full grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 px-2 py-2.5 rounded-xl text-left transition-colors ${aktif ? 'bg-brand/15 hover:bg-brand/20' : 'hover:bg-stone-100'}`}>
                <span className="flex items-center gap-2.5 min-w-0 text-sm font-semibold text-stone-900"><span aria-hidden="true" className={`w-3 h-3 flex-shrink-0 rounded-[4px] ${warnaLeasing(l.kunci)}`}></span><span className="truncate">{sebut(l.kunci)}</span></span>
                <span className="text-sm text-right tabular-nums"><b className="text-stone-900"><Hitung nilai={l.unit} /></b> <span className="inline-block w-9 text-[13px] text-stone-500"><Hitung nilai={persen(l.unit, total)} />%</span></span>
                <span className="col-span-2 pl-5.5 mt-0.5 text-[13px] text-stone-500">OTR Rp{rupiahPendek(l.otr)}{l.angsuran > 0 && `, angsuran rata-rata Rp${rupiahPendek(l.angsuran)}`}{l.tenor > 0 && `, paling sering ${l.tenor} bulan`}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const sisanya = (daftar, n) => (daftar.length <= n ? daftar : [...daftar.slice(0, n - 1), { kunci: '\u0000', nama: `${daftar.length - n + 1} lainnya`, unit: daftar.slice(n - 1).reduce((t, d) => t + d.unit, 0) }]);

// tim: dasbor untuk Kepala Pos dan Koordinator. Isinya sama, tanpa jalan ke halaman yang khusus ADMIN.
export default function DasborPenjualan({ adminName, tim = false }) {
  const [hariIni] = useState(hariSekarang);
  const bulanIni = hariIni.slice(0, 7);
  const [bulanPilihan, setBulanPilihan] = useState('');
  const [saring, setSaring] = useState({});
  const [rinciMotor, setRinciMotor] = useState('motor');
  const [pembeli, setPembeli] = useState('pekerjaan');
  // Jendela data hanya bergeser bila bulan yang dibuka lebih lama dari yang sudah diambil
  const sampai = !bulanPilihan || (bulanPilihan <= bulanIni && bulanPilihan > bulanMundur(bulanIni, 12)) ? bulanIni : bulanPilihan;
  const { data, isLoading, gagal, muatUlang } = useMuat(tim ? muatTim : muatPenjualan, sampai);
  const leasing = useLeasing();
  const sebutLeasing = (k) => (k ? leasing.sebut(k, 'singkat') : 'Belum diisi');

  const bulan = bulanPilihan || (data ? bulanAwal(data.baris, hariIni) : bulanIni);
  const D = useMemo(() => {
    if (!data) return null;
    // Bulan yang belum punya target memakai target bulan terakhir sebelumnya, sama dengan Laporan Penjualan
    const berlaku = data.target.find((t) => t.bulan <= `${bulan}-01`)?.bulan;
    return { targetDari: berlaku?.slice(0, 7) || '', ...hitungDasbor({ baris: data.baris, bulan, saring, target: data.target.filter((t) => t.bulan === berlaku), sales: data.sales, tutup: data.tutup, hariIni }) };
  }, [data, bulan, saring, hariIni]);
  const tren = useMemo(() => (data ? trenBulanan({ baris: data.baris, saring, sampai: bulan > bulanIni ? bulan : bulanIni }) : []), [data, saring, bulan, bulanIni]);

  const atur = (dimensi) => (nilai) => setSaring((s) => { const baru = { ...s, [dimensi]: nilai }; if (nilai === undefined) delete baru[dimensi]; return baru; });
  const SEBUTAN = { leasing: sebutLeasing, kecamatan: (k) => `Kec. ${judulKata(k) || 'belum diisi'}`, sales: (k) => `Sales ${judulKata(k) || 'belum diisi'}`, motor: (k) => k || 'Tipe belum diisi', model: (k) => `Semua ${k || 'tanpa tipe'}` };
  const chip = Object.entries(saring).filter(([d]) => SEBUTAN[d]);
  const bersih = () => setSaring(saring.kategori ? { kategori: saring.kategori } : {});
  const gantiMotor = (jenis) => { setRinciMotor(jenis); setSaring((s) => { const baru = { ...s }; delete baru.motor; delete baru.model; return baru; }); };

  const kepala = (
    <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5">
      <div>
        <h2 className="ui-page-title">Penjualan {tim && data?.kategori ? `${namaTim(data)}, ` : ''}{labelBulan(bulan)}</h2>
        <p className="ui-page-subtitle">{data && !bulanPilihan && bulan !== bulanIni ? `Belum ada penjualan ${labelBulan(bulanIni)}, jadi bulan terakhir yang ditampilkan.` : tim ? `Selamat datang, ${adminName}. Ini penjualan tim Anda.` : `Selamat datang, ${adminName}. Dihitung langsung dari Data SPA.`}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <PilihBulan bulan={bulan} onChange={(b) => setBulanPilihan(b)} />
        <button type="button" onClick={() => muatUlang()} disabled={isLoading} className="ui-btn-sm" title={data ? `Diperbarui ${data.pada.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : undefined}><RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /><span className="max-sm:sr-only">Segarkan Data</span></button>
      </div>
    </div>
  );

  const alat = (
    <div className="flex flex-wrap items-center gap-2">
      {!tim && <div className="max-w-full overflow-x-auto ui-scroll-thin rounded-xl bg-white border border-stone-200/80 shadow-kartu p-1 flex">
        {PILIHAN_LOKASI.map((p) => <button key={p.label} type="button" aria-pressed={saring.kategori === p.value} onClick={() => atur('kategori')(p.value)} className={`h-8 px-3 sm:px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${saring.kategori === p.value ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'}`}>{p.label}</button>)}
      </div>}
      {chip.map(([d, nilai]) => <button key={d} type="button" onClick={() => atur(d)(undefined)} aria-label={`Hapus saringan ${SEBUTAN[d](nilai)}`} className="inline-flex items-center gap-1.5 h-10 pl-3.5 pr-2.5 rounded-xl bg-brand text-[13px] font-bold text-brand-fg transition-colors hover:bg-brand-hover">{SEBUTAN[d](nilai)}<X className="w-4 h-4" /></button>)}
      {chip.length > 1 && <button type="button" onClick={bersih} className="ui-action">Hapus semua</button>}
    </div>
  );

  // Desember ditutup tanggal 30, jadi unit untuk target bisa berbeda dari unit bulan kalender
  const catatanPeriode = (s) => (s.unitTarget !== s.unit ? `, dihitung ${s.unitTarget} unit dari ${labelTanggal(D.periode.jualAwal)} sampai ${labelTanggal(D.periode.tutup)}` : '');

  let isi;
  if (gagal && !data) isi = <div role="alert" className="ui-alert-danger"><AlertCircle className="w-4 h-4 flex-shrink-0" /><span className="flex-1">Gagal terhubung ke server database.</span><button type="button" onClick={() => muatUlang()} className="ui-btn-sm">Coba Lagi</button></div>;
  else if (!D) isi = (
    <div role="status" aria-label="Memuat data" className="space-y-6 animate-pulse motion-reduce:animate-none">
      <div className="h-80 rounded-3xl bg-stone-200"></div><div className="h-28 rounded-2xl bg-stone-200/70"></div>
      <div className="grid lg:grid-cols-2 gap-6"><div className="h-96 rounded-2xl bg-stone-200/70"></div><div className="h-96 rounded-2xl bg-stone-200/70"></div></div>
    </div>
  );
  else if (tim && !data.terhubung) isi = <div className="ui-card ui-empty">Akun ini belum punya tim. Minta admin memeriksa jabatan Anda di Data Karyawan.</div>;
  else if (tim && !D.unitSebulan && !D.sales.length) isi = <div className="ui-card ui-empty">Belum ada penjualan {labelBulan(bulan)}.</div>;
  else if (!tim && !D.unitSebulan) isi = <div className="ui-card px-6 py-16 text-center"><p className="text-lg font-bold text-stone-900">Belum ada penjualan {labelBulan(bulan)}</p><p className="mt-1.5 text-sm text-stone-600">Isi lewat Input SPA, atau unggah file Data Penjualan.</p><div className="mt-5 flex justify-center gap-3"><Link to="/penjualan/input-spa" className="ui-btn-secondary">Input SPA</Link><Link to="/penjualan/impor" className="ui-btn-primary">Impor Excel</Link></div></div>;
  else {
    const motor = rinciMotor === 'motor' ? D.motor : D.model;
    const totalAbaikan = (daftar) => daftar.reduce((n, x) => n + x.unit, 0);
    const PEMBELI = {
      pekerjaan: sisanya(D.pekerjaan.map((x) => ({ ...x, nama: judulKata(x.kunci) || 'Belum diisi' })), 8),
      tenor: D.tenor.map((x) => ({ ...x, nama: x.kunci ? `${x.kunci} bulan` : 'Belum diisi' })),
      warna: sisanya(D.warna.map((x) => ({ ...x, nama: judulKata(x.kunci) || 'Belum diisi' })), 8),
    };
    isi = (
      <>
        {gagal && <div role="alert" className="ui-alert-danger"><AlertCircle className="w-4 h-4 flex-shrink-0" /> Data terbaru gagal diambil. Yang tampil adalah data sebelumnya.</div>}
        <Utama D={D} lokasi={LOKASI[saring.kategori]} saring={saring} sebutLeasing={sebutLeasing} tim={tim} />

        <dl className="ui-card grid grid-cols-2 xl:grid-cols-4 max-xl:[&>*:nth-child(n+3)]:border-t xl:divide-x divide-stone-200/80 border-stone-200/80 [&>*]:border-stone-200/80">
          <Angka label="Nilai OTR" nilai={<Hitung nilai={D.otr} tampil={keRupiah} />} keterangan={D.unit ? `Rata-rata Rp${rupiahPendek(D.otr / D.unit)} per unit` : '-'} />
          <Angka label="Lewat kredit" nilai={<Hitung nilai={persen(D.kredit, D.unit)} tampil={kePersen} />} keterangan={`${formatRupiah(D.kredit)} kredit, ${formatRupiah(D.cash)} cash`} />
          <Angka label="Rata-rata per hari" nilai={<Hitung nilai={D.rataHari} tampil={keRata} />} keterangan={`Selama ${D.hariLewat} hari${D.berjalan ? ' berjalan' : ''}`} />
          <Angka label="Angsuran rata-rata" nilai={D.angsuran ? <Hitung nilai={D.angsuran} tampil={keRupiah} /> : '-'} keterangan={D.tenorSering ? `Paling sering ${D.tenorSering} bulan` : 'Tidak ada kredit'} />
        </dl>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <Kartu judul="Motor terlaris" keterangan={`${motor.length} ${rinciMotor === 'motor' ? 'tipe' : 'model'} terjual`} kanan={<Saklar label="Kelompokkan motor" nilai={rinciMotor} onChange={gantiMotor} pilihan={[{ value: 'motor', label: 'Per tipe' }, { value: 'model', label: 'Per model' }]} />}>
            <DaftarUrut key={rinciMotor} peringkat awal={10} baris={motor.map((m) => ({ kunci: m.kunci, nama: m.kunci || 'Belum diisi', unit: m.unit }))} total={totalAbaikan(motor)} dipilih={saring[rinciMotor]} onPilih={atur(rinciMotor)} />
          </Kartu>
          <div className="space-y-6 min-w-0">
            <Kartu judul="Leasing" keterangan="Bagian tiap leasing dan pembelian cash">
              <Leasing daftar={D.leasing} total={totalAbaikan(D.leasing)} sebut={sebutLeasing} dipilih={saring.leasing} onPilih={atur('leasing')} />
            </Kartu>
            <Kartu judul="Per lokasi" keterangan={D.lokasi.some((l) => l.target) ? 'Dibandingkan dengan target' : undefined}>
              <DaftarUrut baris={(tim ? D.lokasi.filter((l) => l.kunci === data.kategori) : D.lokasi).map((l) => ({ kunci: l.kunci, nama: LOKASI[l.kunci], unit: l.unit, bawah: l.target > 0 ? `${persen(l.unit, l.target)}% dari target ${formatRupiah(l.target)} unit${l.kunci === 'BASTK INDUK' && D.marketing.target ? `, Marketing ${D.marketing.unit} dari ${D.marketing.target}` : ''}` : `OTR Rp${rupiahPendek(l.otr)}` }))} total={totalAbaikan(D.lokasi)} dipilih={saring.kategori} onPilih={tim ? undefined : atur('kategori')} />
            </Kartu>
          </div>
          <Kartu judul="Per kecamatan" keterangan={`${D.kecamatan.length} kecamatan, beserta motor yang paling laku di sana`}>
            <DaftarUrut peringkat awal={8} baris={D.kecamatan.map((k) => ({ kunci: k.kunci, nama: judulKata(k.kunci) || 'Belum diisi', unit: k.unit, bawah: k.terlaris }))} total={totalAbaikan(D.kecamatan)} dipilih={saring.kecamatan} onPilih={atur('kecamatan')} />
          </Kartu>
          <Kartu judul="Sales terbaik" keterangan={`${D.sales.filter((s) => s.unit).length}${tim ? ` dari ${D.sales.length}` : ''} nama menjual ${D.berjalan ? 'bulan ini' : `di ${labelBulan(bulan)}`}`}>
            <DaftarUrut peringkat awal={tim ? 20 : 8} baris={D.sales.map((s) => ({ kunci: s.kunci, nama: judulKata(s.kunci) || 'Tanpa nama sales', unit: s.unit, bawah: s.target > 0 && saring.leasing === undefined ? (s.unitTarget >= s.target ? `Target ${s.target} tercapai${catatanPeriode(s)}` : `Kurang ${s.target - s.unitTarget} dari target ${s.target}${catatanPeriode(s)}`) : `OTR Rp${rupiahPendek(s.otr)}` }))} total={totalAbaikan(D.sales)} dipilih={saring.sales} onPilih={atur('sales')} />
          </Kartu>
          <Kartu judul="Pembeli" keterangan={pembeli === 'tenor' ? 'Lama angsuran pembelian kredit' : pembeli === 'warna' ? 'Warna yang dipilih' : 'Pekerjaan nama di STNK'} kanan={<Saklar label="Rincian pembeli" nilai={pembeli} onChange={setPembeli} pilihan={[{ value: 'pekerjaan', label: 'Pekerjaan' }, { value: 'tenor', label: 'Tenor' }, { value: 'warna', label: 'Warna' }]} />}>
            <DaftarUrut key={pembeli} awal={8} baris={PEMBELI[pembeli]} total={pembeli === 'tenor' ? D.kredit : D.unit} kosong="Tidak ada pembelian kredit." />
          </Kartu>
          <Kartu judul="Penjualan terbaru" kanan={!tim && <Link to="/penjualan/data-spa" className="ui-action -mr-2">Data SPA <ArrowRight className="w-3.5 h-3.5" /></Link>}>
            {D.terbaru.length === 0 ? <p className="px-2 py-8 text-center text-sm text-stone-500">Tidak ada data.</p> : (
              <ul className="px-2 divide-y divide-stone-100">
                {D.terbaru.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0"><p className="text-sm font-semibold text-stone-900 truncate">{judulKata(r.pemohon)}</p><p className="mt-0.5 text-[13px] text-stone-500 truncate">{r.jenis_motor}</p></div>
                    <div className="flex-shrink-0 text-right"><p className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-stone-900"><span aria-hidden="true" className={`w-2.5 h-2.5 rounded-[3px] ${warnaLeasing(r.leasing)}`}></span>{sebutLeasing(r.leasing)}</p><p className="mt-0.5 text-[13px] text-stone-500 tabular-nums">{labelTanggal(r.tanggal_bastk)}</p></div>
                  </li>
                ))}
              </ul>
            )}
          </Kartu>
        </div>

        {tren.length > 1 && (
          <Kartu judul="Penjualan per bulan" keterangan="Unit terjual, bulan yang sedang dibuka ditandai">
            <div className="px-2 pt-4"><GrafikBatang label="Penjualan per bulan" tandai={bulan} data={tren.map((t) => ({ kunci: t.bulan, nilai: t.unit, sumbu: labelBulan(t.bulan).slice(0, 3), judul: labelBulan(t.bulan), isi: `${formatRupiah(t.unit)} unit, Rp${rupiahPendek(t.otr)}` }))} /></div>
          </Kartu>
        )}
        {!tim && <p className="text-center"><Link to="/penjualan/laporan" className="ui-action">Buka Laporan Penjualan lengkap <ArrowRight className="w-3.5 h-3.5" /></Link></p>}
      </>
    );
  }

  return (
    <div className="max-w-7xl mx-auto pb-12 space-y-6">
      {kepala}
      {D?.unitSebulan > 0 && (!tim || chip.length > 0) && alat}
      {isi}
      {!tim && <AksesCepat userRole="ADMIN" />}
    </div>
  );
}
