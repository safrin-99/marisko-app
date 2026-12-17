// =====================================================================
// Geometri crop PERSPEKTIF (murni, tanpa DOM — bisa diuji unit).
// Dipakai editor "Potong 4 Sudut": pengguna menandai 4 sudut KTP pada foto,
// lalu foto dipotong + DILURUSKAN menjadi kartu rapi yang memenuhi kotak.
//
// Inti: homografi (projective transform) yang memetakan persegi tujuan
// (hasil lurus) -> segiempat sumber (4 titik yang ditandai pengguna), sehingga
// saat menggambar hasil, tiap piksel tujuan mengambil warna dari sumber.
// =====================================================================

// Selesaikan sistem linier A·x = b (n×n) dengan eliminasi Gauss + pivot parsial.
export function selesaikanLinier(A, b) {
  const n = b.length;
  // Matriks augmented (salinan agar input tidak berubah)
  const M = A.map((baris, i) => [...baris, b[i]]);
  for (let kol = 0; kol < n; kol++) {
    // Pivot: baris dengan nilai mutlak terbesar di kolom ini
    let pivot = kol;
    for (let r = kol + 1; r < n; r++) if (Math.abs(M[r][kol]) > Math.abs(M[pivot][kol])) pivot = r;
    if (Math.abs(M[pivot][kol]) < 1e-12) throw new Error('Sistem tidak dapat diselesaikan (singular).');
    [M[kol], M[pivot]] = [M[pivot], M[kol]];
    // Eliminasi
    for (let r = 0; r < n; r++) {
      if (r === kol) continue;
      const f = M[r][kol] / M[kol][kol];
      if (f === 0) continue;
      for (let c = kol; c <= n; c++) M[r][c] -= f * M[kol][c];
    }
  }
  return M.map((baris, i) => baris[n] / baris[i]);
}

// Urutkan 4 titik sembarang menjadi [kiri-atas, kanan-atas, kanan-bawah, kiri-bawah].
// Metode jumlah/selisih koordinat: tahan terhadap foto yang sedikit miring.
export function urutkanSudut(titik) {
  if (!Array.isArray(titik) || titik.length !== 4) throw new Error('Butuh tepat 4 titik.');
  const jml = titik.map((p) => p.x + p.y);
  const sel = titik.map((p) => p.x - p.y);
  const ka = titik[jml.indexOf(Math.min(...jml))]; // kiri-atas: x+y terkecil
  const kb = titik[jml.indexOf(Math.max(...jml))]; // kanan-bawah: x+y terbesar
  const kaAtas = titik[sel.indexOf(Math.max(...sel))]; // kanan-atas: x−y terbesar
  const kbBawah = titik[sel.indexOf(Math.min(...sel))]; // kiri-bawah: x−y terkecil
  return [ka, kaAtas, kb, kbBawah];
}

const jarak = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Perkiraan rasio (lebar/tinggi) dari segiempat yang sudah diurutkan.
export function rasioDariSudut(sudutTerurut) {
  const [ka, kaAtas, kb, kbBawah] = sudutTerurut;
  const lebar = Math.max(jarak(ka, kaAtas), jarak(kbBawah, kb));
  const tinggi = Math.max(jarak(ka, kbBawah), jarak(kaAtas, kb));
  if (tinggi < 1e-6) return 1;
  return lebar / tinggi;
}

// Hitung homografi 3×3 yang memetakan titik TUJUAN (x,y) -> SUMBER (u,v).
// dst & src = array 4 titik berpadanan {x,y}. Hasil: [a,b,c,d,e,f,g,h] (i=1).
//   u = (a·x + b·y + c) / (g·x + h·y + 1)
//   v = (d·x + e·y + f) / (g·x + h·y + 1)
export function hitungHomografi(dst, src) {
  if (dst.length !== 4 || src.length !== 4) throw new Error('Butuh 4 pasang titik.');
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = dst[i];
    const { x: u, y: v } = src[i];
    A.push([x, y, 1, 0, 0, 0, -x * u, -y * u]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -x * v, -y * v]); b.push(v);
  }
  const h = selesaikanLinier(A, b);
  return h; // panjang 8
}

// Terapkan homografi ke satu titik tujuan -> titik sumber.
export function petakan(h, x, y) {
  const denom = h[6] * x + h[7] * y + 1;
  return { u: (h[0] * x + h[1] * y + h[2]) / denom, v: (h[3] * x + h[4] * y + h[5]) / denom };
}

// Tentukan ukuran kotak hasil dari sudut terurut + rasio target.
// rasioTarget null = pakai rasio perkiraan dari segiempat. maxSisi membatasi sisi terpanjang.
export function ukuranKotak(sudutTerurut, rasioTarget, maxSisi = 1100) {
  const ar = rasioTarget || rasioDariSudut(sudutTerurut);
  let w; let hgt;
  if (ar >= 1) { w = maxSisi; hgt = Math.round(maxSisi / ar); }
  else { hgt = maxSisi; w = Math.round(maxSisi * ar); }
  return { lebar: Math.max(1, Math.round(w)), tinggi: Math.max(1, hgt) };
}
