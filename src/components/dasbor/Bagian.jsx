import React, { useState } from 'react';
import { Check } from 'lucide-react';
import Hitung from './Hitung';
import { persen, useTumbuh } from './alat';

export function Kartu({ judul, keterangan, kanan, children, className = '' }) {
  return (
    <section className={`ui-card flex flex-col min-w-0 ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 sm:px-6 pt-5">
        <div className="min-w-0"><h3 className="ui-card-title">{judul}</h3>{keterangan && <p className="mt-0.5 text-[13px] text-stone-500">{keterangan}</p>}</div>
        {kanan}
      </header>
      <div className="flex-1 min-w-0 px-3 sm:px-4 pt-3 pb-4">{children}</div>
    </section>
  );
}

// Pilihan kecil dua atau tiga tombol. pilihan: [{ value, label }]
export function Saklar({ label, nilai, onChange, pilihan, gelap = false }) {
  return (
    <div role="group" aria-label={label} className={`inline-flex p-0.5 rounded-lg ${gelap ? 'bg-white/8' : 'bg-stone-100'}`}>
      {pilihan.map((p) => (
        <button key={p.value} type="button" aria-pressed={nilai === p.value} onClick={() => onChange(p.value)}
          className={`h-8 px-3 rounded-md text-[13px] font-semibold whitespace-nowrap transition-colors ${nilai === p.value ? 'bg-white text-stone-900 shadow-tombol' : 'text-stone-600 hover:text-stone-900'}`}>{p.label}</button>
      ))}
    </div>
  );
}

// Daftar terbanyak: nama, batang, jumlah, dan bagian. Baris bisa diketuk untuk menyaring seluruh dasbor.
// baris: [{ kunci, nama, unit, bawah?, kanan? }]. Batang dibandingkan dengan yang terbanyak, persen dengan total.
export function DaftarUrut({ baris, total, awal = 8, dipilih, onPilih, peringkat = false, kosong = 'Tidak ada data.' }) {
  const [semua, setSemua] = useState(false);
  const tumbuh = useTumbuh();
  const tertinggi = Math.max(1, ...baris.map((b) => b.unit));
  const tampil = semua ? baris : baris.filter((b, i) => i < awal || b.kunci === dipilih);
  if (!baris.length) return <p className="px-2 py-8 text-center text-sm text-stone-500">{kosong}</p>;
  return (
    <>
      <ol className="space-y-0.5">
        {tampil.map((b, i) => {
          const aktif = dipilih === b.kunci, redup = dipilih !== undefined && !aktif;
          const Baris = onPilih ? 'button' : 'div';
          return (
            <li key={b.kunci}>
              <Baris {...(onPilih && { type: 'button', 'aria-pressed': aktif, onClick: () => onPilih(aktif ? undefined : b.kunci) })}
                className={`group block w-full px-2 py-2 rounded-xl text-left ${onPilih ? 'transition-colors hover:bg-stone-100' : ''} ${aktif ? 'bg-brand/15 hover:bg-brand/20' : ''}`}>
                <span className="flex items-baseline gap-2.5 text-sm">
                  {peringkat && <span className="w-5 flex-shrink-0 text-right text-[13px] tabular-nums text-stone-500">{baris.indexOf(b) + 1}</span>}
                  <span className={`flex-1 min-w-0 truncate font-semibold ${redup ? 'text-stone-500' : 'text-stone-900'}`} title={b.nama}>{b.nama}{aktif && <Check aria-hidden="true" className="inline w-3.5 h-3.5 ml-1.5 -mt-0.5" />}</span>
                  <span className={`tabular-nums font-bold ${redup ? 'text-stone-500' : 'text-stone-900'}`}><Hitung nilai={b.unit} /></span>
                  <span className="w-10 flex-shrink-0 text-right text-[13px] tabular-nums text-stone-500">{b.kanan ?? <><Hitung nilai={persen(b.unit, total)} />%</>}</span>
                </span>
                <span className={`block mt-1.5 ${peringkat ? 'pl-7.5' : ''}`}>
                  <span aria-hidden="true" className="block h-2 rounded-full bg-stone-100 overflow-hidden">
                    <span className={`block h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${aktif || (dipilih === undefined && i === 0) ? 'bg-brand' : redup ? 'bg-stone-300' : 'bg-stone-700'}`} style={{ width: tumbuh ? `${(b.unit / tertinggi) * 100}%` : 0, transitionDelay: `${Math.min(i, 8) * 40}ms` }}></span>
                  </span>
                  {b.bawah && <span className="block mt-1 text-xs text-stone-500 truncate">{b.bawah}</span>}
                </span>
              </Baris>
            </li>
          );
        })}
      </ol>
      {baris.length > awal && <button type="button" onClick={() => setSemua(!semua)} className="ui-action mt-2 ml-0.5">{semua ? 'Tampilkan lebih sedikit' : `Lihat semua ${baris.length}`}</button>}
    </>
  );
}

// Batang tegak dengan kotak keterangan saat disorot, difokus, atau diketuk. data: [{ kunci, nilai, sumbu, judul, isi, nanti? }]
export function GrafikBatang({ data, gelap = false, tinggi = 'h-44', label, tandai }) {
  const [pilih, setPilih] = useState(null);
  const tumbuh = useTumbuh();
  const puncak = Math.max(1, ...data.map((d) => d.nilai));
  // Garis bantu pada angka bulat: paling banyak 3 garis
  const langkah = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000].find((l) => puncak / l <= 3) || puncak;
  const atas = Math.ceil(puncak / langkah) * langkah;
  const garis = Array.from({ length: atas / langkah }, (_, i) => (i + 1) * langkah);
  const p = pilih === null ? null : data[pilih];
  return (
    <div className="flex gap-2 sm:gap-3" onMouseLeave={() => setPilih(null)}>
      <div aria-hidden="true" className={`relative w-6 flex-shrink-0 ${tinggi}`}>
        {garis.map((g) => <span key={g} className={`absolute right-0 translate-y-1/2 text-[11px] tabular-nums ${gelap ? 'text-stone-400' : 'text-stone-500'}`} style={{ bottom: `${(g / atas) * 100}%` }}>{g}</span>)}
      </div>
      <div className="flex-1 min-w-0">
        <div role="group" aria-label={label} className={`relative flex ${tinggi} border-b ${gelap ? 'border-white/20' : 'border-stone-300'}`}>
          {garis.map((g) => <span key={g} aria-hidden="true" className={`absolute inset-x-0 border-t ${gelap ? 'border-white/8' : 'border-stone-100'}`} style={{ bottom: `${(g / atas) * 100}%` }}></span>)}
          {data.map((d, i) => (
            <button key={d.kunci} type="button" aria-label={`${d.judul}, ${d.isi}`} onMouseEnter={() => setPilih(i)} onFocus={() => setPilih(i)} onClick={() => setPilih(i)} onBlur={() => setPilih(null)}
              className={`relative flex-1 min-w-0 h-full flex items-end px-px sm:px-[2px] rounded-t cursor-default ${pilih === i ? (gelap ? 'bg-white/8' : 'bg-stone-100') : ''}`}>
              <span className={`block w-full max-w-9 mx-auto rounded-t-[4px] transition-[height] duration-700 ease-out motion-reduce:transition-none ${tandai && tandai !== d.kunci ? (gelap ? 'bg-brand/60' : 'bg-stone-300') : gelap ? 'bg-brand' : 'bg-stone-800'}`}
                style={{ height: tumbuh ? `${(d.nilai / atas) * 100}%` : 0, transitionDelay: `${i * 12}ms` }}></span>
            </button>
          ))}
          {p && (
            <div className="absolute z-10 pointer-events-none px-3 py-2 rounded-lg bg-white text-stone-900 shadow-xl shadow-stone-950/25 ring-1 ring-stone-950/5 whitespace-nowrap"
              style={{ bottom: `calc(${(p.nilai / atas) * 100}% + 8px)`, left: `${((pilih + 0.5) / data.length) * 100}%`, transform: `translateX(-${((pilih + 0.5) / data.length) * 100}%)` }}>
              <p className="text-xs text-stone-600">{p.judul}</p><p className="text-sm font-bold tabular-nums">{p.isi}</p>
            </div>
          )}
        </div>
        <div aria-hidden="true" className="mt-2 flex">{data.map((d) => <span key={d.kunci} className={`flex-1 min-w-0 text-center text-[11px] tabular-nums whitespace-nowrap ${gelap ? 'text-stone-400' : 'text-stone-500'}`}>{d.sumbu}</span>)}</div>
      </div>
    </div>
  );
}
