import React, { useState } from 'react';
import { jamSah, ketikJam, rampungkanJam } from '../lib/jam';

// SAKTI: Pengganti <input type="time">, yang mengikuti setelan perangkat dan bisa tampil 10:00 PM. Di sini selalu 24 jam (22:00).
// onChange menerima 'HH:MM', atau '' selama jamnya belum lengkap.
export default function InputJam({ id, value, onChange, placeholder = 'Contoh: 22:00' }) {
  const [teks, setTeks] = useState(value || '');
  const [selesai, setSelesai] = useState(false);
  const salah = selesai && teks !== '' && !jamSah(teks);
  // "22" langsung dihitung 22:00 tanpa menunggu pindah kotak, supaya isi popup tidak bergeser tepat saat tombol ditekan
  const pakai = (t) => { setTeks(t); const jam = t.length > 1 ? rampungkanJam(t) : t; onChange(jamSah(jam) ? jam : ''); };
  const rampungkan = () => { setSelesai(true); pakai(rampungkanJam(teks)); };
  return (
    <>
      <input id={id} type="text" inputMode="numeric" autoComplete="off" maxLength={8} placeholder={placeholder} value={teks} aria-invalid={salah || undefined} aria-describedby={salah ? `${id}-salah` : undefined}
        onChange={(e) => { setSelesai(false); pakai(ketikJam(e.target.value)); }} onBlur={rampungkan} onKeyDown={(e) => { if (e.key === 'Enter') rampungkan(); }} className={`ui-input tabular-nums ${salah ? '!border-red-500 !bg-red-50' : ''}`} />
      {salah && <p id={`${id}-salah`} className="mt-1 text-xs font-semibold text-red-600">Tulis 00:00 sampai 23:59</p>}
    </>
  );
}
