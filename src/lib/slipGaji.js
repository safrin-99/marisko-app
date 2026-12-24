// Membaca sheet daftar gaji dari buku kerja slip gaji (baris judul berisi "Nama Karyawan" dan "Gaji Pokok").
const teks = (v) => String(v ?? '').trim();
const rapi = (v) => teks(v).replace(/\s+/g, ' ').toUpperCase();
const angka = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);

// Hasil: { periode: 'Januari 2024' | null, baris: [{ nama, jabatan, status_kerja, gaji_pokok, pot_bpjs }] } atau null
export function bacaSlipGaji(daftarSheet) {
  let hasil = null, periode = null;
  for (const { nilai } of daftarSheet) {
    for (const b of nilai) for (const sel of b) {
      const m = !periode && teks(sel).match(/,\s*((?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+20\d\d)\s*$/i);
      if (m) periode = m[1];
    }
    if (hasil) continue;
    const kolom = {};
    let akhirJudul = -1;
    nilai.slice(0, 15).forEach((b, i) => b.forEach((sel, k) => {
      const j = rapi(sel);
      const kunci = j === 'NAMA KARYAWAN' ? 'nama' : j === 'JABATAN' ? 'jabatan' : j.startsWith('STATUS') ? 'status' : j === 'GAJI POKOK' ? 'pokok' : /^POT.*BPJS$/.test(j) ? 'bpjs' : null;
      if (kunci && kolom[kunci] === undefined) { kolom[kunci] = k; akhirJudul = Math.max(akhirJudul, i); }
    }));
    if (kolom.nama === undefined || kolom.pokok === undefined) continue;
    const baris = [];
    for (const b of nilai.slice(akhirJudul + 1)) {
      const nama = b[kolom.nama];
      if (typeof nama !== 'string' || !rapi(nama) || rapi(b[0]) === 'TOTAL') continue; // baris nomor kolom & baris kosong
      baris.push({
        nama: rapi(nama),
        jabatan: rapi(b[kolom.jabatan]) || '-',
        status_kerja: rapi(b[kolom.status]) === 'KONTRAK' ? 'KONTRAK' : 'TETAP',
        gaji_pokok: angka(b[kolom.pokok]),
        pot_bpjs: angka(b[kolom.bpjs]),
      });
    }
    if (baris.length) hasil = baris;
  }
  return hasil ? { periode, baris: hasil } : null;
}
