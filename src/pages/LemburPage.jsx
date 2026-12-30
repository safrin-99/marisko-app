import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Edit, Trash2, Plus, Lock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { ambilSemua, bulanTersimpan, labelBulan, labelTanggal, muatKaryawan, muatKunci, muatLembur, pesanGagal, useMuat } from '../lib/payroll';
import { daftarTanggal } from '../lib/absensi';
import { TARIF_LEMBUR, labelDurasi, menitLembur, upahLembur } from '../lib/gaji';
import Modal from '../components/Modal';
import PilihBulan from '../components/PilihBulan';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';

// SAKTI: `bulan` = dibayar di gaji bulan apa. Lembur 31 Desember boleh dibayar di gaji Januari, jadi tanggalnya tidak dibatasi.
async function muatHalaman(bulan) {
  const awal = `${bulan}-01`;
  const [karyawan, master, mesin, lembur, kunci] = await Promise.all([
    muatKaryawan(),
    ambilSemua(() => supabase.from('payroll_master').select('karyawan_id, aktif').order('karyawan_id')),
    ambilSemua(() => supabase.from('absensi_mesin').select('mesin, id_mesin, karyawan_id').order('mesin').order('id_mesin')),
    muatLembur(awal), muatKunci(awal),
  ]);
  const aktif = Object.fromEntries(master.map((m) => [m.karyawan_id, m.aktif]));
  return {
    nama: Object.fromEntries(karyawan.map((k) => [k.id, k])),
    karyawan: karyawan.filter((k) => aktif[k.id] !== false),
    pemilik: Object.fromEntries(mesin.map((m) => [`${m.mesin}-${m.id_mesin}`, m.karyawan_id])),
    lembur, terkunci: Boolean(kunci),
  };
}

