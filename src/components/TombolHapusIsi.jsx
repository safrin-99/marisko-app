import React from 'react';
import { X } from 'lucide-react';

// SAKTI: Tombol X untuk mengosongkan satu saringan selalu berada DI DALAM kotaknya dan hanya muncul bila kotaknya terisi.
// Jangan menambah tombol X di luar kotak. Induknya harus "relative", dan kotaknya diberi pr-9 selama tombol ini tampil.
export default function TombolHapusIsi({ label, onClick }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="absolute right-0 top-0 w-9 h-9 flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-stone-900">
      <X className="w-4 h-4" />
    </button>
  );
}
