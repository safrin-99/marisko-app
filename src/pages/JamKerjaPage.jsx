import React, { useCallback, useState } from 'react';
import { Edit, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah, parseNumber } from '../lib/angka';
import { SESI } from '../lib/absensi';
import { muatJamKerja, muatKaryawan, pesanGagal, rapiJabatan, useMuat } from '../lib/payroll';
import { KepalaPayroll, KeadaanMuat } from '../components/KepalaPayroll';
import Modal from '../components/Modal';
import PilihanDropdown from '../components/PilihanDropdown';
import InputJam from '../components/InputJam';
import KolomCari from '../components/KolomCari';
import { cocokCari } from '../lib/cari';

// Rentang batas tiap sesi sama dengan pembagian jam di lib/absensi.js dan SQL 23
const RENTANG = { pagi: ['04:00', '11:59'], siang: ['12:30', '15:29'], sore: ['15:30', '23:59'] };
const AWAL = { nama: '', pagi_batas: '08:15', pagi_potongan: 10000, siang_batas: '13:30', siang_potongan: 5000, sore_batas: '17:00', sore_potongan: 10000, hanya_kontrak: false };
const POTONGAN_UNTUK = [{ value: false, label: 'Semua karyawan' }, { value: true, label: 'Karyawan kontrak saja' }];

async function muatHalaman() {
  const [jamKerja, karyawan] = await Promise.all([muatJamKerja(), muatKaryawan()]);
  const jumlah = {};
  karyawan.forEach((k) => { const j = rapiJabatan(k.jabatan); if (j) jumlah[j] = (jumlah[j] || 0) + 1; });
  const jabatan = Object.keys(jumlah).sort().map((nama) => ({ nama, jumlah: jumlah[nama], kelompok: jamKerja.kelompokUntuk(nama)?.id }));
  return { kelompok: jamKerja.kelompok, jabatan };
}

const Sesi = ({ k, kunci }) => (k[`${kunci}_batas`]
  ? <><span className="font-mono tabular-nums text-stone-900">{k[`${kunci}_batas`].slice(0, 5)}</span><span className="block text-xs text-stone-500">Potongan Rp {formatRupiah(k[`${kunci}_potongan`])}</span></>
  : <span className="text-stone-500">Tidak absen</span>);