export default function LemburPage() {
  const [bulan, setBulan] = useState(bulanTersimpan);
  const { data, isLoading, gagal, muatUlang } = useMuat(muatHalaman, bulan);
  const [pesan, setPesan] = useState(null);
  const [cari, setCari] = useState('');
  const [cariOrang, setCariOrang] = useState(''); // di popup Tambah Lembur
  const [form, setForm] = useState(null); // { id?, orang: [id], tanggal, mulai, selesai, tarif, keterangan }
  const [hapus, setHapus] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pulang, setPulang] = useState({}); // { karyawan_id: sidik jari terakhir pada tanggal form }

  const tanggalForm = form?.tanggal, pemilik = data?.pemilik;
  useEffect(() => {
    if (!tanggalForm || !pemilik) return undefined;
    let aktif = true;
    // Hanya petunjuk untuk mencocokkan jam selesai; gagal memuatnya tidak menghalangi input
    supabase.from('absensi_jam').select('mesin, id_mesin, jam').eq('tanggal', tanggalForm).then(({ data: baris }) => {
      if (!aktif) return;
      const p = {};
      for (const b of baris || []) {
        const id = pemilik[`${b.mesin}-${b.id_mesin}`], akhir = [...b.jam].sort().at(-1);
        if (id && akhir > (p[id] || '')) p[id] = akhir;
      }
      setPulang(p);
    });
    return () => { aktif = false; };
  }, [tanggalForm, pemilik]);

  const tutup = useCallback(() => { setForm(null); setHapus(null); }, []);
  const gantiBulan = (b) => { setPesan(null); setBulan(b); };
  const tambah = () => { setPesan(null); setCariOrang(''); setForm({ orang: [], tanggal: daftarTanggal(bulan).at(-1), mulai: '17:00', selesai: '', tarif: TARIF_LEMBUR, keterangan: '' }); };
  const ubah = (l) => { setPesan(null); setForm({ ...l, orang: [l.karyawan_id] }); };
  const centang = (id) => setForm((f) => ({ ...f, orang: f.orang.includes(id) ? f.orang.filter((x) => x !== id) : [...f.orang, id] }));

  const lama = form?.mulai && form?.selesai ? menitLembur(form.mulai, form.selesai) : 0;
  const simpan = async () => {
    if (!form.tanggal || !lama) { setForm({ ...form, pesan: 'Isi tanggal, jam mulai, dan jam selesai yang berbeda.' }); return; }
    if (!form.orang.length) { setForm({ ...form, pesan: 'Pilih minimal satu karyawan.' }); return; }
    setIsSubmitting(true);
    const isi = { bulan: `${bulan}-01`, tanggal: form.tanggal, mulai: form.mulai, selesai: form.selesai, tarif: form.tarif, keterangan: form.keterangan.trim() };
    const { data: hasil, error } = form.id
      ? await supabase.from('payroll_lembur').update(isi).eq('id', form.id).select('id')
      : await supabase.from('payroll_lembur').insert(form.orang.map((id) => ({ ...isi, karyawan_id: id }))).select('id');
    setIsSubmitting(false);
    if (error || !hasil?.length) {
      setForm({ ...form, pesan: error?.code === '23505' ? 'Ada karyawan yang lemburnya di tanggal ini sudah tercatat, mungkin di gaji bulan lain. Tidak ada yang tersimpan.' : pesanGagal(error, 'Lembur belum tersimpan. Coba lagi.') });
      return;
    }
    setPesan({ jenis: 'sukses', teks: `Lembur ${form.id ? data.nama[form.orang[0]]?.nama : `${hasil.length} karyawan`} tersimpan.` });
    setForm(null);
    muatUlang();
  };
  const hapusLembur = async () => {
    setIsSubmitting(true);
    const { data: hasil, error } = await supabase.from('payroll_lembur').delete().eq('id', hapus.id).select('id');
    setIsSubmitting(false);
    if (error || !hasil?.length) { setHapus({ ...hapus, pesan: pesanGagal(error, 'Lembur belum terhapus. Coba lagi.') }); return; }
    setPesan({ jenis: 'sukses', teks: 'Lembur dihapus.' });
    setHapus(null);
    muatUlang();
  };

  const namaOrang = (id) => data?.nama[id]?.nama || 'Karyawan tidak ditemukan';
  const lembur = data ? [...data.lembur].sort((a, b) => namaOrang(a.karyawan_id).localeCompare(namaOrang(b.karyawan_id)) || a.tanggal.localeCompare(b.tanggal)) : [];
  const tampil = lembur.filter((l) => cocokCari(cari, namaOrang(l.karyawan_id), data.nama[l.karyawan_id]?.jabatan, l.keterangan));
  const pilihanOrang = (data?.karyawan || []).filter((k) => cocokCari(cariOrang, k.nama, k.jabatan));
  const jumlah = lembur.reduce((t, l) => ({ menit: t.menit + menitLembur(l.mulai, l.selesai), upah: t.upah + upahLembur(l) }), { menit: 0, upah: 0 });

  return (
    <>
      {form && (
        <Modal judul={form.id ? namaOrang(form.orang[0]) : 'Tambah Lembur'} keterangan={`Dibayar di gaji ${labelBulan(bulan)}`} onTutup={tutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={form.pesan}>
          <div><label htmlFor="lembur-tanggal" className="ui-label">Tanggal Lembur</label><input id="lembur-tanggal" type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className="ui-input" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="lembur-mulai" className="ui-label">Mulai</label><input id="lembur-mulai" type="time" value={form.mulai} onChange={(e) => setForm({ ...form, mulai: e.target.value })} className="ui-input" /></div>
            <div><label htmlFor="lembur-selesai" className="ui-label">Selesai</label><input id="lembur-selesai" type="time" value={form.selesai} onChange={(e) => setForm({ ...form, selesai: e.target.value })} className="ui-input" /></div>
          </div>
          <div><label htmlFor="lembur-tarif" className="ui-label">Upah per Jam (Rp)</label><input id="lembur-tarif" inputMode="numeric" value={formatRupiah(form.tarif)} onChange={(e) => setForm({ ...form, tarif: parseNumber(e.target.value) })} className="ui-input-number" /></div>
          {lama > 0 && <p className="ui-alert-neutral">{labelDurasi(lama)}, Rp {formatRupiah(upahLembur(form))} per orang{form.selesai < form.mulai && '. Selesai lewat tengah malam'}</p>}
          {form.id ? (
            pulang[form.orang[0]] && <p className="text-sm text-stone-600">Sidik jari terakhir hari itu: <span className="font-mono">{pulang[form.orang[0]]}</span></p>
          ) : (
            <fieldset>
              <legend className="ui-label">Karyawan ({form.orang.length} dipilih)</legend>
              <KolomCari value={cariOrang} onChange={setCariOrang} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} placeholder="Cari nama / jabatan..." label="Cari karyawan" className="w-full mb-2" />
              <div className="max-h-56 overflow-y-auto ui-scroll-thin border border-stone-300 rounded-lg divide-y divide-stone-100">
                {pilihanOrang.length === 0 && <p className="px-3 py-3 text-sm text-stone-500">Tidak ada karyawan yang cocok.</p>}
                {pilihanOrang.map((k) => (
                  <label key={k.id} className="flex items-center gap-2.5 px-3 py-2 text-sm text-stone-900 hover:bg-stone-50"><input type="checkbox" checked={form.orang.includes(k.id)} onChange={() => centang(k.id)} className="w-4 h-4 accent-stone-900" /><span className="mr-auto">{k.nama}</span>{pulang[k.id] && <span className="text-xs text-stone-500 whitespace-nowrap">terakhir <span className="font-mono">{pulang[k.id]}</span></span>}</label>
                ))}
              </div>
            </fieldset>
          )}
          <div><label htmlFor="lembur-keterangan" className="ui-label">Keterangan (Opsional)</label><input id="lembur-keterangan" value={form.keterangan} onChange={(e) => setForm({ ...form, keterangan: e.target.value })} autoComplete="off" placeholder="Contoh: tutup buku" className="ui-input" /></div>
        </Modal>
      )}
      {hapus && <Modal judul="Hapus Lembur" keterangan={`${namaOrang(hapus.karyawan_id)}, ${labelTanggal(hapus.tanggal)}, Rp ${formatRupiah(upahLembur(hapus))}`} onTutup={tutup} onSimpan={hapusLembur} isSubmitting={isSubmitting} pesan={hapus.pesan} labelSimpan="Hapus" labelProses="Menghapus..." />}

      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Lembur" keterangan="Jam lembur yang dibayar di gaji bulan ini" pilihan={<PilihBulan bulan={bulan} onChange={gantiBulan} />} isLoading={isLoading} onSegarkan={muatUlang} pesan={pesan}
          tombol={!gagal && data && !data.terkunci && <button type="button" onClick={tambah} className="ui-btn-primary"><Plus className="w-4 h-4" /> Tambah Lembur</button>}>
          {data?.terkunci && <div className="ui-alert-neutral mt-5"><Lock className="w-4 h-4 flex-shrink-0" /><span>Gaji {labelBulan(bulan)} sudah dikunci. Buka kuncinya di <Link to="/payroll/gaji" className="font-semibold underline underline-offset-2">Gaji Bulanan</Link> untuk mengubah lembur.</span></div>}
        </KepalaPayroll>

        {!data || gagal ? <KeadaanMuat gagal={!isLoading && gagal} /> : (
          <div className="ui-card overflow-hidden">
            <div className="ui-card-header"><h3 className="ui-card-title"><Clock className="w-4 h-4 text-stone-500" /> Daftar Lembur <span className="font-normal text-stone-500 tabular-nums">({tampil.length})</span></h3><KolomCari value={cari} onChange={setCari} placeholder="Cari nama / jabatan..." label="Cari lembur" /></div>
            <div className="overflow-auto max-h-[640px] ui-scroll-thin">
              <table className="ui-table">
                <thead className="ui-thead"><tr><th className="ui-th">Nama</th><th className="ui-th">Tanggal</th><th className="ui-th">Jam</th><th className="ui-th">Lama</th><th className="ui-th text-right">Per Jam</th><th className="ui-th text-right">Upah</th><th className="ui-th text-right">Aksi</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {lembur.length === 0 ? (
                    <tr><td colSpan={7} className="ui-empty">Belum ada lembur yang dibayar di gaji {labelBulan(bulan)}.</td></tr>
                  ) : tampil.length === 0 ? (
                    <tr><td colSpan={7} className="ui-empty">Tidak ada lembur yang cocok.</td></tr>
                  ) : tampil.map((l) => (
                    <tr key={l.id} className="ui-tr">
                      <td className="ui-td font-semibold text-stone-900">{namaOrang(l.karyawan_id)}{l.keterangan && <span className="block text-xs font-normal text-stone-500">{l.keterangan}</span>}</td>
                      <td className="ui-td whitespace-nowrap">{labelTanggal(l.tanggal)} {l.tanggal.slice(0, 4)}</td>
                      <td className="ui-td font-mono whitespace-nowrap">{l.mulai} s/d {l.selesai}</td>
                      <td className="ui-td whitespace-nowrap">{labelDurasi(menitLembur(l.mulai, l.selesai))}</td>
                      <td className="ui-td text-right font-mono tabular-nums">{formatRupiah(l.tarif)}</td>
                      <td className="ui-td text-right font-mono tabular-nums font-semibold text-stone-900">{formatRupiah(upahLembur(l))}</td>
                      <td className="ui-td text-right whitespace-nowrap">{!data.terkunci && <>
                        <button type="button" aria-label={`Edit lembur ${namaOrang(l.karyawan_id)} ${labelTanggal(l.tanggal)}`} onClick={() => ubah(l)} className="ui-action"><Edit className="w-3.5 h-3.5" /> Edit</button>
                        <button type="button" aria-label={`Hapus lembur ${namaOrang(l.karyawan_id)} ${labelTanggal(l.tanggal)}`} onClick={() => { setPesan(null); setHapus(l); }} className="ui-action"><Trash2 className="w-3.5 h-3.5" /> Hapus</button>
                      </>}</td>
                    </tr>
                  ))}
                </tbody>
                {lembur.length > 0 && !cari.trim() && <tfoot><tr className="border-t border-stone-200 bg-stone-50 font-semibold"><td className="ui-td" colSpan={3}>Total lembur {labelBulan(bulan)}</td><td className="ui-td whitespace-nowrap">{labelDurasi(jumlah.menit)}</td><td></td><td className="ui-td text-right font-mono tabular-nums">{formatRupiah(jumlah.upah)}</td><td></td></tr></tfoot>}
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
