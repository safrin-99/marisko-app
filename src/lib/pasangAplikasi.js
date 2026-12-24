import { useSyncExternalStore } from 'react';

// SAKTI: Memasang MARISKO.APP ke layar utama HP (atau laptop) seperti aplikasi biasa.
// Chrome mengirim 'beforeinstallprompt' bila syaratnya terpenuhi (manifest + ikon, pernah diketuk, dan dibuka
// minimal 30 detik). Tawarannya ditahan di sini lalu ditampilkan dengan tombol sendiri. iPhone tidak punya
// tawaran seperti itu, jadi hanya bisa ditunjukkan caranya.
const KUNCI_TUNDA = 'pasangAplikasiDitunda';
const LAMA_TUNDA = 7 * 24 * 60 * 60 * 1000;

const agen = navigator.userAgent;
const iphone = /iPhone|iPad|iPod/.test(agen) || (/Macintosh/.test(agen) && navigator.maxTouchPoints > 1);
const terpasang = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const layarSentuh = window.matchMedia('(pointer: coarse)').matches;

const masihDitunda = () => Date.now() - Number(localStorage.getItem(KUNCI_TUNDA) || 0) < LAMA_TUNDA;

let tawaran = null;
let keadaan = { bisa: iphone && !terpasang, iphone, banner: iphone && !terpasang && !masihDitunda() };
const pendengar = new Set();
const ubah = (baru) => { keadaan = { ...keadaan, ...baru }; pendengar.forEach((p) => p()); };

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  tawaran = e;
  // Banner hanya untuk HP; di laptop cukup tombol di menu samping
  ubah({ bisa: true, banner: layarSentuh && !masihDitunda() });
});
window.addEventListener('appinstalled', () => { tawaran = null; ubah({ bisa: false, banner: false }); });

export const tundaPasang = () => {
  localStorage.setItem(KUNCI_TUNDA, String(Date.now()));
  ubah({ banner: false });
};

export const pasangAplikasi = async () => {
  if (!tawaran) { ubah({ banner: true }); return; } // iPhone: tampilkan caranya
  const ini = tawaran;
  tawaran = null; // satu tawaran hanya bisa dipakai sekali; Chrome mengirim yang baru bila dibatalkan
  ubah({ bisa: false, banner: false });
  ini.prompt();
  const { outcome } = await ini.userChoice;
  if (outcome !== 'accepted') tundaPasang();
};

export const usePasangAplikasi = () => useSyncExternalStore(
  (p) => { pendengar.add(p); return () => pendengar.delete(p); },
  () => keadaan
);
