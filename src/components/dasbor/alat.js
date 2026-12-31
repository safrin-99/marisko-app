import { useEffect, useState } from 'react';

export const persen = (n, dari) => (dari ? Math.round((n / dari) * 100) : 0);
const kurangiGerak = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// true sesaat setelah tampil, supaya batang tumbuh dari nol sekali (langsung penuh bila "kurangi gerak")
export function useTumbuh() {
  const [tumbuh, setTumbuh] = useState(kurangiGerak);
  useEffect(() => { const id = requestAnimationFrame(() => requestAnimationFrame(() => setTumbuh(true))); return () => cancelAnimationFrame(id); }, []);
  return tumbuh;
}
