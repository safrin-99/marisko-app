// Membaca file Excel (.xls, .xlsx, .csv, atau tabel HTML berakhiran .xls) menjadi daftar baris teks per sheet.
// SAKTI: pustakanya besar, jadi baru diunduh saat admin memilih file. Dipakai @e965/xlsx (terbitan ulang SheetJS 0.20.3)
// karena paket "xlsx" di npm berhenti di 0.18.5 yang punya celah keamanan.
export async function bacaExcel(file) {
  const { read, utils } = await import('@e965/xlsx');
  const buku = read(await file.arrayBuffer(), { type: 'array' });
  return buku.SheetNames.map((nama) => ({
    nama,
    tampil: utils.sheet_to_json(buku.Sheets[nama], { header: 1, raw: false, defval: '' }),
    nilai: utils.sheet_to_json(buku.Sheets[nama], { header: 1, raw: true, defval: '' }),
  }));
}
