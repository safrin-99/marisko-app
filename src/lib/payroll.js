import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { MESIN, akhirPerMesin, daftarTanggal, hitungBulan, hitungCutiSetahun, kunciHari, susunAturan } from './absensi';
import { JATAH_CUTI, gajiSejakMasuk, hitungGaji, sisaCuti, upahLembur } from './gaji';
import { hitungInsentif } from './insentif';
import { sudahKeluar } from './karyawan';
import { periodeBulan } from './periode';
import { ATURAN_MARKETING, hitungCanvasing, hitungMarketing } from './marketing';

const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const labelBulan = (bulan) => { const [t, b] = bulan.split('-'); return `${NAMA_BULAN[Number(b) - 1]} ${t}`; };
export const labelTanggal = (tanggal) => new Date(`${tanggal}T00:00:00Z`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
export const geserBulan = (bulan, langkah) => { const [t, b] = bulan.split('-').map(Number); return new Date(Date.UTC(t, b - 1 + langkah, 1)).toISOString().slice(0, 7); };

// Bulan yang dipilih diingat selama tab terbuka, supaya sama di semua halaman Payroll
export const bulanTersimpan = () => {
  const b = sessionStorage.getItem('payrollBulan');
  if (/^\d{4}-\d{2}$/.test(b || '')) return b;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
export const simpanBulan = (bulan) => sessionStorage.setItem('payrollBulan', bulan);

// SAKTI: Supabase membatasi 1.000 baris per permintaan; absen sebulan bisa lebih, jadi diambil sampai habis.
export async function ambilSemua(buatQuery) {
  const semua = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await buatQuery().range(dari, dari + 999);
    if (error) throw error;
    semua.push(...data);
    if (data.length < 1000) return semua;
  }
}

export const pesanGagal = (error, cadangan) => {
  if (!navigator.onLine) return 'Tidak ada koneksi internet. Periksa koneksi lalu coba lagi.';
  if (error?.message?.includes('TERKUNCI')) return 'Gaji bulan ini sudah dikunci. Buka kuncinya di Gaji Bulanan dulu.';
  if (error?.code === '23505') return 'Ada nama karyawan yang sudah terdaftar. Pilih nama yang sudah ada, jangan ditambah sebagai karyawan baru.';
  return cadangan;
};

// Target penjualan yang berlaku: bulan itu sendiri, atau bulan terakhir sebelumnya yang sudah diatur. Kosong bila belum pernah diatur.
export async function muatTarget(bulan) {
  const { data, error } = await supabase.from('penjualan_target').select('bulan, kategori, target').lte('bulan', `${bulan}-01`).order('bulan', { ascending: false }).limit(4);
  if (error) throw error;
  return data.filter((x) => x.bulan === data[0].bulan);
}

export const muatKaryawan = () => ambilSemua(() => supabase.from('karyawan').select('id, nama, jabatan, tanggal_masuk, tanggal_keluar, status_kerja').order('nama').order('id'));

// Muat data satu halaman dan muat ulang saat `kunci` (bulan/tahun) berganti. `muat` harus fungsi tetap di luar komponen.
export function useMuat(muat, kunci) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [gagal, setGagal] = useState(false);
  const muatUlang = useCallback(async (masihDipakai = () => true) => {
    setIsLoading(true);
    try {
      const hasil = await muat(kunci);
      if (!masihDipakai()) return; // bulan sudah diganti sebelum jawaban datang
      setData(hasil); setGagal(false);
    } catch { if (!masihDipakai()) return; setGagal(true); }
    setIsLoading(false);
  }, [muat, kunci]);
  useEffect(() => {
    let aktif = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data bulan lama tidak boleh terlihat di bulan baru
    setData(null);
    muatUlang(() => aktif);
    return () => { aktif = false; };
  }, [muatUlang]);
  return { data, isLoading, gagal, muatUlang };
}

// Kelompok jam kerja dan jabatan anggotanya. kelompokUntuk(jabatan) = kelompoknya, atau kelompok bawaan
export async function muatJamKerja() {
  const [kelompok, jabatan] = await Promise.all([
    ambilSemua(() => supabase.from('jam_kerja').select('*').order('urutan').order('nama')),
    ambilSemua(() => supabase.from('jam_kerja_jabatan').select('jabatan, jam_kerja_id').order('jabatan')),
  ]);
  const milik = Object.fromEntries(jabatan.map((j) => [j.jabatan, j.jam_kerja_id])), bawaan = kelompok.find((k) => k.bawaan);
  return { kelompok, kelompokUntuk: (nama) => kelompok.find((k) => k.id === milik[rapiJabatan(nama)]) || bawaan };
}
export const rapiJabatan = (nama) => (nama || '').trim().toUpperCase();

