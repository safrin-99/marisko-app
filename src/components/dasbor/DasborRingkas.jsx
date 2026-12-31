import React, { useState, useEffect, useRef } from 'react';
import { Receipt, Banknote, Activity, ScrollText, RefreshCw, AlertCircle, CalendarDays, ClipboardSignature, TrendingUp, TrendingDown, CheckCircle, XCircle, Clock } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import AksesCepat from './AksesCepat';
import { GrafikBatang, Kartu } from './Bagian';

// SAKTI: Dasbor untuk KEUANGAN, POS, dan KARYAWAN: kwitansi, aktivitas terbaru, dan akses cepat. Data penjualan tidak ada di sini
// karena database hanya mengizinkan ADMIN membacanya.
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const JUMLAH_BULAN = 6;
const TABEL = { kredit: 'kwitansi_history', cash: 'kwitansi_cash_history', indent: 'kwitansi_indent_history' };
const KARTU = [
  { kunci: 'kredit', label: 'Kwitansi Kredit' },
  { kunci: 'cash', label: 'Kwitansi Cash' },
  { kunci: 'indent', label: 'Kwitansi Indent' },
];

const kurangiGerak = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const formatAngka = (n) => Number(n || 0).toLocaleString('id-ID');

// Angka bergerak dari nilai yang sedang tampil ke nilai barunya: dari 0 saat halaman dibuka,
// dari angka lama saat Refresh (langsung nilai akhir bila "kurangi gerak")
function useHitungNaik(target) {
  const [nilai, setNilai] = useState(0);
  const terakhir = useRef(0);
  useEffect(() => {
    if (kurangiGerak()) { terakhir.current = target; return undefined; }
    const dari = terakhir.current;
    let mulai = null;
    let id;
    const langkah = (waktu) => {
      if (mulai === null) mulai = waktu;
      const p = Math.min(1, (waktu - mulai) / 900);
      const v = Math.round(dari + (target - dari) * (1 - (1 - p) ** 3));
      terakhir.current = v;
      setNilai(v);
      if (p < 1) id = requestAnimationFrame(langkah);
    };
    id = requestAnimationFrame(langkah);
    return () => cancelAnimationFrame(id);
  }, [target]);
  return kurangiGerak() ? target : nilai;
}

// bulanIni = tanggal 1 s.d. hari ini; pembanding = tanggal yang sama di bulan lalu (adil untuk bulan yang masih berjalan)
function KartuAngka({ label, total, bulanIni, pembanding, labelPembanding, tanpaData }) {
  const tampil = useHitungNaik(tanpaData ? 0 : total);
  const persen = pembanding > 0 ? Math.round(((bulanIni - pembanding) / pembanding) * 100) : null;
  return (
    <div className="ui-card p-5 sm:p-6">
      <p className="text-[13px] font-medium text-stone-600">{label}</p>
      <p className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-stone-900 tabular-nums">{tanpaData ? '-' : formatAngka(tampil)}</p>
      <div className="mt-2 flex flex-col gap-1 text-xs text-stone-500">
        <span className="tabular-nums">{tanpaData ? '\u00a0' : `${formatAngka(bulanIni)} bulan ini`}</span>
        {!tanpaData && persen !== null && (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span className={persen > 0 ? 'ui-badge-success' : persen < 0 ? 'ui-badge-danger' : 'ui-badge-neutral'} title={`${labelPembanding}: ${formatAngka(pembanding)}`}>
              {persen > 0 ? <TrendingUp className="w-3 h-3" /> : persen < 0 ? <TrendingDown className="w-3 h-3" /> : null}
              {persen > 0 ? '+' : ''}{persen}%
            </span>
            dari {labelPembanding}
          </span>
        )}
      </div>
    </div>
  );
}

const BADGE_CUTI = {
  DISETUJUI: { kelas: 'ui-badge-success', icon: CheckCircle, teks: 'Disetujui' },
  DITOLAK: { kelas: 'ui-badge-danger', icon: XCircle, teks: 'Ditolak' },
  DIPROSES: { kelas: 'ui-badge-warning', icon: Clock, teks: 'Diproses' },
};

