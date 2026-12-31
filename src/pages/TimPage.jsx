import React from 'react';
import DasborPenjualan from '../components/dasbor/DasborPenjualan';

export default function TimPage() {
  return <DasborPenjualan tim adminName={localStorage.getItem('adminName') || ''} />;
}
