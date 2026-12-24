// Lokasi pengirim berkas Print Station. Nilai di database (antrean_cetak.pos) diisi otomatis dari akun pengirim.
export const DAFTAR_POS = [
  { id: 'INDUK', label: 'Induk' },
  { id: 'POS BUOL', label: 'POS Buol' },
  { id: 'POS LAKEA', label: 'POS Lakea' },
];

export const labelPos = (id) => DAFTAR_POS.find((p) => p.id === id)?.label || 'Induk';

// POS Buol & POS Lakea memakai role yang sama; dibedakan dari email/nama akun.
// HARUS sama dengan fungsi private.app_pos() di supabase/15_print_station_pos.sql
export const posAkun = ({ role, email = '', nama = '' }) => {
  if (role !== 'POS BUOL') return 'INDUK';
  return /lakea/i.test(`${email} ${nama}`) ? 'POS LAKEA' : 'POS BUOL';
};
