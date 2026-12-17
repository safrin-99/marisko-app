// SAKTI: Tampilkan jendela cetak browser LANGSUNG untuk sebuah PDF (tanpa tab baru), seperti aplikasi GAS.
// PDF dimuat di bingkai (iframe) tersembunyi, lalu print() dipanggil. Bila penampil PDF browser tidak tersedia
// (bingkai tidak selesai dimuat dalam batas waktu), hasilnya false agar pemanggil memakai cara cadangan.
// Catatan: browser tidak memberi tahu apakah pengguna menekan "Print" atau "Cancel".

let bingkaiSebelumnya = null;

const lepasBingkai = (bingkai) => {
  if (!bingkai) return;
  URL.revokeObjectURL(bingkai.src);
  bingkai.remove();
};

export function cetakPdfLangsung(blob, batasMs = 8000) {
  return new Promise((selesai) => {
    // Bingkai cetakan sebelumnya baru dilepas sekarang (melepasnya lebih awal bisa menutup jendela cetak yang masih terbuka)
    lepasBingkai(bingkaiSebelumnya);
    bingkaiSebelumnya = null;

    const bingkai = document.createElement('iframe');
    bingkai.setAttribute('aria-hidden', 'true');
    bingkai.tabIndex = -1;
    bingkai.title = 'Cetak berkas';
    bingkai.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';

    let beres = false;
    const akhiri = (berhasil) => {
      if (beres) return;
      beres = true;
      clearTimeout(pewaktu);
      if (berhasil) bingkaiSebelumnya = bingkai;
      else lepasBingkai(bingkai);
      selesai(berhasil);
    };
    const pewaktu = setTimeout(() => akhiri(false), batasMs);

    bingkai.onload = () => {
      // Beri jeda singkat agar penampil PDF siap sebelum jendela cetak dibuka
      setTimeout(() => {
        try {
          bingkai.contentWindow.focus();
          bingkai.contentWindow.print();
          akhiri(true);
        } catch {
          akhiri(false);
        }
      }, 150);
    };
    bingkai.src = URL.createObjectURL(blob);
    document.body.appendChild(bingkai);
  });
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