// Isi PilihanDropdown untuk memilih karyawan
export const opsiKaryawan = (karyawan) => karyawan.map((k) => ({ value: k.id, label: k.nama, keterangan: k.jabatan }));

// Kunci yang masih berlaku untuk satu bulan (tanggal awal bulan), atau null
export async function muatKunci(awal) {
  const { data, error } = await supabase.from('payroll_kunci').select('id, rincian, dikunci_pada').eq('bulan', awal).is('dibuka_pada', null);
  if (error) throw error;
  return data[0] || null;
}

// Sampai tanggal berapa bulan ini dihitung, dan mulai tanggal berapa penjualannya
export async function muatPeriode(bulan) {
  const { data, error } = await supabase.from('payroll_tutup').select('bulan, tanggal').in('bulan', [bulan, geserBulan(bulan, -1)].map((b) => `${b}-01`));
  if (error) throw error;
  return periodeBulan(bulan, Object.fromEntries(data.map((d) => [d.bulan.slice(0, 7), d.tanggal])));
}

export const teksBelumLengkap = (a) => { const m = MESIN.find((x) => x.value === a.mesin).label; return a.sore ? `Absen ${m} baru sampai ${labelTanggal(a.tanggal)}` : `Absen ${m} ${labelTanggal(a.tanggal)} ditarik sebelum jam pulang`; };

// Semua bahan absen untuk satu rentang tanggal: dipakai Rekap Absen, Gaji Bulanan, dan Rekap Cuti
export async function muatAbsen(awal, akhir) {
  const satuBulan = awal.slice(0, 7) === akhir.slice(0, 7); // setahun (Rekap Cuti) tidak memakai tutup buku
  const [karyawan, master, mesin, jam, koreksi, hari, cuti, dasar, kunci, jamKerja, periode] = await Promise.all([
    muatKaryawan(),
    ambilSemua(() => supabase.from('payroll_master').select('karyawan_id, gaji_pokok, pot_bpjs').order('karyawan_id')),
    ambilSemua(() => supabase.from('absensi_mesin').select('mesin, id_mesin, karyawan_id').order('mesin').order('id_mesin')),
    ambilSemua(() => supabase.from('absensi_jam').select('mesin, id_mesin, tanggal, jam').gte('tanggal', awal).lte('tanggal', akhir).order('tanggal').order('mesin').order('id_mesin')),
    ambilSemua(() => supabase.from('absensi_koreksi').select('karyawan_id, tanggal, kode_hari, pagi, siang, sore, catatan').gte('tanggal', awal).lte('tanggal', akhir).order('tanggal').order('karyawan_id')),
    ambilSemua(() => supabase.from('absensi_hari').select('tanggal, libur, toleransi_pagi, toleransi_siang, toleransi_sore, keterangan').gte('tanggal', awal).lte('tanggal', akhir).order('tanggal')),
    ambilSemua(() => supabase.from('cuti_history').select('noCuti, namaPegawai, jenisCuti, tglMulai, tglSelesai').eq('status', 'DISETUJUI').lte('tglMulai', akhir).gte('tglSelesai', awal).order('noCuti')),
    ambilSemua(() => supabase.from('payroll_bulan').select('karyawan_id, dasar, keterangan').eq('bulan', awal).order('karyawan_id')),
    muatKunci(awal),
    muatJamKerja(),
    satuBulan ? muatPeriode(awal.slice(0, 7)) : null,
  ]);

  const gaji = Object.fromEntries(master.map((m) => [m.karyawan_id, m]));
  const pemilik = Object.fromEntries(mesin.map((m) => [`${m.mesin}-${m.id_mesin}`, m.karyawan_id]));
  const mesinOrang = {};
  for (const m of mesin) if (m.karyawan_id) mesinOrang[m.karyawan_id] = [...(mesinOrang[m.karyawan_id] || []), m.mesin];
  const jamOrang = {};
  for (const j of jam) {
    const id = pemilik[`${j.mesin}-${j.id_mesin}`];
    if (id) jamOrang[kunciHari(id, j.tanggal)] = [...(jamOrang[kunciHari(id, j.tanggal)] || []), ...j.jam].sort();
  }
  const idNama = Object.fromEntries(karyawan.map((k) => [k.nama.trim().toUpperCase(), k.id]));
  const cutiOrang = {}, cutiTanpaOrang = new Set();
  const bulanan = [];
  for (let b = awal.slice(0, 7); b <= akhir.slice(0, 7); b = geserBulan(b, 1)) bulanan.push(...daftarTanggal(b));
  for (const c of cuti) {
    const id = idNama[(c.namaPegawai || '').trim().toUpperCase()];
    if (!id) { cutiTanpaOrang.add(c.namaPegawai); continue; }
    bulanan.filter((t) => t >= c.tglMulai && t <= c.tglSelesai).forEach((t) => { cutiOrang[kunciHari(id, t)] = c.jenisCuti; });
  }
  return {
    // Yang baru mulai kerja setelah rentang ini belum ikut
    orang: karyawan.filter((k) => !(k.tanggal_masuk > akhir)).map((k) => ({ ...k, punyaGaji: Boolean(gaji[k.id]), keluar: sudahKeluar(k, awal), aktif: Boolean(gaji[k.id]) && !sudahKeluar(k, awal), status_kerja: k.status_kerja || 'TETAP', belumStatus: !k.status_kerja, gaji: gaji[k.id]?.gaji_pokok || 0, bpjs: gaji[k.id]?.pot_bpjs || 0, tanpaMesin: !mesinOrang[k.id], aturan: susunAturan(jamKerja.kelompokUntuk(k.jabatan), k.status_kerja || 'TETAP') })),
    jam: jamOrang,
    mesinOrang,
    akhirMesin: akhirPerMesin(jam),
    mesinAda: [...new Set(jam.map((j) => j.mesin))],
    mesinTerpasang: [...new Set(mesin.filter((m) => m.karyawan_id).map((m) => m.mesin))],
    koreksi: Object.fromEntries(koreksi.map((k) => [kunciHari(k.karyawan_id, k.tanggal), k])),
    hari: Object.fromEntries(hari.map((h) => [h.tanggal, h])),
    cuti: cutiOrang,
    cutiTanpaOrang: [...cutiTanpaOrang],
    dasar: Object.fromEntries(dasar.map((d) => [d.karyawan_id, d])),
    terkunci: Boolean(kunci),
    tutup: periode?.tutup,
  };
}

