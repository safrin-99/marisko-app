import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
// SAKTI: Menambahkan Search pada import lucide-react
import { FileText, Edit, Trash2, RefreshCw, Clock, ChevronDown, ChevronLeft, ChevronRight, X, CheckCircle2, AlertCircle, Printer, Search, ScanLine, Info, ClipboardPaste } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../lib/angka';
import { getLogosSignedUrl } from '../lib/storage';
import { tempelGambarPas } from '../lib/gambarPdf';
import { scanKtp, susunAlamat } from '../lib/bacaKtp';
import { jsPDF } from "jspdf";
import { DAFTAR_KATEGORI, OPSI_PEMBIAYAAN } from '../lib/pilihanBastk';

// SAKTI: Penomoran BASTK berurutan per kategori, format: <nomor>/<kode>/<bulan romawi>/<tahun>, mis. 1416/MP/BL/X/2026
const BULAN_ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const POLA_NOMOR = /^\s*(\d+)\/(.+)\/(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\/\d{4}\s*$/;

// SAKTI: Riwayat diambil per halaman dari server agar data berbulan-bulan lalu tetap bisa dibuka dan dicari
const PER_HALAMAN = 50;

// Nomor yang sudah terpakai di dokumen kertas (di luar aplikasi), agar usulan nomor melanjutkan dari sana
const NOMOR_TERPAKAI_DI_LUAR_APLIKASI = { 'BASTK POS BUOL': 1415 };

const ambilNomorUrut = (noSurat) => {
  const cocok = /^\s*(\d+)/.exec(noSurat || '');
  return cocok ? parseInt(cocok[1], 10) : null;
};

// Nomor berikutnya = nomor terbesar dari 10 data terakhir kategori itu + 1.
// Cukup 10 data terakhir agar satu nomor lama yang salah kategori tidak mengacaukan urutan.
const hitungNomorBerikutnya = (rows, kategori) => {
  const angka = (rows || []).slice(0, 10).map((r) => ambilNomorUrut(r.noSurat)).filter((n) => n !== null);
  if (NOMOR_TERPAKAI_DI_LUAR_APLIKASI[kategori]) angka.push(NOMOR_TERPAKAI_DI_LUAR_APLIKASI[kategori]);
  return angka.length > 0 ? Math.max(...angka) + 1 : null;
};

// Kode tengah (mis. MP/BL) & jumlah digit mengikuti data terakhir kategori itu, jadi POS baru
// cukup mengetik nomor pertamanya sekali; bulan romawi & tahun selalu mengikuti tanggal hari ini.
const formatNomorBastk = (nomor, rows) => {
  const contoh = (rows || []).slice(0, 10).map((r) => POLA_NOMOR.exec(r.noSurat || '')).find(Boolean);
  const kode = contoh ? contoh[2] : 'MP/BL';
  const digit = contoh ? contoh[1].length : 0;
  const sekarang = new Date();
  return `${String(nomor).padStart(digit, '0')}/${kode}/${BULAN_ROMAWI[sekarang.getMonth()]}/${sekarang.getFullYear()}`;
};

export default function BastkPage() {
  const [kategori, setKategori] = useState('BASTK INDUK');
  const [historyData, setHistoryData] = useState([]); // baris pada halaman riwayat yang sedang dilihat
  const [totalRiwayat, setTotalRiwayat] = useState(0);
  const [halaman, setHalaman] = useState(0); // halaman yang diminta
  const [halamanTampil, setHalamanTampil] = useState(0); // halaman yang isinya sudah tampil di tabel
  const [gagalMuat, setGagalMuat] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const permintaanTerakhir = useRef(0);
  const permintaanNomor = useRef(0);
  const nomorTerakhirRef = useRef([]); // 10 nomor terakhir kategori ini, untuk usulan nomor otomatis

  const [ttdBase64, setTtdBase64] = useState('');

  const [modal, setModal] = useState({ isOpen: false, type: '', title: '', message: '', actionData: null });
  const [isEditing, setIsEditing] = useState(false);
  const [originalId, setOriginalId] = useState(null);
  const [nomorAsli, setNomorAsli] = useState('');
  const nomorOtomatisRef = useRef('');
  const isAdmin = (localStorage.getItem('adminRole') || '').toUpperCase() === 'ADMIN';
  
  const [noSurat, setNoSurat] = useState('');
  const [tglSerah, setTglSerah] = useState('');
  const [jenisPembiayaan, setJenisPembiayaan] = useState('');
  const [namaKonsumen, setNamaKonsumen] = useState('');
  const [noKtp, setNoKtp] = useState('');
  const [alamat, setAlamat] = useState('');
  // SAKTI: Scan KTP -> isi otomatis Nama, NIK & Alamat (dibaca di browser, foto tidak disimpan)
  const [scanKtpStatus, setScanKtpStatus] = useState({ proses: false, persen: 0, sukses: '', koreksi: '', catatan: [], peringatan: [] });
  const sedangScanKtp = useRef(false);
  const prosesFotoKtpRef = useRef(null);
  const [tipeKendaraan, setTipeKendaraan] = useState('');
  const [tahunCc, setTahunCc] = useState('');
  const [noRangka, setNoRangka] = useState('');
  const [noMesin, setNoMesin] = useState('');
  const [warna, setWarna] = useState('');
  const [hadiah, setHadiah] = useState('');

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // SAKTI: State baru untuk fitur pencarian
  const [searchTerm, setSearchTerm] = useState('');
  const [cariAktif, setCariAktif] = useState(''); // kata kunci yang sudah lewat jeda ketik, dipakai untuk mencari di server

  // SAKTI: State baru untuk Filter Tanggal
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const opsiPembiayaan = OPSI_PEMBIAYAAN;

  const fetchSettingsImages = async () => {
    try {
      const { data } = await supabase.from('dealer_settings').select('*').eq('id', 1).single();
      // URL bertanda tangan sudah unik tiap kali diminta, jadi tidak perlu penanda ?t= lagi
      const ttdUrl = await getLogosSignedUrl(data?.ttd_kacab_url);
      if (ttdUrl) {
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          setTtdBase64(canvas.toDataURL('image/png')); 
        };
        img.src = ttdUrl;
      }
    } catch (err) { console.error("Gagal menarik TTD:", err); }
  };

  // Isi kolom nomor dengan nomor berikutnya, kecuali pengguna sudah mengetik nomor sendiri / sedang mengedit
  const isiNomorOtomatis = (rows) => {
    const berikutnya = hitungNomorBerikutnya(rows, kategori);
    // Kategori tanpa data (mis. POS baru): kosongkan usulan dari kategori lain, nomor pertama diketik sendiri
    const usulan = berikutnya ? formatNomorBastk(berikutnya, rows) : '';
    const usulanSebelumnya = nomorOtomatisRef.current;
    nomorOtomatisRef.current = usulan;
    setNoSurat((prev) => (prev === '' || prev === usulanSebelumnya ? usulan : prev));
  };

  const gagalScanKtp = (pesan) => setScanKtpStatus({ proses: false, persen: 0, sukses: '', koreksi: '', catatan: [], peringatan: [pesan] });

  const prosesFotoKtp = async (file) => {
    if (sedangScanKtp.current) return;
    if (!file.type.startsWith('image/')) {
      gagalScanKtp('File harus berupa foto (JPG/PNG).');
      return;
    }
    sedangScanKtp.current = true;
    setScanKtpStatus({ proses: true, persen: 0, sukses: '', koreksi: '', catatan: [], peringatan: [] });
    try {
      const hasil = await scanKtp(file, (p, keBaca) => setScanKtpStatus((s) => ({ ...s, persen: Math.round(p * 100), keBaca })));
      const alamatKtp = susunAlamat(hasil);
      const terisi = [];
      const peringatan = [];
      if (hasil.nama) { setNamaKonsumen(hasil.nama); terisi.push('Nama'); } else peringatan.push('Nama tidak terbaca.');
      if (hasil.nik) { setNoKtp(hasil.nik); terisi.push('NIK'); } else peringatan.push('NIK tidak terbaca.');
      if (hasil.desa && hasil.kecamatan) { setAlamat(alamatKtp); terisi.push('Alamat'); } else peringatan.push('Desa/Kecamatan tidak terbaca lengkap.');
      peringatan.push(...hasil.peringatan);
      setScanKtpStatus({
        proses: false,
        persen: 100,
        sukses: terisi.length ? `${terisi.join(', ')} terisi dari KTP. Periksa kembali sebelum menyimpan.` : '',
        // Huruf/angka yang dibetulkan otomatis dengan data wilayah Kemendagri, agar admin tahu bagian mana yang perlu dicocokkan
        koreksi: terisi.length && hasil.koreksi.length ? `Dibetulkan otomatis sesuai data wilayah: ${hasil.koreksi.join('; ')}.` : '',
        catatan: terisi.length ? hasil.catatan : [],
        peringatan: terisi.length ? peringatan : ['KTP tidak terbaca. Foto ulang lebih dekat, lurus, terang, dan tidak buram.'],
      });
    } catch {
      gagalScanKtp(navigator.onLine ? 'Gagal membaca KTP. Coba lagi.' : 'Tidak ada koneksi internet (dibutuhkan saat scan pertama kali).');
    } finally {
      sedangScanKtp.current = false;
    }
  };
  // Simpan versi terbaru untuk dipakai penangkap Ctrl+V di bawah
  useEffect(() => { prosesFotoKtpRef.current = prosesFotoKtp; });

  const handleScanKtp = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) prosesFotoKtp(file);
  };

  // SAKTI: Foto KTP bisa langsung ditempel dari WhatsApp (klik kanan foto -> Salin), tanpa download dulu.
  // Ctrl+V di halaman ini langsung memulai scan; tempel teks biasa tidak terpengaruh.
  useEffect(() => {
    const tempel = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      prosesFotoKtpRef.current(item.getAsFile());
    };
    document.addEventListener('paste', tempel);
    return () => document.removeEventListener('paste', tempel);
  }, []);

  // Tombol "Tempel dari WA": baca gambar yang terakhir disalin (browser meminta izin sekali)
  const handleTempelKtp = async () => {
    try {
      if (!navigator.clipboard?.read) throw new Error('tidak didukung');
      for (const item of await navigator.clipboard.read()) {
        const tipe = item.types.find((t) => t.startsWith('image/'));
        if (tipe) {
          const blob = await item.getType(tipe);
          prosesFotoKtp(new File([blob], 'ktp-tempel.png', { type: tipe }));
          return;
        }
      }
      gagalScanKtp('Belum ada foto yang disalin. Di WhatsApp: klik kanan foto KTP → Salin, lalu klik "Tempel dari WA" (atau tekan Ctrl+V).');
    } catch {
      gagalScanKtp('Browser belum mengizinkan membaca foto yang disalin. Tekan Ctrl+V di halaman ini, atau izinkan akses papan klip saat diminta.');
    }
  };

  // SAKTI: Satu halaman (50 baris) riwayat kategori ini; pencarian & filter tanggal dijalankan di server
  const fetchHistory = async () => {
    const ke = ++permintaanTerakhir.current;
    setIsLoading(true);
    setGagalMuat(false);
    let query = supabase
      .from('bastk_history')
      .select('*', { count: 'exact' })
      .eq('kategori', kategori)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(halaman * PER_HALAMAN, halaman * PER_HALAMAN + PER_HALAMAN - 1);
    if (startDate) query = query.gte('tglSerah', startDate);
    if (endDate) query = query.lte('tglSerah', endDate);
    // Tanda baca yang mengganggu filter "or" dibuang dari kata kunci
    const kunci = cariAktif.replace(/[,()%*\\"]/g, ' ').trim();
    if (kunci) query = query.or(`noSurat.ilike.%${kunci}%,namaKonsumen.ilike.%${kunci}%`);
    const { data, count, error, status } = await query;
    if (ke !== permintaanTerakhir.current) return;
    // Halaman yang diminta sudah tidak ada (data berkurang): kembali ke halaman pertama
    if ((status === 416 || error?.code === 'PGRST103') && halaman > 0) {
      setHalaman(0);
      return;
    }
    if (error) {
      setGagalMuat(true);
      setHistoryData([]);
      setTotalRiwayat(0);
      setHalamanTampil(0);
    } else {
      setHistoryData(data || []);
      setTotalRiwayat(count || 0);
      setHalamanTampil(halaman);
    }
    setIsLoading(false);
  };

  // Usulan nomor otomatis memakai 10 nomor terakhir kategori ini, bukan baris pada halaman yang sedang dilihat
  const muatNomorTerakhir = async () => {
    const ke = ++permintaanNomor.current;
    const { data } = await supabase.from('bastk_history').select('noSurat').eq('kategori', kategori).order('created_at', { ascending: false }).limit(10);
    if (ke !== permintaanNomor.current || !data) return;
    nomorTerakhirRef.current = data;
    isiNomorOtomatis(data);
  };

  const segarkan = () => { fetchHistory(); muatNomorTerakhir(); };

  useEffect(() => {
    fetchSettingsImages();
    muatNomorTerakhir();
  }, [kategori]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat ulang saat kategori, halaman, atau filter berubah
    fetchHistory();
  }, [kategori, halaman, cariAktif, startDate, endDate]);

  // Pencarian dijalankan sesaat setelah berhenti mengetik
  useEffect(() => {
    const t = setTimeout(() => { setCariAktif(searchTerm.trim()); setHalaman(0); }, 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const handleSubmit = async (e, izinkanLompat = false) => {
    if (e) e.preventDefault();
    if (!noSurat || !tglSerah || !namaKonsumen || !jenisPembiayaan) {
      setModal({ isOpen: true, type: 'error', title: 'Data Belum Lengkap!', message: 'Mohon isi semua kolom yang diwajibkan sebelum menyimpan.' });
      return;
    }

    setIsSubmitting(true);
    const cleanNoSurat = noSurat.trim();

    const formData = {
      kategori, noSurat: cleanNoSurat, tglSerah, jenisPembiayaan,
      namaKonsumen: namaKonsumen.toUpperCase(), noKtp,
      alamat: alamat.toUpperCase(), tipeKendaraan, tahunCc,
      noRangka: noRangka.toUpperCase(), noMesin: noMesin.toUpperCase(),
      warna: warna.toUpperCase(), hadiah: hadiah || '-'
    };

    const tolakNomorGanda = () => {
      setModal({ isOpen: true, type: 'error', title: 'Peringatan Duplikasi!', message: `Dokumen dengan Nomor BASTK "${cleanNoSurat}" sudah ada di database. Tidak boleh ada data ganda!` });
    };

    try {
      // SAKTI: Nomor BASTK tidak boleh kembar, baik saat input baru maupun saat diedit
      const { data: existing, error: checkError } = await supabase.from('bastk_history').select('id').ilike('noSurat', cleanNoSurat);
      if (checkError) throw checkError;
      if (existing && existing.some((row) => row.id !== originalId)) {
        setIsSubmitting(false);
        tolakNomorGanda();
        return;
      }

      // SAKTI: Nomor harus berurutan, tidak boleh melompat melewati nomor berikutnya di kategori ini
      const nomorDiubah = !isEditing || cleanNoSurat.toLowerCase() !== nomorAsli.trim().toLowerCase();
      if (nomorDiubah && !izinkanLompat) {
        const { data: terakhir, error: urutError } = await supabase.from('bastk_history').select('noSurat').eq('kategori', kategori).order('created_at', { ascending: false }).limit(10);
        if (urutError) throw urutError;
        const berikutnya = hitungNomorBerikutnya(terakhir, kategori);
        const nomorBaru = ambilNomorUrut(cleanNoSurat);
        if (berikutnya && (nomorBaru === null || nomorBaru > berikutnya)) {
          setIsSubmitting(false);
          const usulan = formatNomorBastk(berikutnya, terakhir);
          // ADMIN boleh melompat setelah konfirmasi, untuk nomor yang sudah terpakai di dokumen kertas
          if (isAdmin && nomorBaru !== null) {
            setModal({ isOpen: true, type: 'confirm_lompat', title: 'Nomor Melompat?', message: `Nomor ${kategori} berikutnya seharusnya "${usulan}", tetapi yang diisi "${cleanNoSurat}". Lanjutkan hanya bila nomor di antaranya sudah terpakai di luar aplikasi.` });
          } else {
            setModal({ isOpen: true, type: 'error', title: 'Nomor Tidak Berurutan!', message: `Nomor ${kategori} berikutnya adalah "${usulan}". Nomor BASTK tidak boleh melompat. Bila nomor di antaranya sudah terpakai di luar aplikasi, minta ADMIN yang menginput nomor ini.` });
          }
          return;
        }
      }

      if (isEditing) {
        // SAKTI: Ubah tepat satu baris (berdasarkan id), bukan semua baris yang nomornya sama
        const { data: updated, error } = await supabase.from('bastk_history').update(formData).eq('id', originalId).select();
        if (error) throw error;
        if (!updated || updated.length === 0) throw new Error('Data tidak ditemukan di database. Muat ulang halaman lalu coba lagi.');
        setModal({ isOpen: true, type: 'success', title: 'Berhasil Diupdate!', message: 'Data BASTK telah berhasil diperbarui.', actionData: formData });
        setIsEditing(false);
      } else {
        const { error } = await supabase.from('bastk_history').insert([formData]);
        if (error) throw error;
        setModal({ isOpen: true, type: 'success', title: 'Berhasil Disimpan!', message: 'Dokumen BASTK berhasil dibuat dan siap untuk dicetak.', actionData: formData });
      }
      resetForm();
      muatNomorTerakhir();
      // Dokumen baru muncul paling atas (halaman pertama); setelah edit, tetap di halaman yang sedang dilihat
      if (!isEditing && halaman > 0) setHalaman(0);
      else fetchHistory();
    } catch (err) {
      // Database juga menolak nomor kembar (indeks unik), mis. bila dua orang menyimpan nomor yang sama bersamaan
      if (err?.code === '23505') tolakNomorGanda();
      else setModal({ isOpen: true, type: 'error', title: 'Kesalahan Sistem', message: 'Terjadi kegagalan saat menghubungi server database.' });
    }
    setIsSubmitting(false);
  };

  const handleEdit = (data) => {
    setIsEditing(true);
    setOriginalId(data.id);
    setNomorAsli(data.noSurat || '');
    setNoSurat(data.noSurat); setTglSerah(data.tglSerah); setJenisPembiayaan(data.jenisPembiayaan);
    setNamaKonsumen(data.namaKonsumen); setNoKtp(data.noKtp); setAlamat(data.alamat);
    setTipeKendaraan(data.tipeKendaraan); setTahunCc(data.tahunCc); setNoRangka(data.noRangka);
    setNoMesin(data.noMesin); setWarna(data.warna); setHadiah(data.hadiah);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteRequest = (row) => {
    setModal({ isOpen: true, type: 'confirm_delete', title: 'Yakin Ingin Menghapus?', message: `Dokumen BASTK No: ${row.noSurat} akan dihapus secara permanen dari sistem.`, actionData: row });
  };

  const executeDelete = async (row) => {
    const noSuratId = row.noSurat;
    setModal({ isOpen: false, type: '', title: '', message: '', actionData: null });
    // SAKTI: Pastikan database benar-benar menghapus datanya sebelum bilang "Terhapus"
    // Hapus tepat satu baris (berdasarkan id), bukan semua baris yang nomornya sama
    const { data: deleted, error } = await supabase.from('bastk_history').delete().eq('id', row.id).select();
    muatNomorTerakhir();
    // Bila yang dihapus satu-satunya baris di halaman ini, mundur satu halaman
    if (!error && deleted?.length && historyData.length === 1 && halaman > 0) setHalaman((h) => h - 1);
    else fetchHistory();
    if (error || !deleted || deleted.length === 0) {
      setModal({ isOpen: true, type: 'error', title: 'Gagal Menghapus', message: `Dokumen BASTK No: ${noSuratId} belum terhapus. Periksa koneksi internet lalu coba lagi.`, actionData: null });
      return;
    }
    setModal({ isOpen: true, type: 'success_delete', title: 'Terhapus!', message: 'Data BASTK telah berhasil dihapus.', actionData: null });
  };

  const resetForm = () => {
    setNoSurat(''); setTglSerah(''); setJenisPembiayaan(''); setNamaKonsumen('');
    setNoKtp(''); setAlamat(''); setTipeKendaraan(''); setTahunCc('');
    setNoRangka(''); setNoMesin(''); setWarna(''); setHadiah('');
    setIsEditing(false); setOriginalId(null); setNomorAsli('');
    setScanKtpStatus({ proses: false, persen: 0, sukses: '', koreksi: '', catatan: [], peringatan: [] });
    isiNomorOtomatis(nomorTerakhirRef.current);
  };

  const generateBastkPDF = (data) => {
    const doc = new jsPDF({ format: [215, 330], unit: 'mm' }); 
    let currentY = 20; 
    const dateParts = data.tglSerah.split('-');
    const tglFormatPDF = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;
    
    // JUDUL
    doc.setFontSize(13); doc.setFont("helvetica", "bold");
    const title = "BERITA ACARA SERAH TERIMA KENDARAAN";
    doc.text(title, 107.5, currentY, { align: "center" });
    const titleWidth = doc.getTextWidth(title);
    doc.setLineWidth(0.4);
    doc.line(107.5 - (titleWidth / 2), currentY + 1, 107.5 + (titleWidth / 2), currentY + 1); 
    
    currentY += 10; 
    doc.setFontSize(11); 
    doc.setFont("helvetica", "bold"); 
    doc.setTextColor(0, 0, 0);
    
    const labelX = 76; 
    const colonX = 94;
    
    doc.text("Nomor", labelX, currentY); doc.text(`: ${data.noSurat}`, colonX, currentY);
    currentY += 6;
    doc.text("Tanggal", labelX, currentY); doc.text(`: ${tglFormatPDF}`, colonX, currentY);
    
    // ISI DOKUMEN
    currentY += 12; 
    doc.setFont("helvetica", "normal");
    doc.text("Yang bertanda tangan dibawah ini :", 20, currentY); currentY += 8;
    doc.text("Nama", 30, currentY); doc.text(": BACHTIAR LATIEF", 75, currentY); currentY += 6;
    doc.text("Jabatan", 30, currentY); doc.text(": KACAB", 75, currentY); currentY += 12; 
    
    doc.text("Menyatakan dengan ini :", 20, currentY); currentY += 8;
    doc.text("1.", 20, currentY); doc.text("Kendaraan bermotor dengan spesifikasi seperti tersebut dibawah ini :", 26, currentY); currentY += 8;
    doc.text("Jenis / Type", 30, currentY); doc.text(`: ${data.tipeKendaraan}`, 75, currentY); currentY += 6;
    doc.text("Tahun / CC", 30, currentY); doc.text(`: ${data.tahunCc}`, 75, currentY); currentY += 6;
    doc.text("Warna", 30, currentY); doc.text(`: ${data.warna}`, 75, currentY); currentY += 6;
    doc.text("No. Rangka", 30, currentY); doc.text(`: ${data.noRangka}`, 75, currentY); currentY += 6;
    doc.text("No. Mesin", 30, currentY); doc.text(`: ${data.noMesin}`, 75, currentY); currentY += 10; 
    
    doc.text("2.", 20, currentY); doc.text("Hadiah sebagai berikut:", 26, currentY); currentY += 7;
    doc.text("Jenis Hadiah", 30, currentY); doc.text(`: ${data.hadiah}`, 75, currentY); currentY += 10; 
    
    doc.text("3.", 20, currentY); doc.text("Telah kami serahkan dan telah diterima dengan baik oleh :", 26, currentY); currentY += 8;
    doc.text("Nama", 30, currentY); doc.text(`: ${data.namaKonsumen}`, 75, currentY); currentY += 6;
    doc.text("NO. KTP", 30, currentY); doc.text(`: ${data.noKtp}`, 75, currentY); currentY += 6;
    
    const splitAlamat = doc.splitTextToSize(`: ${data.alamat}`, 115);
    doc.text("Alamat Rumah", 30, currentY); doc.text(splitAlamat, 75, currentY);
    currentY += (splitAlamat.length * 5) + 3; 
    
    let tksP1 = ""; let tksP2 = "";
    if (data.jenisPembiayaan === "CASH") {
      tksP1 = "Penerima kendaraan adalah debitur CV. MARISKO PERKASA BUOL";
      tksP2 = "BPKB dari kendaraan bermotor tersebut pada butir 1 di atas, sedang dalam pengurusan kami, dan apabila telah selesai akan kami serahkan kepada CV. MARISKO PERKASA BUOL sesuai dengan surat pernyataan serah terima kendaraan.";
    } else {
      const namaFinance = opsiPembiayaan.find(o => o.value === data.jenisPembiayaan)?.label || data.jenisPembiayaan;
      tksP1 = `Penerima kendaraan adalah debitur / penerima kredit dari ${namaFinance} CAB. BUOL`;
      tksP2 = `BPKB dari kendaraan bermotor tersebut pada butir 1 di atas, sedang dalam pengurusan kami, dan apabila telah selesai akan kami serahkan kepada ${namaFinance} CAB. BUOL sesuai dengan surat pernyataan serah terima kendaraan.`;
    }

    doc.text("1.", 20, currentY); doc.text(tksP1, 28, currentY, { maxWidth: 165, align: "justify", lineHeightFactor: 1.5 });
    currentY += (doc.splitTextToSize(tksP1, 165).length * 6) + 3; 
    doc.text("2.", 20, currentY); doc.text(tksP2, 28, currentY, { maxWidth: 165, align: "justify", lineHeightFactor: 1.5 });
    currentY += (doc.splitTextToSize(tksP2, 165).length * 6) + 4; 

    const tksP3 = "Demikian surat ini dibuat dengan sebenar-benarnya dan segala akibat hukum yang timbul dari surat ini menjadi tanggung jawab kami.";
    doc.text(tksP3, 20, currentY, { maxWidth: 170, align: "justify", lineHeightFactor: 1.5 });
    currentY += (doc.splitTextToSize(tksP3, 170).length * 6) + 5; 
    
    // AREA TANDA TANGAN
    doc.text("Yang menerima kendaraan", 55, currentY, { align: "center" });
    doc.text("Yang menyerahkan kendaraan", 160, currentY, { align: "center" });
    
    // Ruang tanda tangan 36 mm: cukup untuk cap seukuran cap asli dealer (± 38 mm), jadi nama konsumen
    // dan nama Kepala Cabang turun bersama.
    currentY += 36; 
    
    if (ttdBase64) {
      try {
        // Rasio asli TTD dipertahankan (tidak gepeng). Tinggi maks 37 mm ≈ diameter cap asli: cap mulai tepat
        // di bawah "Yang menyerahkan kendaraan" dan bagian bawahnya boleh mengenai nama, seperti cap asli.
        // Nama ditulis sesudah gambar, jadi tetap terbaca di atas cap.
        tempelGambarPas(doc, ttdBase64, { tengahX: 160, bawahY: currentY + 2, maksLebar: 80, maksTinggi: 37 });
      } catch (e) { console.error("Gagal Render TTD", e); }
    }
    
    doc.setFont("helvetica", "bold");
    // Leasing Adira: kolom TTD konsumen hanya memuat nama pemohon (nama sebelum "/"), bukan nama pasangan
    const namaTtdKonsumen = data.jenisPembiayaan === 'ADIRA'
      ? (data.namaKonsumen.split('/')[0].trim() || data.namaKonsumen)
      : data.namaKonsumen;
    doc.text(namaTtdKonsumen, 55, currentY, { align: "center" }); doc.line(55 - (doc.getTextWidth(namaTtdKonsumen)/2), currentY + 1, 55 + (doc.getTextWidth(namaTtdKonsumen)/2), currentY + 1); 
    doc.text("BACHTIAR LATIEF", 160, currentY, { align: "center" }); doc.line(160 - (doc.getTextWidth("BACHTIAR LATIEF")/2), currentY + 1, 160 + (doc.getTextWidth("BACHTIAR LATIEF")/2), currentY + 1); 
    currentY += 5;
    doc.setFont("helvetica", "normal"); doc.text("KONSUMEN", 55, currentY, { align: "center" }); doc.text("KEPALA CABANG", 160, currentY, { align: "center" });

    window.open(URL.createObjectURL(doc.output('blob')), '_blank');
  };

  const formatDateTime = (isoString, tglSerah) => {
    if (!isoString) return { date: tglSerah, time: '-' };
    const date = new Date(isoString);
    const time = date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const tglSplit = tglSerah.split('-');
    return { date: `${tglSplit[2]}/${tglSplit[1]}/${tglSplit[0]}`, time };
  };

  // =========================================================================
  // SAKTI: Penomoran halaman riwayat (pencarian & filter tanggal sudah dijalankan di server, lihat fetchHistory)
  // =========================================================================
  // Angka "Menampilkan x–y" mengikuti baris yang benar-benar sudah tampil, bukan halaman yang baru diminta
  const dari = totalRiwayat === 0 ? 0 : halamanTampil * PER_HALAMAN + 1;
  const sampai = Math.min(totalRiwayat, (halamanTampil + 1) * PER_HALAMAN);
  const adaSebelumnya = halaman > 0;
  const adaBerikutnya = sampai < totalRiwayat;

  const inputClass = "ui-input";
  const labelClass = "ui-label";

  const renderModal = () => {
    if (!modal.isOpen) return null;
    return createPortal(
      <div className="ui-overlay">
        <div className="absolute inset-0" onClick={() => setModal({ isOpen: false, type: '', title: '', message: '', actionData: null })}></div>
        <div className="ui-modal">
          <div className="flex flex-col items-center text-center">
            {modal.type === 'success' || modal.type === 'success_delete' ? (
              <div className="ui-modal-icon-success"><CheckCircle2 className="w-6 h-6" /></div>
            ) : (
              <div className="ui-modal-icon-danger"><AlertCircle className="w-6 h-6" /></div>
            )}
            <h3 className="ui-modal-title">{modal.title}</h3>
            <p className="ui-modal-text">{modal.message}</p>
            <div className="flex w-full gap-3 justify-center">
              {modal.type === 'confirm_lompat' ? (
                <><button onClick={() => setModal({ isOpen: false, type: '', title: '', message: '', actionData: null })} className="ui-btn-secondary flex-1">Batal</button><button onClick={() => { setModal({ isOpen: false, type: '', title: '', message: '', actionData: null }); handleSubmit(null, true); }} className="ui-btn-primary flex-1">Ya, Lanjutkan</button></>
              ) : modal.type === 'confirm_delete' ? (
                <><button onClick={() => setModal({ isOpen: false, type: '', title: '', message: '', actionData: null })} className="ui-btn-secondary flex-1">Batal</button><button onClick={() => executeDelete(modal.actionData)} className="ui-btn-danger flex-1">Ya, Hapus!</button></>
              ) : modal.type === 'success' ? (
                <><button onClick={() => setModal({ isOpen: false, type: '', title: '', message: '', actionData: null })} className="ui-btn-secondary flex-1">Tutup</button><button onClick={() => { generateBastkPDF(modal.actionData); setModal({ isOpen: false, type: '', title: '', message: '', actionData: null }); }} className="ui-btn-primary flex-1"><Printer className="w-4 h-4" /> Cetak PDF</button></>
              ) : (
                <button onClick={() => setModal({ isOpen: false, type: '', title: '', message: '', actionData: null })} className="ui-btn-primary w-full">Mengerti</button>
              )}
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <>
      {renderModal()}
      <div className="max-w-5xl mx-auto pb-12 space-y-6 relative">
        <div className="ui-card overflow-hidden">
          <div className="p-5 md:p-7">
            <div className="mb-7 flex flex-col md:flex-row md:justify-between md:items-start gap-4">
              <div>
                <h2 className="ui-page-title">{isEditing ? 'Mode Edit Dokumen BASTK' : 'Form Serah Terima Kendaraan'}</h2>
                <p className="ui-page-subtitle">Lengkapi formulir di bawah ini untuk menghasilkan dokumen BASTK yang sah.</p>
              </div>
              {isEditing && (
                <span className="ui-badge-warning w-fit px-2 py-1">
                  <Edit className="w-3.5 h-3.5" /> Sedang Mengedit
                </span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">
              <div className="ui-panel p-4 sm:p-5">
                <label className="ui-label mb-3 text-center md:text-left">Pilih Kategori BASTK</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 md:gap-3">
                  {DAFTAR_KATEGORI.map((nama, idx) => (
                    <button key={nama} type="button" onClick={() => { if (nama === kategori) return; setKategori(nama); setHalaman(0); setHistoryData([]); setIsLoading(true); }} className={kategori === nama ? 'ui-choice-active' : 'ui-choice'}>{idx + 1}. {nama}</button>
                  ))}
                </div>
              </div>

              <section>
                <h3 className="ui-section-title"><span className="ui-step">1</span>Informasi Surat & Konsumen</h3>
                <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex gap-2">
                    <label className={`ui-btn-sm relative cursor-pointer ${scanKtpStatus.proses ? 'opacity-60 pointer-events-none' : ''}`}>
                      <input type="file" accept="image/*" onChange={handleScanKtp} disabled={scanKtpStatus.proses} aria-label="Scan KTP" className="absolute inset-0 opacity-0 cursor-pointer" />
                      {scanKtpStatus.proses
                        ? <><RefreshCw className="w-4 h-4 animate-spin" /> Membaca KTP{scanKtpStatus.keBaca > 1 ? ` (baca ke-${scanKtpStatus.keBaca})` : ''}... {scanKtpStatus.persen}%</>
                        : <><ScanLine className="w-4 h-4" /> Scan KTP</>}
                    </label>
                    {!scanKtpStatus.proses && (
                      <button type="button" onClick={handleTempelKtp} className="ui-btn-sm">
                        <ClipboardPaste className="w-4 h-4" /> Tempel dari WA
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-stone-500">Upload foto KTP, atau salin foto KTP di WhatsApp (klik kanan → Salin) lalu tekan <b>Ctrl+V</b> di halaman ini. Nama, NIK &amp; Alamat terisi otomatis. Foto tidak disimpan.</p>
                </div>
                {(scanKtpStatus.sukses || scanKtpStatus.peringatan.length > 0) && (
                  <div className="mb-4 space-y-2">
                    {scanKtpStatus.sukses && <div className="ui-alert-neutral"><CheckCircle2 className="w-4 h-4 flex-shrink-0 text-green-700" /> {scanKtpStatus.sukses}</div>}
                    {scanKtpStatus.koreksi && <div className="ui-alert-neutral"><Info className="w-4 h-4 flex-shrink-0 text-stone-500" /> {scanKtpStatus.koreksi}</div>}
                    {scanKtpStatus.catatan.map((c) => <div key={c} className="ui-alert-neutral"><Info className="w-4 h-4 flex-shrink-0 text-stone-500" /> {c}</div>)}
                    {scanKtpStatus.peringatan.map((p) => <div key={p} className="ui-alert-danger"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {p}</div>)}
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                  <div><label className={labelClass}>Nomor Surat (BASTK)</label><input type="text" value={noSurat} onChange={(e)=>setNoSurat(e.target.value)} required placeholder="Contoh: 6526/MP/BL/III/2026" className={inputClass} /></div>
                  <div><label className={labelClass}>Tanggal Serah Terima</label><input type="date" value={tglSerah} onChange={(e)=>setTglSerah(e.target.value)} required className={inputClass} /></div>

                  <div className="relative">
                    <label className={labelClass}>Jenis Pembiayaan</label>
                    <div onClick={() => setIsDropdownOpen(!isDropdownOpen)} className={`${inputClass} flex items-center justify-between cursor-pointer select-none ${isDropdownOpen ? 'border-stone-900 ring-3 ring-brand/45' : ''}`}>
                      <span className={jenisPembiayaan ? 'text-stone-900 font-medium' : 'text-stone-500 truncate pr-2'}>{jenisPembiayaan ? opsiPembiayaan.find(o => o.value === jenisPembiayaan)?.label : '-- Pilih Pembiayaan --'}</span>
                      <ChevronDown className={`w-4 h-4 text-stone-500 transition-transform duration-200 flex-shrink-0 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                    </div>
                    {isDropdownOpen && (
                      <>
                        <div className="fixed inset-0 z-10" onClick={() => setIsDropdownOpen(false)}></div>
                        <div className="ui-menu">
                          {opsiPembiayaan.map((opt) => (
                            <div key={opt.value} onClick={() => { setJenisPembiayaan(opt.value); setIsDropdownOpen(false); }} className={jenisPembiayaan === opt.value ? 'ui-menu-item-active' : 'ui-menu-item'}>{opt.label}</div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div><label className={labelClass}>Nama Lengkap Konsumen</label><input type="text" value={namaKonsumen} onChange={(e)=>setNamaKonsumen(e.target.value)} required placeholder="Sesuai KTP" className={inputClass} /></div>
                  <div><label className={labelClass}>Nomor NIK / KTP</label><input type="text" value={noKtp} onChange={(e)=>setNoKtp(e.target.value)} required placeholder="16 digit NIK" className={inputClass} /></div>
                  <div><label className={labelClass}>Alamat Lengkap</label><input type="text" value={alamat} onChange={(e)=>setAlamat(e.target.value)} required placeholder="DESA TALUAN  KEC. MOMUNU  KAB. BUOL" className={inputClass} /></div>
                </div>
              </section>

              <section>
                <h3 className="ui-section-title"><span className="ui-step">2</span>Spesifikasi Kendaraan</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-4">
                  <div><label className={labelClass}>Jenis / Type Kendaraan</label><input type="text" value={tipeKendaraan} onChange={(e)=>setTipeKendaraan(e.target.value)} required placeholder="Beat Sporty CBS / H1B02N41S3 A/T" className={inputClass} /></div>
                  <div><label className={labelClass}>Tahun Pembuatan / CC</label><input type="text" value={tahunCc} onChange={(e)=>setTahunCc(e.target.value)} required placeholder="2026 / 110" className={inputClass} /></div>
                  <div><label className={labelClass}>Nomor Rangka</label><input type="text" value={noRangka} onChange={(e)=>setNoRangka(e.target.value)} required placeholder="MH1..." className={inputClass} /></div>
                  <div><label className={labelClass}>Nomor Mesin</label><input type="text" value={noMesin} onChange={(e)=>setNoMesin(e.target.value)} required placeholder="JM..." className={inputClass} /></div>
                  <div><label className={labelClass}>Warna Kendaraan</label><input type="text" value={warna} onChange={(e)=>setWarna(e.target.value)} required placeholder="Black Red" className={inputClass} /></div>
                  <div><label className={labelClass}>Hadiah (Opsional)</label><input type="text" value={hadiah} onChange={(e)=>setHadiah(e.target.value)} placeholder="Helm / Jaket / -" className={inputClass} /></div>
                </div>
              </section>

              <div className="pt-6 border-t border-stone-200 flex flex-col sm:flex-row justify-end items-center gap-3">
                {isEditing && (
                  <button type="button" disabled={isSubmitting} onClick={resetForm} className="ui-btn-secondary w-full sm:w-auto">
                    <X className="w-4 h-4" /> Batal Edit
                  </button>
                )}
                <button type="submit" disabled={isSubmitting} className="ui-btn-primary w-full sm:w-auto px-8">
                  {isSubmitting ? (
                    <><RefreshCw className="w-4 h-4 animate-spin" /> Memproses...</>
                  ) : isEditing ? (
                    <><Edit className="w-4 h-4" /> Update Data BASTK</>
                  ) : (
                    <><FileText className="w-4 h-4" /> Simpan & Cetak BASTK</>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="ui-card overflow-hidden">

          {/* SAKTI: Judul + Tombol Segarkan Data, lalu baris FITUR SEARCH & FILTER TANGGAL (sama seperti Kwitansi) */}
          <div className="border-b border-stone-200 px-5 py-3.5 flex flex-col justify-between items-start gap-3">

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center w-full gap-3">
              <h3 className="ui-card-title shrink-0">Riwayat {kategori}</h3>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button onClick={segarkan} className="ui-btn-sm flex-1 sm:flex-none">
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 w-full">
              <div className="relative w-full sm:w-1/3">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Cari Nama / No. Surat..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="ui-search"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="ui-filter-label">Dari:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => { setStartDate(e.target.value); setHalaman(0); }}
                  className="ui-filter-date"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <span className="ui-filter-label">Sampai:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => { setEndDate(e.target.value); setHalaman(0); }}
                  className="ui-filter-date"
                />
              </div>

              {(searchTerm || startDate || endDate) && (
                <button
                  onClick={() => { setSearchTerm(''); setCariAktif(''); setStartDate(''); setEndDate(''); setHalaman(0); }}
                  className="ui-btn-icon"
                  title="Reset Filter"
                >
                   <X className="w-4 h-4" />
                </button>
              )}
            </div>

          </div>

          <div className="ui-table-wrap ui-scroll-thin">
            <table className="ui-table min-w-[720px] lg:min-w-full">
              <thead className="ui-thead">
                <tr>
                  <th className="ui-th">No. BASTK</th>
                  <th className="ui-th">Tanggal</th>
                  <th className="ui-th">Nama Konsumen</th>
                  <th className="ui-th text-right">Aksi</th>
                </tr>
              </thead>
              {/* Saat memuat ulang, isi lama tetap tampil (agak pudar) agar tabel tidak melompat tiap mengetik/ganti halaman */}
              <tbody className={`divide-y divide-stone-100 ${isLoading && historyData.length > 0 ? 'opacity-60' : ''}`}>
                {isLoading && historyData.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="ui-empty">
                      <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...
                    </td>
                  </tr>
                ) : gagalMuat ? (
                  <tr>
                    <td colSpan="4" className="ui-empty">
                      <AlertCircle className="w-6 h-6 mx-auto mb-3 text-red-700" /> Gagal terhubung ke server database.
                    </td>
                  </tr>
                ) : historyData.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="ui-empty">
                      Tidak ada data BASTK yang ditemukan.
                    </td>
                  </tr>
                ) : (
                  historyData.map((row) => {
                    const { date, time } = formatDateTime(row.created_at, row.tglSerah);
                    return (
                      <tr key={row.id} className="ui-tr">
                        <td className="ui-td ui-docno">{row.noSurat}</td>
                        <td className="ui-td whitespace-nowrap">
                          <div className="font-medium text-stone-800">{date}</div>
                            <div className="ui-meta">
                              <Clock className="w-3.5 h-3.5" /> Jam: {time}
                            </div>
                        </td>
                        <td className="ui-td font-semibold text-stone-900 uppercase whitespace-nowrap">{row.namaKonsumen}</td>
                        <td className="ui-td">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => generateBastkPDF(row)} className="ui-action">
                              <FileText className="w-3.5 h-3.5" /> PDF
                            </button>
                            <button onClick={() => handleEdit(row)} className="ui-action">
                              <Edit className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button onClick={() => handleDeleteRequest(row)} className="ui-action-danger">
                              <Trash2 className="w-3.5 h-3.5" /> Del
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-t border-stone-200">
            <p className="text-xs text-stone-500 tabular-nums">Menampilkan <b className="text-stone-900">{dari}–{sampai}</b> dari <b className="text-stone-900">{formatRupiah(totalRiwayat)}</b> data</p>
            <div className="flex items-center gap-2">
              <button onClick={() => setHalaman((h) => h - 1)} disabled={!adaSebelumnya || isLoading} className={`ui-btn-sm flex-1 sm:flex-none ${!adaSebelumnya ? 'opacity-60 pointer-events-none' : ''}`}>
                <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
              </button>
              <button onClick={() => setHalaman((h) => h + 1)} disabled={!adaBerikutnya || isLoading} className={`ui-btn-sm flex-1 sm:flex-none ${!adaBerikutnya ? 'opacity-60 pointer-events-none' : ''}`}>
                Selanjutnya <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
