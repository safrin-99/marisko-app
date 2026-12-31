// Menyimpan berkas buatan aplikasi ke perangkat
export const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function unduhBerkas(blob, nama) {
  const tautan = document.createElement('a');
  tautan.href = URL.createObjectURL(blob);
  tautan.download = nama;
  tautan.click();
  setTimeout(() => URL.revokeObjectURL(tautan.href), 60000);
}