const kolomJam = (l) => ({ ...l, mulai: l.mulai.slice(0, 5), selesai: l.selesai.slice(0, 5) });
export const muatLembur = async (awal) => (await ambilSemua(() => supabase.from('payroll_lembur').select('id, karyawan_id, tanggal, mulai, selesai, tarif, keterangan').eq('bulan', awal).order('tanggal').order('id'))).map(kolomJam);

// Insentif satu bulan, dihitung dari Data SPA sejak tutup buku bulan lalu sampai tutup buku bulan ini
export async function muatInsentif(bulan) {
  const periode = await muatPeriode(bulan);
  const [baris, sales, tarif, aturan] = await Promise.all([
    ambilSemua(() => supabase.from('spa_penjualan').select('id, kategori, nama_sales, jenis_motor, unit').gte('tanggal_bastk', periode.jualAwal).lte('tanggal_bastk', periode.tutup).order('id')),
    ambilSemua(() => supabase.from('penjualan_sales').select('nama, karyawan_id, bagian, target, masa_kerja').order('nama')),
    ambilSemua(() => supabase.from('insentif_tarif').select('jenis_motor, tarif_cs, tarif_marketing').order('jenis_motor')),
    ambilSemua(() => supabase.from('insentif_aturan').select('kelompok, tingkat').order('kelompok')),
  ]);
  const tingkat = Object.fromEntries(aturan.map((a) => [a.kelompok, a.tingkat]));
  return { ...hitungInsentif({ baris, sales, tarif, aturan: tingkat }), adaPenjualan: baris.length > 0, periode, baris, sales, tarif, aturan: tingkat };
}

