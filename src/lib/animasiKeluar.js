// SAKTI: Animasi tutup untuk semua popup, dropdown, dan panel notifikasi di satu tempat.
// React langsung membuang elemen saat ditutup, jadi layar melompat dalam satu frame. Di sini elemen yang baru
// dibuang dipasang kembali sebentar hanya sebagai gambar (tidak bisa diklik atau difokus), memudar, lalu dibuang.
// Halaman tidak perlu tahu: cukup memakai .ui-overlay, .ui-menu, atau atribut data-keluar.
export const LAMA_KELUAR = 220; // milidetik, sama dengan --animate-*-out di index.css

const SASARAN = '.ui-overlay, .ui-menu, [data-keluar]';

const pudarkan = (el, induk, sesudah) => {
  el.dataset.memudar = '';
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');
  el.style.pointerEvents = 'none';
  // Popup yang sama bisa langsung dibuka lagi; id ganda membuat label menunjuk ke isian yang salah
  el.querySelectorAll('[id]').forEach((anak) => anak.removeAttribute('id'));
  if (el.classList.contains('ui-overlay')) {
    el.classList.add('ui-overlay-closing');
    el.querySelector('.ui-modal')?.classList.add('ui-modal-closing');
  } else {
    el.classList.add('ui-keluar');
  }
  // Di posisi semula, supaya popup pengganti (mis. konfirmasi lalu hasil) tetap berada di atasnya
  induk.insertBefore(el, sesudah?.parentNode === induk ? sesudah : null);
  setTimeout(() => el.remove(), LAMA_KELUAR);
};

export const pasangAnimasiKeluar = () => {
  const kurangiGerak = window.matchMedia('(prefers-reduced-motion: reduce)');
  new MutationObserver((catatan) => {
    if (kurangiGerak.matches) return;
    catatan.forEach(({ target, removedNodes, nextSibling }) => {
      if (!target.isConnected) return;
      removedNodes.forEach((el) => {
        if (el.nodeType !== 1 || el.isConnected || !el.matches(SASARAN)) return;
        // Yang sudah memudar sendiri (popup Keluar & Akun) atau sudah selesai di sini tidak diulang
        if ('memudar' in el.dataset || el.classList.contains('ui-overlay-closing')) return;
        pudarkan(el, target, nextSibling);
      });
    });
  }).observe(document.body, { childList: true, subtree: true });
};
