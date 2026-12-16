import React from 'react';
import { BookOpen, Search, Printer, AlertCircle, RefreshCw, X, Download } from 'lucide-react';
import { useRiwayatHalaman } from '../lib/riwayat';
import PaginasiRiwayat from '../components/PaginasiRiwayat';

export default function BukuServisPage() {
  // SAKTI: Daftar BASTK diambil per halaman (50 baris) dari server; pencarian & filter tanggal di server, lihat lib/riwayat.js
  const riwayat = useRiwayatHalaman({
    tabel: 'bastk_history',
    kolomCari: ['noSurat', 'namaKonsumen'],
    kolomTanggal: 'tglSerah',
    kolomUrut: 'id',
  });

  const handlePrint = (data) => {
    
    // ====================================================================
    // SAKTI: Logika Pemotongan Nama Motor (Hanya Ambil NAMA MOTOR SAJA)
    // Mengambil teks yang berada SEBELUM garis miring "/" pertama.
    // Contoh: "NEW SCOOPY STYLISH / F1C02N47S3 A/T" -> "NEW SCOOPY STYLISH"
    // ====================================================================
    let kodeTipeJenis = data.tipeKendaraan || '-';
    if (kodeTipeJenis.includes('/')) {
      const firstSlashIndex = kodeTipeJenis.indexOf('/');
      kodeTipeJenis = kodeTipeJenis.substring(0, firstSlashIndex).trim(); 
    }

    // Logika Ukuran Font Otomatis untuk Tipe Kendaraan
    let fontClassTipe = "font-normal"; 
    if (kodeTipeJenis.length > 22) {
      fontClassTipe = "font-sangat-kecil"; 
    } else if (kodeTipeJenis.length > 15) {
      fontClassTipe = "font-agak-kecil"; 
    }

    // Logika Pemotongan Alamat (Hanya mengambil bagian sebelum kata "KEC")
    let alamatCetak = data.alamat || '-';
    const upperAlamat = alamatCetak.toUpperCase();
    if (upperAlamat.includes(' KEC')) {
      alamatCetak = alamatCetak.substring(0, upperAlamat.indexOf(' KEC')).trim();
    }

    // Logika Perbaikan dan Format Tanggal Pembelian (DD/MM/YYYY)
    let tglBeli = '-';
    if (data.tglSerah) {
      const parts = data.tglSerah.split('-');
      if (parts.length === 3) {
        tglBeli = `${parts[2]}/${parts[1]}/${parts[0]}`;
      } else {
        tglBeli = data.tglSerah;
      }
    }

    // Logika Pemotongan Nama (PEMOHON / STNK)
    let namaCetak = data.namaKonsumen || '-';
    if (namaCetak.includes('/')) {
      const namaParts = namaCetak.split('/');
      namaCetak = namaParts[namaParts.length - 1].trim(); 
    }

    // Logika Ukuran Font Otomatis Nama (Mengecil jika kepanjangan)
    let fontClassNama = "font-normal"; 
    if (namaCetak.length > 25) {
      fontClassNama = "font-sangat-kecil"; 
    } else if (namaCetak.length > 18) {
      fontClassNama = "font-agak-kecil"; 
    }

    const htmlContent = `
      <html>
        <head>
          <title>Cetak Buku Servis - ${namaCetak}</title>
          <style>
            @media screen {
              body { display: none; }
            }
            
            @media print {
              @page { size: A4 portrait; margin: 0; } 
              body { 
                display: block; 
                padding: 15mm; 
                -webkit-print-color-adjust: exact; 
              }
            }
            
            body { 
              font-family: Arial, sans-serif; 
              line-height: 1;
              color: #000;
              margin: 0;
              background-color: #ffffff;
            }
            table { 
              border-collapse: collapse; 
              width: 100%;
              max-width: 180mm; 
              table-layout: fixed; 
            }
            
            .table-1, .table-2 { margin-bottom: 13pt; } 
            
            .row-sm { height: 12pt; } 
            .row-lg { height: 21pt; } 
            
            .font-normal { font-size: 10pt; } 
            .font-kecil { font-size: 9pt; }   
            
            .font-agak-kecil { font-size: 8.5pt; font-weight: bold; } 
            .font-sangat-kecil { font-size: 7.5pt; font-weight: bold; letter-spacing: -0.5px; } 

            td { 
              padding: 0 4px; 
              vertical-align: middle; 
              white-space: nowrap; 
              overflow: hidden; 
            }
            .col-label { width: 23%; }
            .col-value { width: 25%; }
            .col-gap { width: 4%; }
          </style>
        </head>
        <body onload="window.print();">
          
          <table class="table-1 font-normal">
            <tr class="row-sm">
              <td class="col-label">Tipe/Jenis</td><td class="col-value ${fontClassTipe}">${kodeTipeJenis}</td>
              <td class="col-gap"></td>
              <td class="col-label">Tipe/Jenis</td><td class="col-value ${fontClassTipe}">${kodeTipeJenis}</td>
            </tr>
            <tr class="row-sm">
              <td class="col-label">Warna</td><td class="col-value">${data.warna || '-'}</td>
              <td class="col-gap"></td>
              <td class="col-label">Warna</td><td class="col-value">${data.warna || '-'}</td>
            </tr>
            <tr class="row-sm">
              <td class="col-label">No. Seri Rangka</td><td class="col-value">${data.noRangka || '-'}</td>
              <td class="col-gap"></td>
              <td class="col-label">No. Seri Rangka</td><td class="col-value">${data.noRangka || '-'}</td>
            </tr>
            <tr class="row-sm">
              <td class="col-label">No. Seri Mesin</td><td class="col-value">${data.noMesin || '-'}</td>
              <td class="col-gap"></td>
              <td class="col-label">No. Seri Mesin</td><td class="col-value">${data.noMesin || '-'}</td>
            </tr>
            <tr class="row-sm">
              <td class="col-label">No. Polisi</td><td class="col-value">DN</td>
              <td class="col-gap"></td>
              <td class="col-label">No. Polisi</td><td class="col-value">DN</td>
            </tr>
            <tr class="row-sm">
              <td class="col-label">Nama Pemilik</td><td class="col-value ${fontClassNama}">${namaCetak}</td>
              <td class="col-gap"></td>
              <td class="col-label">Nama Pemilik</td><td class="col-value ${fontClassNama}">${namaCetak}</td>
            </tr>
            <tr class="row-sm">
              <td class="col-label">Alamat</td><td class="col-value">${alamatCetak}</td>
              <td class="col-gap"></td>
              <td class="col-label">Alamat</td><td class="col-value">${alamatCetak}</td>
            </tr>
          </table>

          <table class="table-2">
            <tr class="row-lg">
              <td class="col-label font-normal">No. Polisi</td><td class="col-value font-kecil">DN</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">No. Polisi</td><td class="col-value font-kecil">DN</td>
            </tr>
            <tr class="row-lg">
              <td class="col-label font-normal">No. Rangka</td><td class="col-value font-kecil">${data.noRangka || '-'}</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">No. Rangka</td><td class="col-value font-kecil">${data.noRangka || '-'}</td>
            </tr>
            <tr class="row-lg">
              <td class="col-label font-normal">No. Mesin</td><td class="col-value font-kecil">${data.noMesin || '-'}</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">No. Mesin</td><td class="col-value font-kecil">${data.noMesin || '-'}</td>
            </tr>
            <tr class="row-lg">
              <td class="col-label font-normal">Tgl. Pembelian</td><td class="col-value font-kecil">${tglBeli}</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">Tgl. Pembelian</td><td class="col-value font-kecil">${tglBeli}</td>
            </tr>
          </table>

          <table class="table-3">
            <tr class="row-lg">
              <td class="col-label font-normal">No. Polisi</td><td class="col-value font-kecil">DN</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">No. Polisi</td><td class="col-value font-kecil">DN</td>
            </tr>
            <tr class="row-lg">
              <td class="col-label font-normal">No. Rangka</td><td class="col-value font-kecil">${data.noRangka || '-'}</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">No. Rangka</td><td class="col-value font-kecil">${data.noRangka || '-'}</td>
            </tr>
            <tr class="row-lg">
              <td class="col-label font-normal">No. Mesin</td><td class="col-value font-kecil">${data.noMesin || '-'}</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">No. Mesin</td><td class="col-value font-kecil">${data.noMesin || '-'}</td>
            </tr>
            <tr class="row-lg">
              <td class="col-label font-normal">Tgl. Pembelian</td><td class="col-value font-kecil">${tglBeli}</td>
              <td class="col-gap"></td>
              <td class="col-label font-normal">Tgl. Pembelian</td><td class="col-value font-kecil">${tglBeli}</td>
            </tr>
          </table>

        </body>
      </html>
    `;
    // SAKTI: Cetak lewat bingkai tersembunyi di halaman ini (bukan jendela baru),
    // agar tidak ada jendela putih yang tertinggal setelah dialog cetak ditutup
    document.querySelectorAll('iframe[data-cetak-stiker]').forEach((lama) => lama.remove());
    const bingkai = document.createElement('iframe');
    bingkai.setAttribute('data-cetak-stiker', '');
    bingkai.setAttribute('aria-hidden', 'true');
    bingkai.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(bingkai);
    const dokumen = bingkai.contentWindow.document;
    dokumen.open();
    dokumen.write(htmlContent);
    dokumen.close();
    bingkai.contentWindow.addEventListener('afterprint', () => setTimeout(() => bingkai.remove(), 0));
  };

  const exportToExcel = async () => {
    let semuaData;
    try {
      semuaData = await riwayat.unduhSemua();
    } catch {
      alert('Data belum bisa diambil dari database. Periksa koneksi internet lalu coba lagi.');
      return;
    }
    if (semuaData.length === 0) {
      alert('Tidak ada data untuk diekspor ke Excel.');
      return;
    }

    let csvContent = `No. BASTK,Tanggal BASTK,Nama Konsumen,Tipe Kendaraan,Warna,No. Rangka,No. Mesin\n`;

    semuaData.forEach((row) => {
        const rowData = [
            `"${row.noSurat}"`,
            `"${row.tglSerah}"`,
            `"${row.namaKonsumen}"`,
            `"${row.tipeKendaraan}"`,
            `"${row.warna}"`,
            `"${row.noRangka}"`,
            `"${row.noMesin}"`
        ].join(",");
        csvContent += rowData + "\n";
    });

    const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `Laporan_Buku_Servis_${new Date().toISOString().slice(0,10)}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
        <div>
          <h1 className="ui-page-title"><BookOpen className="w-6 h-6 text-stone-500" /> Cetak Buku Servis</h1>
          <p className="ui-page-subtitle">Cetak stiker identitas buku servis konsumen (terintegrasi otomatis dengan data BASTK).</p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <button onClick={riwayat.segarkan} className="ui-btn-sm flex-1 md:flex-none">
            <RefreshCw className={`w-4 h-4 ${riwayat.isLoading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={exportToExcel} disabled={riwayat.sedangUnduh} className="ui-btn-sm flex-1 md:flex-none">
            {riwayat.sedangUnduh ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Ekspor Excel
          </button>
        </div>
      </div>

      <div className="ui-card overflow-hidden">

        <div className="border-b border-stone-200 px-5 py-3.5 flex flex-col sm:flex-row items-center gap-3 w-full">
          <div className="relative w-full sm:w-1/3">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              placeholder="Cari nama atau No. BASTK..."
              value={riwayat.searchTerm}
              onChange={(e) => riwayat.setSearchTerm(e.target.value)}
              className="ui-search"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="ui-filter-label">Dari:</span>
            <input
              type="date"
              value={riwayat.startDate}
              onChange={(e) => riwayat.setStartDate(e.target.value)}
              className="ui-filter-date"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <span className="ui-filter-label">Sampai:</span>
            <input
              type="date"
              value={riwayat.endDate}
              onChange={(e) => riwayat.setEndDate(e.target.value)}
              className="ui-filter-date"
            />
          </div>

          {riwayat.adaFilter && (
            <button
              onClick={riwayat.resetFilter}
              className="ui-btn-icon ml-auto sm:ml-0"
              title="Reset Filter"
            >
               <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="overflow-auto max-h-[600px] ui-scroll-thin">
          <table className="ui-table min-w-[900px] lg:min-w-full">
            <thead className="ui-thead">
              <tr>
                <th className="ui-th">No. BASTK</th>
                <th className="ui-th">Konsumen & Kendaraan</th>
                <th className="ui-th">Tanggal BASTK</th>
                <th className="ui-th text-right">Aksi</th>
              </tr>
            </thead>
            {/* Saat memuat ulang, isi lama tetap tampil (agak pudar) agar tabel tidak melompat */}
            <tbody className={`divide-y divide-stone-100 ${riwayat.isLoading && riwayat.rows.length > 0 ? 'opacity-60' : ''}`}>
              {riwayat.isLoading && riwayat.rows.length === 0 ? (
                <tr><td colSpan="4" className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</td></tr>
              ) : riwayat.gagal ? (
                <tr><td colSpan="4" className="ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.</td></tr>
              ) : riwayat.rows.length === 0 ? (
                <tr><td colSpan="4" className="ui-empty"><AlertCircle className="w-6 h-6 mx-auto mb-3 text-stone-400" /> {riwayat.adaFilter ? 'Tidak ada data BASTK yang ditemukan.' : 'Belum ada data BASTK.'}</td></tr>
              ) : (
                riwayat.rows.map((item) => (
                  <tr key={item.id} className="ui-tr">
                    <td className="ui-td ui-docno">{item.noSurat}</td>
                    <td className="ui-td whitespace-nowrap">
                      <div className="font-semibold text-stone-900">{item.namaKonsumen}</div>
                      <div className="text-xs text-stone-500 mt-0.5">{item.tipeKendaraan} • {item.warna}</div>
                    </td>
                    <td className="ui-td text-stone-700 whitespace-nowrap">
                      {item.tglSerah ? item.tglSerah.split('-').reverse().join('/') : '-'}
                    </td>
                    <td className="ui-td text-right whitespace-nowrap">
                      <button onClick={() => handlePrint(item)} className="ui-btn-sm">
                        <Printer className="w-4 h-4" /> Cetak Stiker
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginasiRiwayat riwayat={riwayat} />
      </div>
    </div>
  );
}