export default function DasborRingkas({ adminName, userRole }) {
  const [stats, setStats] = useState({ kredit: 0, cash: 0, indent: 0 });
  const [bulanan, setBulanan] = useState([]);
  const [pembanding, setPembanding] = useState({ label: '', catatan: '' });
  const [recentActivities, setRecentActivities] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [diperbarui, setDiperbarui] = useState(null);

  const fetchDashboardData = async () => {
    // Pesan gagal sengaja tidak dihapus di sini: tetap tampil (dengan tombol berputar) selama mencoba lagi
    setIsLoading(true);

    if (!navigator.onLine) {
      setErrorMsg('Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.');
      setIsLoading(false);
      return;
    }

    // Batas 6 bulan terakhir (termasuk bulan berjalan), menurut jam perangkat
    const sekarang = new Date();
    const awal = (mundur) => new Date(sekarang.getFullYear(), sekarang.getMonth() - mundur, 1);
    const rentang = Array.from({ length: JUMLAH_BULAN }, (_, i) => {
      const mundur = JUMLAH_BULAN - 1 - i;
      return { label: BULAN[awal(mundur).getMonth()], mulai: awal(mundur).toISOString(), akhir: awal(mundur - 1).toISOString() };
    });
    // Pembanding adil untuk bulan berjalan: tanggal 1 s.d. jam yang sama di bulan lalu
    const hariTerakhirBulanLalu = new Date(sekarang.getFullYear(), sekarang.getMonth(), 0).getDate();
    const batasLalu = new Date(sekarang.getFullYear(), sekarang.getMonth() - 1, Math.min(sekarang.getDate(), hariTerakhirBulanLalu), sekarang.getHours(), sekarang.getMinutes(), sekarang.getSeconds());
    const periodeLalu = { mulai: awal(1).toISOString(), akhir: batasLalu.toISOString() };
    const hitung = (tabel, r) => {
      const q = supabase.from(tabel).select('*', { count: 'exact', head: true });
      return r ? q.gte('created_at', r.mulai).lt('created_at', r.akhir) : q;
    };

    try {
      const kunciTabel = Object.keys(TABEL);
      const [totalRes, pembandingRes, bulanRes, recentRes] = await Promise.all([
        Promise.all(kunciTabel.map((k) => hitung(TABEL[k]))),
        Promise.all(kunciTabel.map((k) => hitung(TABEL[k], periodeLalu))),
        Promise.all(kunciTabel.map((k) => Promise.all(rentang.map((r) => hitung(TABEL[k], r))))),
        Promise.all([
          supabase.from('kwitansi_history').select('noInvoice, diterimaDari, created_at').order('created_at', { ascending: false }).limit(6),
          supabase.from('kwitansi_cash_history').select('noInvoice, diterimaDari, created_at').order('created_at', { ascending: false }).limit(6),
          supabase.from('kwitansi_indent_history').select('noInvoice, diterimaDari, created_at').order('created_at', { ascending: false }).limit(6),
          supabase.from('nota_history').select('no_invoice, penerima, kategori, created_at').order('created_at', { ascending: false }).limit(6),
          supabase.from('cuti_history').select('noCuti, namaPegawai, status, created_at').order('created_at', { ascending: false }).limit(6),
        ]),
      ]);

      // Semua permintaan gagal = server tidak terjangkau. Tabel yang tidak boleh dibaca role ini tampil 0, seperti sebelumnya.
      const semua = [...totalRes, ...pembandingRes, ...bulanRes.flat(), ...recentRes];
      if (semua.every((r) => r.error)) throw new Error('Semua permintaan gagal');

      const [resKredit, resCash, resIndent, resNota, resCuti] = recentRes;
      const activities = [];
      if (resKredit.data) activities.push(...resKredit.data.map((d) => ({ id: d.noInvoice, type: 'Kwitansi Kredit', customer: d.diterimaDari, time: d.created_at, status: 'Sukses', icon: Receipt })));
      if (resCash.data) activities.push(...resCash.data.map((d) => ({ id: d.noInvoice, type: 'Kwitansi Cash', customer: d.diterimaDari, time: d.created_at, status: 'Sukses', icon: Banknote })));
      if (resIndent.data) activities.push(...resIndent.data.map((d) => ({ id: d.noInvoice, type: 'Kwitansi Indent', customer: d.diterimaDari, time: d.created_at, status: 'Sukses', icon: ClipboardSignature })));
      if (resCuti.data) activities.push(...resCuti.data.map((d) => ({ id: d.noCuti, type: 'Pengajuan Cuti', customer: d.namaPegawai, time: d.created_at, status: BADGE_CUTI[d.status] ? d.status : 'DIPROSES', icon: CalendarDays })));
      if (resNota.data) activities.push(...resNota.data.map((d) => ({ id: d.no_invoice, type: `Nota ${d.kategori}`, customer: d.penerima || 'BIAYA OPERASIONAL', time: d.created_at, status: 'Sukses', icon: ScrollText })));
      activities.sort((a, b) => new Date(b.time) - new Date(a.time));

      setStats(Object.fromEntries(kunciTabel.map((k, i) => [k, totalRes[i].count || 0])));
      setPembanding({
        ...Object.fromEntries(kunciTabel.map((k, i) => [k, pembandingRes[i].count || 0])),
        label: `${awal(1).getDate()}–${batasLalu.getDate()} ${BULAN[batasLalu.getMonth()]}`,
        catatan: `${BULAN[sekarang.getMonth()]} dihitung sampai hari ini (${sekarang.getDate()} ${BULAN[sekarang.getMonth()]}).`,
      });
      setBulanan(rentang.map((r, i) => {
        const per = Object.fromEntries(kunciTabel.map((k, j) => [k, bulanRes[j][i].count || 0]));
        return { label: r.label, ...per, kwitansi: per.kredit + per.cash + per.indent };
      }));
      setRecentActivities(activities);
      setDiperbarui(new Date());
      setErrorMsg('');
    } catch (e) {
      console.error('Gagal load data dashboard', e);
      setErrorMsg('Gagal terhubung ke server database.');
    }
    setIsLoading(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat data sekali saat halaman dibuka
    fetchDashboardData();
  }, []);

  const timeAgo = (dateString) => {
    const diff = Math.floor((new Date() - new Date(dateString)) / 1000);
    if (diff < 60) return `${diff} detik yang lalu`;
    if (diff < 3600) return `${Math.floor(diff / 60)} menit yang lalu`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} jam yang lalu`;
    return `${Math.floor(diff / 86400)} hari yang lalu`;
  };

  const bulanIni = bulanan[bulanan.length - 1] || {};
  const hariIni = new Date();
  // Blok "Memuat data..." hanya saat pertama dibuka; saat Refresh isi lama tetap tampil agar halaman tidak melompat
  const muatAwal = isLoading && bulanan.length === 0;
  // Saat gagal, pesan muncul sekali di atas dan daerah data tidak ditampilkan (seperti AkunPanel mengganti isinya)
  const gagal = Boolean(errorMsg);

  return (
    <div className="max-w-6xl mx-auto pb-12 space-y-6">

      <div>
        <h2 className="ui-page-title">Ringkasan {BULAN_PANJANG[hariIni.getMonth()]} {hariIni.getFullYear()}</h2>
        <p className="ui-page-subtitle">Selamat datang, {adminName}</p>
      </div>

      <AksesCepat userRole={userRole} />

      {errorMsg && (
        <div className="ui-alert-danger">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button onClick={fetchDashboardData} disabled={isLoading} className="ui-btn-sm">
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      )}

      {!gagal && (<>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6">
        {KARTU.map((k) => (
          <KartuAngka
            key={k.kunci}
            label={k.label}
            total={stats[k.kunci]}
            bulanIni={bulanIni[k.kunci] || 0}
            pembanding={pembanding[k.kunci] || 0}
            labelPembanding={pembanding.label}
            tanpaData={muatAwal}
          />
        ))}
      </div>

      {bulanan.some((b) => b.kwitansi) && (
        <Kartu judul="Kwitansi 6 bulan terakhir" keterangan={`Gabungan Kredit, Cash, dan Indent. ${pembanding.catatan}`}>
          <div className="px-2 pt-4"><GrafikBatang label="Kwitansi 6 bulan terakhir" data={bulanan.map((b) => ({ kunci: b.label, nilai: b.kwitansi, sumbu: b.label, judul: b.label, isi: `${formatAngka(b.kwitansi)} kwitansi` }))} /></div>
        </Kartu>
      )}
      </>)}

        {/* AKTIVITAS TERBARU */}
        {!gagal && (
        <div className="ui-card flex flex-col overflow-hidden">
          <div className="ui-card-header">
            <h3 className="ui-card-title"><Activity className="w-4 h-4 text-stone-500" /> Aktivitas Terbaru</h3>
            <div className="flex items-center gap-3">
              {diperbarui && (
                <span className="text-xs text-stone-500 tabular-nums" title="Data diambil dari database saat halaman dibuka atau Refresh">
                  Diperbarui {diperbarui.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
              <button onClick={fetchDashboardData} disabled={isLoading} className="ui-btn-sm">
                <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>
          </div>

          <div className="flex-1">
            {muatAwal ? (
              <div className="flex flex-col items-center justify-center text-stone-500 py-10">
                <RefreshCw className="w-6 h-6 animate-spin mb-3 text-stone-400" />
                <p className="text-sm">Memuat data...</p>
              </div>
            ) : recentActivities.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-stone-500 py-10">
                <Activity className="w-6 h-6 mb-3 text-stone-400" />
                <p className="text-sm">Belum ada aktivitas terekam.</p>
              </div>
            ) : (
              <div className="w-full divide-y divide-stone-100">
                {recentActivities.slice(0, 6).map((act, idx) => {
                  const ActIcon = act.icon;
                  const badgeCuti = BADGE_CUTI[act.status];
                  const BadgeIcon = badgeCuti?.icon;
                  return (
                    <div
                      key={`${act.type}-${act.id}-${idx}`}
                      className="ui-tr flex items-center justify-between gap-4 px-5 py-3"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-9 h-9 bg-stone-100 rounded-lg flex items-center justify-center flex-shrink-0 text-stone-600">
                          <ActIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-semibold text-sm text-stone-900 truncate">{act.customer}</h4>
                          <div className="ui-meta flex-wrap">
                            <span className="w-full sm:w-auto font-medium text-stone-700">{act.type}</span><span className="hidden sm:inline">•</span><span className="truncate">{timeAgo(act.time)}</span>
                          </div>
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="ui-docno">{act.id}</div>
                        {badgeCuti && (
                          <div className={`mt-1 ${badgeCuti.kelas}`}>
                            <BadgeIcon className="w-3 h-3" /> {badgeCuti.teks}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        )}
    </div>
  );
}
