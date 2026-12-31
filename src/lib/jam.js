// Menulis jam 24 jam dari ketikan bebas: "2200", "22.00", "22", dan "8:30" dibaca sebagai 22:00, 22:00, 22:00, dan 08:30.
const SAH = /^([01]\d|2[0-3]):[0-5]\d$/;
export const jamSah = (teks) => SAH.test(teks);

// Selama diketik: titik dua muncul sendiri setelah dua angka, karena papan angka di HP tidak punya titik dua
export function ketikJam(teks) {
  const t = String(teks).replace(/[.,\s]/g, ':').replace(/[^\d:]/g, '');
  if (t.includes(':')) { const [j, m] = t.split(':'); return j ? `${j.slice(0, 2)}:${m.slice(0, 2)}` : ''; }
  if (t.length < 3) return t;
  const n = Number(t.slice(0, 2)) > 23 ? 1 : 2; // "830" = 8:30
  return `${t.slice(0, n)}:${t.slice(n, n + 2)}`;
}

// Setelah selesai diketik: "22" dan "22:" menjadi "22:00". Yang tidak mungkin (25:00, 22:7) dibiarkan supaya terlihat salahnya
export function rampungkanJam(teks) {
  const m = ketikJam(teks).match(/^(\d{1,2})(?::(\d{2})?)?$/), jam = m ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : '';
  return jamSah(jam) ? jam : teks;
}
