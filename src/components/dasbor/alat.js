import { useEffect, useRef, useState } from 'react';

export const persen = (n, dari) => (dari ? Math.round((n / dari) * 100) : 0);
const kurangiGerak = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// true sesaat setelah tampil, supaya batang tumbuh dari nol sekali (langsung penuh bila "kurangi gerak")
export function useTumbuh() {
  const [tumbuh, setTumbuh] = useState(kurangiGerak);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setTumbuh(true))); return () => cancelAnimationFrame(id); }, []);
  return tumbuh;
}

// Angka bergerak dari nilai yang sedang tampil ke nilai barunya: dari 0 saat halaman dibuka, dari angka lama saat bulan atau
// saringan berganti (langsung nilai akhir bila "kurangi gerak")
export function useHitungNaik(target, lama = 900) {
  const [nilai, setNilai] = useState(0);
  const terakhir = useRef(0);
  useEffect(() => {
    if (kurangiGerak() || terakhir.current === target) { terakhir.current = target; return undefined; }
    const dari = terakhir.current;
    let mulai = null, id;
    const langkah = (waktu) => {
      mulai ??= waktu;
      const p = Math.min(1, (waktu - mulai) / lama), v = p === 1 ? target : dari + (target - dari) * (1 - (1 - p) ** 3);
      terakhir.current = v; setNilai(v);
      if (p < 1) id = requestAnimationFrame(langkah);
    };
    id = requestAnimationFrame(langkah);
    return () => cancelAnimationFrame(id);
  }, [target, lama]);
  return kurangiGerak() ? target : nilai;
}
