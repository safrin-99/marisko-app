import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

// Popup formulir untuk halaman Payroll: judul, isi, dan tombol di bawah. Esc atau klik di luar = batal.
export default function Modal({ judul, keterangan, onTutup, onSimpan, isSubmitting, pesan, children }) {
  useEffect(() => {
    const tekan = (e) => { if (e.key === 'Escape') onTutup(); };
    document.addEventListener('keydown', tekan);
    return () => document.removeEventListener('keydown', tekan);
  }, [onTutup]);

  return createPortal(
    <div className="ui-overlay">
      <div className="absolute inset-0" onClick={onTutup}></div>
      <form role="dialog" aria-modal="true" aria-label={judul} className="ui-modal" onSubmit={(e) => { e.preventDefault(); onSimpan(); }}>
        <h3 className="ui-modal-title">{judul}</h3>
        {keterangan && <p className="mb-5 text-sm text-stone-600">{keterangan}</p>}
        <div className="space-y-4">{children}</div>
        {pesan && <div role="alert" className="ui-alert-danger mt-4">{pesan}</div>}
        <div className="flex gap-3 mt-6">
          <button type="button" onClick={onTutup} className="ui-btn-secondary flex-1">Batal</button>
          <button type="submit" disabled={isSubmitting} className="ui-btn-primary flex-1">{isSubmitting ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </form>
    </div>,
    document.body
  );
}