// Nominal dan jadwal Marketing satu periode. Canvasing setelah tutup buku ikut bulan berikutnya, sama dengan penjualan
export async function muatJadwalMarketing(periode) {
  const [aturan, jadwal] = await Promise.all([
    supabase.from('marketing_aturan').select('reward, minimal_unit, pot_tanpa_ktp, pot_tidak_ikut, tambah_pengganti, minimal_poin').maybeSingle(),
    ambilSemua(() => supabase.from('marketing_jadwal').select('id, jenis, tanggal, tempat, peserta:marketing_jadwal_peserta(urut, karyawan_id, nama_lain, hasil, pengganti_id, pengganti_hasil, keterangan)').gte('tanggal', periode.jualAwal).lte('tanggal', periode.tutup).order('tanggal').order('tempat').order('id')),
  ]);
  if (aturan.error) throw aturan.error;
  return { aturan: { ...ATURAN_MARKETING, ...aturan.data }, jadwal: jadwal.map((j) => ({ ...j, peserta: [...j.peserta].sort((a, b) => a.urut - b.urut) })) };
}

// Semua bahan menu Marketing dan ekspornya
export async function muatMarketing(bulan) {
  const tgl = daftarTanggal(bulan), awal = tgl[0], insentif = await muatInsentif(bulan);
  const [absen, { aturan, jadwal }, poin, karyawan] = await Promise.all([
    muatAbsen(awal, tgl.at(-1)), muatJadwalMarketing(insentif.periode),
    ambilSemua(() => supabase.from('marketing_poin').select('karyawan_id, poin').eq('bulan', awal).order('karyawan_id')),
    muatKaryawan(),
  ]);
  const { hari, baris, catatan } = hitungBulan(absen, bulan, absen.orang.filter((o) => !o.keluar));
  const kanvas = hitungCanvasing(jadwal, aturan);
  // Nama panggilan di Data SPA dipakai di laporan, seperti di Excel dealer
  const panggilan = Object.fromEntries(insentif.sales.filter((s) => s.karyawan_id).map((s) => [s.karyawan_id, s.nama]));
  const target = {};
  for (const s of insentif.sales) if (s.karyawan_id && s.target) target[s.karyawan_id] = Math.max(target[s.karyawan_id] || 0, s.target);
  return { periode: insentif.periode, aturan, jadwal, kanvas, hari, catatan, karyawan, panggilan, target, terkunci: absen.terkunci, adaAbsen: Object.keys(absen.jam).length > 0, poin: Object.fromEntries(poin.map((p) => [p.karyawan_id, p.poin])), baris: hitungMarketing({ baris, insentif: insentif.perKaryawan, kanvas, aturan }) };
}

// Lokasi sales yang belum menjual bulan ini: penjualan terakhirnya, lalu mesin absennya. { nama: kategori }
export async function muatLokasiSales(sales) {
  if (!sales.length) return {};
  const [jual, mesin] = await Promise.all([
    ambilSemua(() => supabase.from('spa_penjualan').select('id, nama_sales, kategori, tanggal_bastk').in('nama_sales', sales.map((s) => s.nama)).order('tanggal_bastk').order('id')),
    ambilSemua(() => supabase.from('absensi_mesin').select('mesin, id_mesin, nama_mesin, karyawan_id').order('mesin').order('id_mesin')),
  ]);
  const dariMesin = sales.flatMap((s) => mesin.filter((m) => m.mesin === 'POS' && (s.karyawan_id ? m.karyawan_id === s.karyawan_id : m.nama_mesin === s.nama)).map(() => [s.nama, 'BASTK POS BUOL']));
  return Object.fromEntries([...dariMesin, ...jual.map((r) => [r.nama_sales, r.kategori])]);
}

