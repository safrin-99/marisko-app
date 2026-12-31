import React from 'react';
import DasborPenjualan from '../components/dasbor/DasborPenjualan';
import DasborRingkas from '../components/dasbor/DasborRingkas';

// SAKTI: Data penjualan hanya boleh dibaca ADMIN (database juga menolak peran lain), jadi peran lain punya dasbor ringkas sendiri.
export default function DashboardPage() {
  const adminName = localStorage.getItem('adminName') || 'Admin';
  const userRole = localStorage.getItem('adminRole')?.toUpperCase() || '';
  return userRole === 'ADMIN' ? <DasborPenjualan adminName={adminName} /> : <DasborRingkas adminName={adminName} userRole={userRole} />;
}