export default function JamKerjaPage() {
  const { data, isLoading, gagal, muatUlang } = useMuat(muatHalaman, 'tetap');
  const [cari, setCari] = useState('');
  const [form, setForm] = useState(null);
  const [pesan, setPesan] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const jabatan = (data?.jabatan || []).filter((j) => cocokCari(cari, j.nama, data.kelompok.find((k) => k.id === j.kelompok)?.nama));
  const tutup = useCallback(() => setForm(null), []);
  const buka = (k) => {
    setPesan(null);
    // Batas yang kosong diisi nilai awal, supaya tinggal dicentang bila nanti dipakai
    setForm({ ...AWAL, ...k, pakai: Object.fromEntries(SESI.map(({ kunci }) => [kunci, Boolean(k[`${kunci}_batas`])])), ...Object.fromEntries(SESI.map(({ kunci }) => [`${kunci}_batas`, (k[`${kunci}_batas`] || AWAL[`${kunci}_batas`]).slice(0, 5)])) });
  };

  const simpan = async () => {
    const isi = { nama: form.nama.replace(/\s+/g, ' ').trim(), hanya_kontrak: form.hanya_kontrak };
    for (const { kunci, label } of SESI) {
      const batas = form.pakai[kunci] ? form[`${kunci}_batas`] : null, [dari, sampai] = RENTANG[kunci];
      if (batas !== null && !(batas >= dari && batas <= sampai)) { setForm({ ...form, pesan: `Batas ${label.toLowerCase()} harus antara ${dari} dan ${sampai}.` }); return; }
      isi[`${kunci}_batas`] = batas; isi[`${kunci}_potongan`] = form[`${kunci}_potongan`];
    }
    setIsSubmitting(true);
    const { data: hasil, error } = form.id
      ? await supabase.from('jam_kerja').update(isi).eq('id', form.id).select('id')
      : await supabase.from('jam_kerja').insert([isi]).select('id');
    setIsSubmitting(false);
    if (error?.code === '23505') setForm({ ...form, pesan: 'Nama kelompok ini sudah ada.' });
    else if (error || !hasil?.length) setForm({ ...form, pesan: pesanGagal(error, 'Jam kerja belum tersimpan. Coba lagi.') });
    else { setForm(null); setPesan({ jenis: 'sukses', teks: `Jam kerja ${isi.nama} tersimpan.` }); muatUlang(); }
  };

  const pindah = async (j, jam_kerja_id) => {
    setPesan(null);
    const { data: hasil, error } = await supabase.from('jam_kerja_jabatan').upsert([{ jabatan: j.nama, jam_kerja_id }]).select('jabatan');
    if (error || !hasil?.length) { setPesan({ jenis: 'gagal', teks: pesanGagal(error, `Kelompok ${j.nama} belum berubah. Coba lagi.`) }); return; }
    setPesan({ jenis: 'sukses', teks: `${j.nama} sekarang ikut jam ${data.kelompok.find((k) => k.id === jam_kerja_id).nama}.` });
    muatUlang();
  };

  return (
    <>
      {form && (
        <Modal judul={form.id ? form.nama || 'Jam Kerja' : 'Tambah Kelompok'} keterangan="Tepat di batas belum dihitung telat. Untuk sore, potongan berlaku bila pulang sebelum batasnya." onTutup={tutup} onSimpan={simpan} isSubmitting={isSubmitting} pesan={form.pesan} nonaktif={!form.nama.trim() || !SESI.some(({ kunci }) => form.pakai[kunci])}>
          <div><label htmlFor="jam-nama" className="ui-label">Nama Kelompok</label><input id="jam-nama" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} autoComplete="off" className="ui-input" /></div>
          {SESI.map(({ kunci, label }) => (
            <fieldset key={kunci} className="space-y-2">
              <label className="flex items-center gap-2.5 text-sm font-medium text-stone-900"><input type="checkbox" checked={form.pakai[kunci]} onChange={(e) => setForm({ ...form, pakai: { ...form.pakai, [kunci]: e.target.checked } })} className="w-4 h-4 accent-stone-900" /> Absen {label.toLowerCase()}</label>
              {form.pakai[kunci] && (
                <div className="grid grid-cols-2 gap-3">
                  <div><label htmlFor={`jam-${kunci}`} className="ui-label">{kunci === 'sore' ? 'Pulang Paling Cepat' : 'Batas Jam'}</label><InputJam id={`jam-${kunci}`} value={form[`${kunci}_batas`]} onChange={(jam) => setForm((f) => f && ({ ...f, [`${kunci}_batas`]: jam }))} placeholder={`Contoh: ${AWAL[`${kunci}_batas`]}`} /></div>
                  <div><label htmlFor={`potongan-${kunci}`} className="ui-label">Potongan (Rp)</label><input id={`potongan-${kunci}`} type="text" inputMode="numeric" autoComplete="off" value={formatRupiah(form[`${kunci}_potongan`])} onChange={(e) => setForm({ ...form, [`${kunci}_potongan`]: Math.min(parseNumber(e.target.value), 1e6) })} className="ui-input-number" /></div>
                </div>
              )}
            </fieldset>
          ))}
          <div><label htmlFor="jam-untuk" className="ui-label">Potongan Berlaku untuk</label><PilihanDropdown id="jam-untuk" value={form.hanya_kontrak} onChange={(v) => setForm({ ...form, hanya_kontrak: v })} options={POTONGAN_UNTUK} /></div>
        </Modal>
      )}
      <div className="max-w-6xl mx-auto pb-12 space-y-6">
        <KepalaPayroll judul="Pengaturan Jam Kerja" keterangan="Berlaku untuk semua bulan yang gajinya belum dikunci" isLoading={isLoading} onSegarkan={muatUlang} pesan={pesan}
          tombol={<button type="button" disabled={!data} onClick={() => buka(AWAL)} className="ui-btn-primary"><Plus className="w-4 h-4" /> Tambah Kelompok</button>} />
        {!data ? <KeadaanMuat gagal={gagal} /> : (
          <>
            <div className="ui-card overflow-hidden">
              <div className="ui-card-header"><h3 className="ui-card-title">Kelompok</h3></div>
              <div className="overflow-x-auto ui-scroll-thin">
                <table className="ui-table">
                  <thead className="ui-thead"><tr>{['Kelompok', 'Batas Pagi', 'Batas Siang', 'Pulang Paling Cepat', 'Potongan untuk'].map((j) => <th key={j} className="ui-th">{j}</th>)}<th className="ui-th text-right">Aksi</th></tr></thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.kelompok.map((k) => (
                      <tr key={k.id} className="ui-tr">
                        <td className="ui-td font-semibold text-stone-900">{k.nama}{k.bawaan && <span className="block text-xs font-normal text-stone-500">Untuk jabatan baru</span>}</td>
                        {SESI.map(({ kunci }) => <td key={kunci} className="ui-td whitespace-nowrap"><Sesi k={k} kunci={kunci} /></td>)}
                        <td className="ui-td">{POTONGAN_UNTUK.find((p) => p.value === k.hanya_kontrak)?.label}</td>
                        <td className="ui-td text-right"><button type="button" aria-label={`Ubah ${k.nama}`} onClick={() => buka(k)} className="ui-action"><Edit className="w-3.5 h-3.5" /> Ubah</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="ui-card overflow-hidden">
              <div className="ui-card-header"><div>
                <h3 className="ui-card-title">Jabatan</h3>
                <p className="mt-1 text-xs text-stone-500">Pilih jam kerja untuk tiap jabatan di Data Karyawan.</p>
              </div><KolomCari value={cari} onChange={setCari} placeholder="Cari jabatan / kelompok..." label="Cari jabatan" /></div>
              <ul className="divide-y divide-stone-100">
                {jabatan.length === 0 && <li className="ui-empty">Tidak ada jabatan yang cocok.</li>}
                {jabatan.map((j) => (
                  <li key={j.nama} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3">
                    <p className="text-sm font-semibold text-stone-900">{j.nama} <span className="font-normal text-stone-500">{j.jumlah} orang</span></p>
                    <PilihanDropdown ukuran="filter" className="sm:w-56" label={`Jam kerja ${j.nama}`} value={j.kelompok} onChange={(v) => pindah(j, v)} options={data.kelompok.map((k) => ({ value: k.id, label: k.nama }))} />
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </>
  );
}
