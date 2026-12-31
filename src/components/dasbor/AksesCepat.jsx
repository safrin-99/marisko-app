import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Banknote, CalendarDays, ClipboardSignature, FileText, Receipt, ScrollText } from 'lucide-react';

// Jalan pintas sesuai hak akses. Tombol BASTK di sini adalah aksi membuat dokumen, bukan data BASTK.
export default function AksesCepat({ userRole }) {
  const menu = [
    ...(userRole !== 'KARYAWAN' ? [
      { to: '/bastk', icon: FileText, label: 'Buat BASTK Baru', utama: true },
      { to: '/kwitansi-kredit', icon: Receipt, label: 'Kwitansi Kredit' },
      { to: '/kwitansi-cash', icon: Banknote, label: 'Kwitansi Cash' },
      { to: '/kwitansi-indent', icon: ClipboardSignature, label: 'Kwitansi Indent' },
      { to: '/nota', icon: ScrollText, label: 'Nota & Laporan' },
    ] : []),
    // SAKTI: Cuti & Izin untuk ADMIN dan KARYAWAN (akun POS dan KEUANGAN tidak punya menu Cuti)
    ...(!['POS BUOL', 'KEUANGAN'].includes(userRole) ? [{ to: '/cuti', icon: CalendarDays, label: 'Cuti & Izin' }] : []),
  ];
  return (
    <nav aria-label="Akses cepat" className="grid grid-cols-2 sm:grid-cols-3 gap-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
      {menu.map(({ to, icon, label, utama }) => {
        const Icon = icon;
        return (
        <Link key={to} to={to} className={`group flex items-center justify-between gap-2 h-14 px-4 rounded-2xl border text-sm font-semibold transition-colors ${utama ? 'border-brand bg-brand text-brand-fg hover:bg-brand-hover' : 'border-stone-200/80 bg-white text-stone-900 shadow-kartu hover:border-stone-400'}`}>
          <span className="flex items-center gap-2.5 min-w-0"><Icon className={`w-4 h-4 flex-shrink-0 ${utama ? '' : 'text-stone-500'}`} /><span className="leading-tight">{label}</span></span>
          <ArrowUpRight className={`hidden sm:block w-4 h-4 flex-shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none ${utama ? '' : 'text-stone-400'}`} />
        </Link>
        );
      })}
    </nav>
  );
}
