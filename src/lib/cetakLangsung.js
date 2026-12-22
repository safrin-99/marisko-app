// SAKTI: Tampilkan jendela cetak browser LANGSUNG untuk sebuah PDF (tanpa tab baru), seperti aplikasi GAS.
// PDF dimuat di bingkai (iframe) tersembunyi, lalu print() dipanggil.
//
// print() pada PDF langsung kembali SEBELUM jendela cetak muncul, dan browser tidak memberi tahu apakah pengguna
// menekan "Print" atau "Cancel". Yang bisa diketahui: halaman kehilangan fokus tepat saat jendela cetak terbuka dan
// mendapatkannya lagi saat jendela ditutup. Bingkai TIDAK boleh dilepas sebelum itu: jendela cetaknya ikut batal.

const JEDA_PENAMPIL_MS = 150; // penampil PDF butuh sesaat setelah onload sebelum bisa mencetak
const UMUR_SETELAH_CETAK_MS = 60000;
// Penghitung detik sejak dipanggil
export const hitungDetik = () => { const mulai = performance.now(); return () => (performance.now() - mulai) / 1000; };
const jeda = (ms) => new Promise((r) => setTimeout(r, ms));

// Muat PDF ke bingkai tersembunyi. Dipanggil lebih dulu (saat kursor menyentuh tombol Cetak) agar jendela cetak cepat muncul.
export function siapkanCetak(blob, batasMs = 8000) {
  const bingkai = document.createElement('iframe');
  bingkai.setAttribute('aria-hidden', 'true');
  bingkai.tabIndex = -1;
  bingkai.title = 'Cetak berkas';
  bingkai.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  const alamat = URL.createObjectURL(blob);
  const siap = new Promise((selesai) => {
    bingkai.onload = () => setTimeout(() => selesai(true), JEDA_PENAMPIL_MS);
    setTimeout(() => selesai(false), batasMs); // penampil PDF tidak tersedia
  });
  bingkai.src = alamat;
  document.body.appendChild(bingkai);
  const lepas = () => { bingkai.remove(); URL.revokeObjectURL(alamat); };
  return { blob, bingkai, siap, lepas };
}

// Nyalakan penampil PDF Chrome dengan PDF kosong. Menyalakannya pertama kali adalah bagian paling lambat dari mencetak
// (±1 detik di komputer lambat; berikutnya ±0,1 detik), jadi dilakukan saat halaman dibuka, bukan saat diklik.
// Mengembalikan fungsi untuk melepasnya; selama terpasang, penampilnya tetap menyala.
export function panaskanPenampilPdf() {
  const isi = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF';
  return siapkanCetak(new Blob([isi], { type: 'application/pdf' })).lepas;
}

// Tunggu sampai halaman (tidak) berfokus, stabil selama `stabilMs`; false bila lewat batas waktu
async function tungguFokus(berfokus, { batasMs = Infinity, stabilMs = 0 } = {}) {
  const mulai = Date.now();
  let sejak = null;
  while (Date.now() - mulai < batasMs) {
    if (document.hasFocus() === berfokus) {
      sejak ??= Date.now();
      if (Date.now() - sejak >= stabilMs) return true;
    } else sejak = null;
    await jeda(40);
  }
  return false;
}

// Buka jendela cetak lalu tunggu sampai DITUTUP. Hasil:
//   'ditutup'     jendela cetak sempat terbuka dan sudah ditutup (Print atau Cancel)
//   'tidak_pasti' print() dipanggil tetapi jendela cetak tidak terdeteksi
//   'gagal'       penampil PDF tidak tersedia; pakai bukaPdfCadangan
export async function cetakPdfLangsung(persiapan, { batasTerbukaMs = 12000, saatTerbuka } = {}) {
  if (!(await persiapan.siap)) { persiapan.lepas(); return 'gagal'; }
  try {
    persiapan.bingkai.contentWindow.print();
  } catch {
    persiapan.lepas();
    return 'gagal';
  }
  const terbuka = await tungguFokus(false, { batasMs: batasTerbukaMs });
  if (terbuka) {
    saatTerbuka?.();
    await tungguFokus(true, { stabilMs: 200 });
  }
  setTimeout(persiapan.lepas, UMUR_SETELAH_CETAK_MS); // printer mungkin masih membaca datanya
  return terbuka ? 'ditutup' : 'tidak_pasti';
}

// Cadangan bila jendela cetak langsung tidak bisa: buka PDF di tab baru; bila diblokir, unduh berkasnya.
export function bukaPdfCadangan(blob, namaBerkas) {
  const alamat = URL.createObjectURL(blob);
  setTimeout(() => URL.revokeObjectURL(alamat), 120000); // cukup lama agar tab/unduhan sempat memuatnya
  const jendela = window.open(alamat, '_blank');
  if (jendela) return 'tab';
  const tautan = document.createElement('a');
  tautan.href = alamat;
  tautan.download = namaBerkas;
  document.body.appendChild(tautan);
  tautan.click();
  tautan.remove();
  return 'unduh';
}