// Cuti setahun per karyawan: per bulan, jatah, sisa, dan nilainya bila dibayarkan. Dipakai Rekap Cuti dan laporan Excel.
export async function muatCutiSetahun(tahun) {
  const [absen, atur] = await Promise.all([
    muatAbsen(`${tahun}-01-01`, `${tahun}-12-31`),
    ambilSemua(() => supabase.from('payroll_cuti').select('karyawan_id, jatah, dipakai_lain, keterangan').eq('tahun', tahun).order('karyawan_id')),
  ]);
  const khusus = Object.fromEntries(atur.map((a) => [a.karyawan_id, a]));
  const orang = absen.orang.filter((o) => !o.keluar);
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

// Semua bahan laporan bulanan (Rekap Absen, Lembur, Rekap Cuti, List gaji) untuk ekspor Excel
export async function muatLaporan(bulan) {
  const tgl = daftarTanggal(bulan);
  const [absen, gaji, lembur, cuti, insentif] = await Promise.all([muatAbsen(tgl[0], tgl.at(-1)), muatGaji(bulan), muatLembur(tgl[0]), muatCutiSetahun(Number(bulan.slice(0, 4))), muatInsentif(bulan)]);
  return { absen, gaji, lembur, cuti: cuti.baris, insentif };
}

// Gaji satu bulan ('YYYY-MM'). Terkunci = angka yang disimpan saat dikunci, tidak dihitung ulang.
export async function muatGaji(bulan) {
  const tgl = daftarTanggal(bulan), awal = tgl[0], akhirTahun = bulan.endsWith('-12');
  const [kunci, absen, lembur, isian, insentif, cuti] = await Promise.all([
    muatKunci(awal), muatAbsen(awal, tgl.at(-1)), muatLembur(awal),
    ambilSemua(() => supabase.from('payroll_gaji').select('*').eq('bulan', awal).order('karyawan_id')),
    muatInsentif(bulan),
    akhirTahun ? muatCutiSetahun(Number(bulan.slice(0, 4))) : null,
  ]);
  if (kunci) return { kunci, baris: kunci.rincian.map((r) => ({ ...r, otomatis: {}, isian: {} })), peringatan: [], periode: insentif.periode };

  const { periode } = insentif, tglGaji = tgl.filter((t) => t <= periode.tutup);
  const { aturan: aturanMkt, jadwal } = await muatJadwalMarketing(periode), kanvas = hitungCanvasing(jadwal, aturanMkt);
  const isianOrang = Object.fromEntries(isian.map((g) => [g.karyawan_id, g]));
  const upah = {};
  for (const l of lembur) upah[l.karyawan_id] = (upah[l.karyawan_id] || 0) + upahLembur(l);
  // Karyawan yang sudah berhenti tetap ikut bila bulan ini masih ada lembur, insentif, atau isian gajinya
  const orang = absen.orang.filter((o) => o.aktif || upah[o.id] || insentif.perKaryawan[o.id]?.total || kanvas[o.id] || isianOrang[o.id]);
  const { baris: rekap, catatan } = hitungBulan(absen, bulan, orang);
  const mkt = Object.fromEntries(hitungMarketing({ baris: rekap, insentif: insentif.perKaryawan, kanvas, aturan: aturanMkt }).map((m) => [m.o.id, m]));
  // SAKTI: Sisa cuti setahun dibayar sekali, di gaji Desember. Yang sudah berhenti tidak dibayar, sama dengan Rekap Cuti.
  const sisaCutiOrang = Object.fromEntries((cuti?.baris || []).filter((o) => !sudahKeluar(o, tgl.at(-1))).map((o) => [o.id, o.dibayar]));
  const baris = rekap.map(({ o, n, kode }) => {
    const otomatis = { gaji_pokok: gajiSejakMasuk(o.gaji, tglGaji, o.tanggal_masuk, o.tanggal_keluar).gaji, lembur: upah[o.id] || 0, insentif_penjualan: insentif.perKaryawan[o.id]?.total || 0, reward_kehadiran: mkt[o.id]?.reward.nilai || 0, uang_canvasing: kanvas[o.id]?.tambah || 0, sisa_cuti: sisaCutiOrang[o.id] || 0, pot_lain: kanvas[o.id]?.potong || 0, pot_bpjs: o.bpjs, pot_izin: n.potIzin, pot_alpa: n.potAlpa, pot_telat: n.potTelat };
    const manual = isianOrang[o.id] || {};
    return { karyawan_id: o.id, nama: o.nama, jabatan: o.jabatan, status_kerja: o.status_kerja, ...hitungGaji(otomatis, manual), otomatis, isian: manual, periksa: kode.filter((h) => h.periksa).length };
  });

  const rewardTunda = Object.values(mkt).filter((m) => m.reward.status === 'BELUM PASTI').map((m) => m.o.nama);
  const adaAbsen = Object.keys(absen.jam).length > 0;
  const kurang = MESIN.filter((m) => absen.mesinTerpasang.includes(m.value) && !absen.mesinAda.includes(m.value)).map((m) => m.label);
  const periksa = baris.reduce((t, b) => t + b.periksa, 0);
  const tanpaGaji = absen.orang.filter((o) => !o.punyaGaji && !o.tanpaMesin && !o.keluar).map((o) => o.nama);
  const minus = baris.filter((b) => b.bersih < 0).map((b) => b.nama);
  const tengahBulan = orang.filter((o) => o.gaji > 0 && (o.tanggal_masuk > awal || (o.tanggal_keluar && o.tanggal_keluar < periode.tutup)) && isianOrang[o.id]?.gaji_pokok == null).map((o) => { const m = gajiSejakMasuk(o.gaji, tglGaji, o.tanggal_masuk, o.tanggal_keluar); return `${o.nama} (${[o.tanggal_masuk > awal && `mulai ${labelTanggal(o.tanggal_masuk)}`, o.tanggal_keluar && o.tanggal_keluar < periode.tutup && `terakhir ${labelTanggal(o.tanggal_keluar)}`].filter(Boolean).join(', ')}, ${m.hari} dari ${m.sebulan} hari)`; });
  const belumLengkap = insentif.orang.filter((o) => o.kurang.length).map((o) => o.nama[0]);
  // Di slip lama, gaji % dan bonus target pernah ditulis sebagai gaji pokok
  const bonusDanPokok = baris.filter((b) => b.gaji_pokok > 0 && b.isian.insentif_penjualan == null && insentif.perKaryawan[b.karyawan_id]?.bonus > 0 && insentif.perKaryawan[b.karyawan_id].bagian !== 'STAF').map((b) => b.nama);
  const peringatan = [
    !insentif.adaPenjualan && { teks: `Penjualan ${labelBulan(bulan)} belum diimpor, jadi insentif otomatis masih nol.`, ke: '/penjualan/impor', tautan: 'Impor Excel' },
    belumLengkap.length > 0 && { teks: `Insentif belum lengkap: ${belumLengkap.join(', ')}.`, ke: '/penjualan/insentif', tautan: 'Buka Insentif' },
    bonusDanPokok.length > 0 && { teks: `Mendapat gaji pokok sekaligus gaji % atau bonus target: ${bonusDanPokok.join(', ')}. Pastikan gaji pokoknya bukan gaji % yang ditulis di slip lama, supaya tidak dibayar dua kali.`, ke: '/payroll/master', tautan: 'Buka Master Gaji' },
    !adaAbsen && { teks: `Absen ${labelBulan(bulan)} belum diunggah, jadi potongan izin, alpa, dan telat masih nol.`, ke: '/payroll/absensi', tautan: 'Unggah absen' },
    adaAbsen && kurang.length > 0 && { teks: `Absen ${kurang.join(' dan ')} belum diunggah.`, ke: '/payroll/absensi', tautan: 'Unggah absen' },
    ...catatan.belumLengkap.map((a) => ({ teks: `${teksBelumLengkap(a)}, jadi sisanya belum terhitung.`, ke: '/payroll/absensi', tautan: 'Unggah absen' })),
    catatan.belumAda.length > 0 && { teks: `Absen baru sampai ${labelTanggal(catatan.sampai)}. Unggah ulang setelah bulan selesai.`, ke: '/payroll/absensi', tautan: 'Unggah absen' },
    rewardTunda.length > 0 && { teks: `Reward kehadiran belum dihitung karena absennya belum diputuskan: ${rewardTunda.join(', ')}.`, ke: '/payroll/rekap', tautan: 'Buka Rekap Absen' },
    periksa > 0 && { teks: `${periksa} absen kosong belum diputuskan dan belum dipotong.`, ke: '/payroll/rekap', tautan: 'Buka Rekap Absen' },
    akhirTahun && { teks: 'Gaji Sisa Cuti dibayar di gaji Desember dan diambil dari Rekap Cuti. Pastikan jatah dan cuti yang terpakai sudah benar sebelum gaji dikunci.', ke: '/payroll/cuti', tautan: 'Buka Rekap Cuti' },
    tengahBulan.length > 0 && { teks: `Gaji pokok dihitung selama masa kerja: ${tengahBulan.join('; ')}. Ubah lewat Isi bila dibayar berbeda.` },
    tanpaGaji.length > 0 && { teks: `Tidak ikut dihitung karena gajinya belum diisi: ${tanpaGaji.join(', ')}.`, ke: '/payroll/master', tautan: 'Buka Master Gaji' },
    minus.length > 0 && { teks: `Potongan lebih besar dari penerimaan: ${minus.join(', ')}.` },
  ].filter(Boolean);
  return { kunci: null, baris, peringatan, periode };
}
