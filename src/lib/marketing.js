// Perhitungan Marketing: canvasing, reward kehadiran, SP, dan poin. Murni (tanpa database), diuji di marketing.test.js.
// SAKTI: Aturannya sama dengan Excel "ABSEN MARKETING" dealer. Nominalnya di marketing_aturan (SQL 30), bukan di sini.
export const ATURAN_MARKETING = { reward: 1000000, minimal_unit: 5, pot_tanpa_ktp: 10000, pot_tidak_ikut: 25000, tambah_pengganti: 25000, minimal_poin: 700 };

export const HASIL = [
  { value: 'C', label: 'Dapat KTP' },
  { value: 'CX', label: 'Tidak dapat KTP' },
  { value: 'X', label: 'Tidak ikut' },
  { value: 'T', label: 'Tugas lain (tidak dipotong)' },
];
export const HASIL_PENGGANTI = [{ value: 'P', label: 'Dapat KTP' }, { value: 'PX', label: 'Tidak dapat KTP' }];
export const labelHasil = (p) => p.keterangan || { C: 'Dapat KTP', CX: 'Tidak dapat KTP', T: 'Tugas lain', X: { P: 'Dapat KTP', PX: 'Tidak dapat KTP' }[p.pengganti_hasil] || 'Tidak ikut' }[p.hasil] || 'Belum diisi';

// Koordinator tidak ikut: di Excel dealer ia ada di rekap absen utama
export const marketing = (o) => /^MARKETING/.test((o.jabatan || '').trim().toUpperCase());

// jadwal: [{ jenis, tanggal, peserta: [{ karyawan_id, hasil, pengganti_id, pengganti_hasil, keterangan }] }]
// Hasil per karyawan: jumlah tiap kode, kode per tanggal, uang pengganti, dan potongannya
export function hitungCanvasing(jadwal, aturan = ATURAN_MARKETING) {
  const semua = {};
  const catat = (id, tanggal, kode, keterangan) => {
    if (!id || !kode) return;
    const o = (semua[id] ??= { C: 0, CX: 0, X: 0, T: 0, P: 0, PX: 0, hari: {}, ket: [] });
    o[kode] += 1;
    o.hari[tanggal] = [...(o.hari[tanggal] || []), kode];
    if (keterangan) o.ket.push(`${Number(tanggal.slice(8))}: ${keterangan}`);
  };
  for (const j of jadwal) if (j.jenis === 'CANVASING') for (const p of j.peserta) {
    catat(p.karyawan_id, j.tanggal, p.hasil, p.keterangan);
    catat(p.pengganti_id, j.tanggal, p.pengganti_hasil, p.keterangan);
  }
  for (const o of Object.values(semua)) {
    o.tambah = (o.P + o.PX) * aturan.tambah_pengganti;
    o.potPengganti = o.PX * aturan.pot_tanpa_ktp; o.potTidakIkut = o.X * aturan.pot_tidak_ikut; o.potTanpaKtp = o.CX * aturan.pot_tanpa_ktp;
    o.potong = o.potPengganti + o.potTidakIkut + o.potTanpaKtp;
  }
  return semua;
}
export const TANPA_CANVASING = Object.freeze({ C: 0, CX: 0, X: 0, T: 0, P: 0, PX: 0, hari: {}, ket: [], tambah: 0, potPengganti: 0, potTidakIkut: 0, potTanpaKtp: 0, potong: 0 });

// Setiap 3 alpa naik satu surat peringatan, paling tinggi SP 3
export const suratPeringatan = (alpa) => (alpa >= 3 ? `SP ${Math.min(3, Math.floor(alpa / 3))}` : '');

// Reward: jualan cukup, tanpa telat, tanpa alpa. Izin dan sakit tidak menggugurkan, sama dengan rumus Excel.
// Absen yang belum diputuskan menahan reward, supaya tidak terbayar lalu ditarik lagi
export function rewardKehadiran({ telat, alpa, periksa, unit }, aturan = ATURAN_MARKETING) {
  const gugur = [telat > 0 && `telat ${telat} kali`, alpa > 0 && `alpa ${alpa} kali`, unit < aturan.minimal_unit && `jualan ${unit} dari ${aturan.minimal_unit} unit`].filter(Boolean);
  if (gugur.length) return { status: 'TIDAK CAPAI', alasan: gugur.join(', '), nilai: 0 };
  if (periksa > 0) return { status: 'BELUM PASTI', alasan: `${periksa} absen belum diputuskan`, nilai: 0 };
  return { status: 'CAPAI', alasan: '', nilai: aturan.reward };
}

// baris: hasil hitungBulan; insentif: perKaryawan; kanvas: hasil hitungCanvasing
export function hitungMarketing({ baris, insentif, kanvas, aturan = ATURAN_MARKETING }) {
  return baris.filter(({ o }) => marketing(o)).map((b) => {
    const { n, o } = b, jual = insentif[o.id], k = kanvas[o.id] || TANPA_CANVASING;
    const telat = n.pagi + n.siang + n.sore, alpa = n.A + n.AS, unit = jual?.unit || 0;
    const reward = rewardKehadiran({ telat, alpa, periksa: n.periksa, unit }, aturan);
    const gajiPersen = jual?.bonus || 0, insentifUnit = jual?.perUnit || 0;
    return { ...b, telat, alpa, sp: suratPeringatan(alpa), unit, reward, gajiPersen, insentifUnit, kanvas: k, total: reward.nilai + gajiPersen + insentifUnit + k.tambah - k.potong - n.potTelat };
  });
}
