const SATUAN = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
const TINGKAT = [[1e12, 'triliun'], [1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']];

function sebut(n) {
  if (n < 12) return SATUAN[n];
  if (n < 20) return `${SATUAN[n - 10]} belas`;
  if (n < 100) return `${SATUAN[Math.floor(n / 10)]} puluh ${sebut(n % 10)}`;
  if (n < 200) return `seratus ${sebut(n - 100)}`;
  if (n < 1000) return `${SATUAN[Math.floor(n / 100)]} ratus ${sebut(n % 100)}`;
  if (n < 2000) return `seribu ${sebut(n - 1000)}`;
  const [nilai, nama] = TINGKAT.find(([t]) => n >= t);
  return `${sebut(Math.floor(n / nilai))} ${nama} ${sebut(n % nilai)}`;
}

// 1250000 -> 'Satu juta dua ratus lima puluh ribu'
export function terbilang(angka) {
  const n = Math.round(angka) || 0, kata = `${n < 0 ? 'minus ' : ''}${n ? sebut(Math.abs(n)) : 'nol'}`.replace(/\s+/g, ' ').trim();
  return kata[0].toUpperCase() + kata.slice(1);
}
