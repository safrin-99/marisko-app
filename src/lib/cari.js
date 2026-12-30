// Mencocokkan ketikan di kotak cari. Urutan kata bebas: "husain sartika" tetap menemukan SARTIKA J. HUSAIN.
export function cocokCari(kata, ...isi) {
  const teks = isi.flat().filter((x) => x !== null && x !== undefined).join(' ').toUpperCase();
  return kata.toUpperCase().split(/\s+/).every((k) => teks.includes(k));
}
