// Hitungan insentif penjualan. Semua fungsi di sini murni (tanpa database) supaya bisa diuji: npm test
export const MASA_KERJA = [
  { value: 'LAMA', label: 'Masa kerja 3 bulan ke atas' },
  { value: 'BARU', label: 'Masa kontrak, di bawah 3 bulan' },
  { value: 'TIDAK', label: 'Tidak dapat gaji %' },
];
export const KELOMPOK_BONUS = [
  { value: 'CS', label: 'Bonus target counter sales' },
  { value: 'LAMA', label: 'Gaji % masa kerja 3 bulan ke atas' },
  { value: 'BARU', label: 'Gaji % masa kontrak, di bawah 3 bulan' },
];
// Counter sales punya tarif sendiri; marketing dan staf memakai tarif marketing
export const kolomTarif = (bagian) => (bagian === 'CS' ? 'tarif_cs' : 'tarif_marketing');
const rapi = (x) => String(x ?? '').replace(/\s+/g, ' ').trim().toUpperCase();

// tingkat: [[unit minimal, rupiah], ...]. Yang berlaku: tingkat tertinggi yang sudah dicapai.
export const bonusTingkat = (tingkat, unit) => (tingkat || []).filter(([minimal]) => unit >= minimal).reduce((ada, t) => (t[0] > ada[0] ? t : ada), [0, 0])[1];

// baris: penjualan sebulan { nama_sales, jenis_motor, unit }; sales: penjualan_sales; tarif: insentif_tarif; aturan: { CS: tingkat, LAMA, BARU }
export function hitungInsentif({ baris, sales, tarif, aturan }) {
  const atur = new Map(sales.map((s) => [s.nama, s]));
  const harga = new Map(tarif.map((t) => [rapi(t.jenis_motor), t]));
  const kelompok = new Map();
  // Penjualan kantor tidak mendapat insentif, tetapi tetap dirinci per motor. { kategori, motor, unit }
  const kantor = new Map();
  let unitKantor = 0, tanpaNama = 0;
  for (const r of baris) {
    const nama = rapi(r.nama_sales), s = atur.get(nama), unit = r.unit ?? 1;
    if (!nama) { tanpaNama += unit; continue; }
    if (s?.bagian === 'KANTOR') {
      const motor = rapi(r.jenis_motor), k = `${r.kategori}|${motor}`, ada = kantor.get(k) || { kategori: r.kategori, motor, unit: 0 };
      ada.unit += unit; kantor.set(k, ada); unitKantor += unit;
      continue;
    }
    // Dua panggilan milik satu karyawan dijumlahkan, karena gaji % dihitung dari semua unitnya
    const kunci = s?.karyawan_id || nama;
    if (!kelompok.has(kunci)) kelompok.set(kunci, { panggilan: new Map(), motor: new Map() });
    const g = kelompok.get(kunci), kolom = s ? kolomTarif(s.bagian) : null, motor = rapi(r.jenis_motor);
    g.panggilan.set(nama, (g.panggilan.get(nama) || 0) + unit);
    const k = `${motor}|${kolom}`, ada = g.motor.get(k) || { motor, kolom, unit: 0, tarif: kolom ? harga.get(motor)?.[kolom] ?? null : null };
    ada.unit += unit; g.motor.set(k, ada);
  }

  const orang = [...kelompok].map(([kunci, g]) => {
    const nama = [...g.panggilan].sort((a, z) => z[1] - a[1]).map(([n]) => n);
    const s = atur.get(nama[0]);
    const rincian = [...g.motor.values()].map((m) => ({ ...m, jumlah: (m.tarif || 0) * m.unit })).sort((a, z) => z.unit - a.unit || a.motor.localeCompare(z.motor));
    const unit = rincian.reduce((t, m) => t + m.unit, 0), perUnit = rincian.reduce((t, m) => t + m.jumlah, 0);
    const bonus = s ? bonusTingkat(aturan[s.bagian === 'CS' ? 'CS' : s.masa_kerja], unit) : 0;
    const kurang = [
      !s && 'Bagiannya belum diatur, jadi belum dihitung',
      s && !s.karyawan_id && 'Belum dihubungkan ke karyawan, jadi tidak masuk gaji',
      s && s.bagian !== 'CS' && !s.masa_kerja && 'Masa kerja belum diisi, jadi gaji % belum dihitung',
      s && rincian.some((m) => m.tarif === null) && 'Ada motor tanpa tarif',
    ].filter(Boolean);
    return { kunci, nama, bagian: s?.bagian || '', masa_kerja: s?.masa_kerja || '', karyawan_id: s?.karyawan_id || null, unit, rincian, perUnit, bonus, total: perUnit + bonus, kurang };
  }).sort((a, z) => z.unit - a.unit || a.nama[0].localeCompare(z.nama[0]));

  const tanpaTarif = new Map();
  for (const m of orang.flatMap((o) => o.rincian)) {
    if (!m.kolom || m.tarif !== null) continue;
    const ada = tanpaTarif.get(m.motor) || { motor: m.motor, unit: 0, kolom: new Set() };
    ada.unit += m.unit; ada.kolom.add(m.kolom); tanpaTarif.set(m.motor, ada);
  }
  const jumlah = (kunci) => orang.reduce((t, o) => t + o[kunci], 0);
  return {
    orang, kantor: [...kantor.values()].sort((a, z) => z.unit - a.unit || a.motor.localeCompare(z.motor)), unitKantor, tanpaNama, perUnit: jumlah('perUnit'), bonus: jumlah('bonus'), total: jumlah('total'),
    tanpaTarif: [...tanpaTarif.values()].map((t) => ({ ...t, kolom: [...t.kolom] })),
    perKaryawan: Object.fromEntries(orang.filter((o) => o.karyawan_id).map((o) => [o.karyawan_id, o])),
  };
}
