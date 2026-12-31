import { formatRupiah } from '../../lib/angka';
import { useHitungNaik } from './alat';

const bulat = (n) => formatRupiah(Math.round(n));
// Angka yang menghitung naik. tampil: cara menuliskannya. Komponen sendiri supaya tiap langkah hanya menggambar ulang angkanya.
export default function Hitung({ nilai, tampil = bulat }) {
  return tampil(useHitungNaik(nilai || 0));
}
