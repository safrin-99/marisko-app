import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Popup formulir untuk halaman Payroll: judul, isi, dan tombol di bawah. Esc atau klik di luar = batal.
// Tanpa onSimpan = hanya untuk dibaca, tombolnya cuma Tutup.
export default function Modal({ judul, keterangan, onTutup, onSimpan, isSubmitting, pesan, children, lebar = '', labelSimpan = 'Simpan', labelProses = 'Menyimpan...', onLanjut, nonaktif = false }) {
  useEffect(() => {
    const tekan = (e) => { if (e.key === 'Escape') onTutup(); };
    document.addEventListener('keydown', tekan);
    return () => document.removeEventListener('keydown', tekan);
  }, [onTutup]);

  return createPortal(
    <div className="ui-overlay">
      <div className="absolute inset-0" onClick={onTutup}></div>
      <form role="dialog" aria-modal="true" aria-label={judul} className={`ui-modal ${lebar}`} onSubmit={(e) => { e.preventDefault(); onSimpan?.(); }}>
        <h3 className="ui-modal-title">{judul}</h3>
        {keterangan && <p className="mb-5 text-sm text-stone-600">{keterangan}</p>}
        <div className="space-y-4">{children}</div>
        {pesan && <div role="alert" className="ui-alert-danger mt-4">{pesan}</div>}
        <div className="flex gap-3 mt-6">
          <button type="button" onClick={onTutup} className="ui-btn-secondary flex-1">{onSimpan ? 'Batal' : 'Tutup'}</button>
          {onSimpan && <button type="submit" disabled={isSubmitting || nonaktif} className={`${onLanjut ? 'ui-btn-secondary' : 'ui-btn-primary'} flex-1`}>{isSubmitting ? labelProses : labelSimpan}</button>}
          {onLanjut && <button type="button" disabled={isSubmitting || nonaktif} onClick={onLanjut} className="ui-btn-primary flex-1">Simpan, Lanjut</button>}
        </div>
      </form>
    </div>,
    document.body
  );
}
