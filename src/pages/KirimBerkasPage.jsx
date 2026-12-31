import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Send, ImagePlus, RotateCcw, RotateCw, Trash2, RefreshCw, CheckCircle2, AlertCircle, Crop, ArrowUpDown, MapPin } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { ambilAkunAktif } from '../lib/auth';
import { posAkun, labelPos } from '../lib/pos';
import { kompresFoto } from '../lib/kompres';
import { unggahBerkas } from '../lib/berkas';
import { LAYOUT_KTP } from '../lib/tataLetak';
import { infoSusunan, kolomUntuk, rapikanNilai, bersihkanForm, periksaForm, hitungTotal, kolomKosong } from '../lib/formSusunan';
import PemotongPerspektif from '../components/PemotongPerspektif';

// SAKTI: Print Station — Marketing/CS mengirim foto berkas konsumen ke antrean cetak. Foto dikecilkan di browser,
// lalu diunggah PARALEL lewat Penjaga Berkas (R2 privat). ADMIN mencetaknya dari halaman Antrean Cetak.
const MODAL_TUTUP = { isOpen: false, type: '', title: '', message: '' };
const MAKS_FOTO = 12;

// Kunci versi foto yang akan diunggah: berubah bila diputar atau dipotong ulang
const kunciKompres = (f) => `${f.putaran}|${f.potongan ? f.potongan.url : 'asli'}`;

export default function KirimBerkasPage() {
  const [kategori, setKategori] = useState([]);
  const [muatKategori, setMuatKategori] = useState(true);
  const [gagalKategori, setGagalKategori] = useState(false);
  const [dipilih, setDipilih] = useState(null);
  const [foto, setFoto] = useState([]); // { id, file, url, putaran, potongan: null | { blob, url, sudut, putaranSumber } }
  const [sunting, setSunting] = useState(null); // id foto yang sedang dipotong (editor 4 sudut)
  const [jumlahLembar, setJumlahLembar] = useState(1);
  const [catatan, setCatatan] = useState('');
  const [dataForm, setDataForm] = useState({}); // isi "Data Pengajuan" (KTP 3 / KTP 4 / Pemohon & STNK)
  const [tandaiKosong, setTandaiKosong] = useState(false); // setelah Kirim ditolak: isian wajib yang kosong ditandai merah
  const [mengirim, setMengirim] = useState(false);
  const [progres, setProgres] = useState('');
  const [modal, setModal] = useState(MODAL_TUTUP);
  const idBerikut = useRef(1);
  const inputFile = useRef(null);
  // Akun Marketing/CS dipakai bersama, jadi nama pengirim DIKETIK dan diingat di perangkat ini.
  // ADMIN: terisi otomatis dengan nama akunnya.
  // Akun yang sedang login: menentukan antrean masuk tab Induk / POS Buol / POS Lakea (diputuskan database)
  const [akun, setAkun] = useState(null);
  useEffect(() => { ambilAkunAktif().then(setAkun); }, []);
  // MARKETING / CS: menentukan label MKT / CS di Antrean Cetak (seperti GAS). Diingat di perangkat ini.
  const [bagian, setBagian] = useState(() => {
    try { const b = localStorage.getItem('printBagianPengirim'); return b === 'MARKETING' || b === 'CS' ? b : ''; } catch { return ''; }
  });
  const [namaPengirim, setNamaPengirim] = useState(() => {
    try {
      const tersimpan = localStorage.getItem('printNamaPengirim');
      if (tersimpan) return tersimpan;
      return (localStorage.getItem('adminRole') || '').toUpperCase() === 'ADMIN' ? (localStorage.getItem('adminName') || '').toUpperCase() : '';
    } catch { return ''; }
  });

  const muatDaftarKategori = async () => {
    setMuatKategori(true);
    setGagalKategori(false);
    const { data, error } = await supabase.from('kategori_cetak').select('*').eq('is_active', true).order('urutan_tampil', { ascending: true });
    if (error) { setGagalKategori(true); setKategori([]); }
    else setKategori(data || []);
    setMuatKategori(false);
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- memuat daftar kategori sekali saat halaman dibuka
    muatDaftarKategori();
  }, []);

  // Alamat pratinjau dibersihkan saat halaman ditutup
  const fotoRef = useRef(foto);
  useEffect(() => { fotoRef.current = foto; });
  const lepasUrl = (f) => { URL.revokeObjectURL(f.url); if (f.potongan) URL.revokeObjectURL(f.potongan.url); };
  useEffect(() => () => fotoRef.current.forEach(lepasUrl), []);

  // Lebih cepat terkirim: foto dikecilkan di LATAR segera setelah dipilih/dipotong/diputar, satu per satu
  // (agar memori HP tidak habis). Saat "Kirim" ditekan, sebagian besar foto sudah siap langsung diunggah.
  const siapUnggah = useRef(new Map()); // id foto -> { kunci, janji: Promise<Blob|null> }
  const antreKompres = useRef(Promise.resolve());
  const jadwalkanKompres = useCallback((f) => {
    const kunci = kunciKompres(f);
    const ada = siapUnggah.current.get(f.id);
    if (ada && ada.kunci === kunci) return ada.janji;
    const sumber = f.potongan ? f.potongan.blob : f.file;
    // Versi lama yang sudah diganti (mis. diputar lagi) dilewati agar tidak membuang waktu
    const masihDipakai = () => siapUnggah.current.get(f.id)?.kunci === kunci;
    const janji = antreKompres.current.then(() => (masihDipakai() ? kompresFoto(sumber, f.putaran) : null));
    antreKompres.current = janji.catch(() => null);
    janji.catch(() => null); // galat ditangani saat foto benar-benar dikirim
    siapUnggah.current.set(f.id, { kunci, janji });
    return janji;
  }, []);
  useEffect(() => {
    const idAda = new Set(foto.map((f) => f.id));
    for (const id of siapUnggah.current.keys()) if (!idAda.has(id)) siapUnggah.current.delete(id);
    foto.forEach(jadwalkanKompres);
  }, [foto, jadwalkanKompres]);
  const fotoSiapUnggah = async (f) => {
    try {
      const ada = siapUnggah.current.get(f.id);
      const hasil = ada && ada.kunci === kunciKompres(f) ? await ada.janji : null;
      if (hasil) return hasil;
    } catch { /* dicoba ulang langsung di bawah */ }
    return kompresFoto(f.potongan ? f.potongan.blob : f.file, f.putaran);
  };

  // Jenis berformulir (KTP 3, KTP 4, Pemohon & STNK) memakai jumlah foto tertentu & data pengajuan yang ikut tercetak
  const susunan = dipilih ? infoSusunan(dipilih.kode_layout) : null;
  const maksFoto = susunan ? susunan.foto.length : MAKS_FOTO;
  const kolomForm = dipilih ? kolomUntuk(dipilih.kode_layout) : [];
  const isianKosong = tandaiKosong && dipilih ? new Set(kolomKosong(dipilih.kode_layout, dataForm)) : new Set();
  const fotoBerlebih = foto.length - maksFoto;

  const tambahFoto = (daftar) => {
    const gambar = Array.from(daftar || []).filter((f) => f.type.startsWith('image/'));
    if (gambar.length === 0) return;
    const ruang = Math.max(0, maksFoto - foto.length);
    const dipakai = gambar.slice(0, ruang);
    setFoto((lama) => [...lama, ...dipakai.map((file) => ({ id: idBerikut.current++, file, url: URL.createObjectURL(file), putaran: 0, potongan: null }))]);
    if (dipakai.length < gambar.length) {
      setModal({ isOpen: true, type: 'error', title: 'Foto Melebihi Batas', message: `${dipilih ? dipilih.nama_kategori : 'Pengajuan ini'} memakai paling banyak ${maksFoto} foto. ${gambar.length - dipakai.length} foto tidak ditambahkan.` });
    }
  };
  // SAKTI: Teks disimpan apa adanya selama diketik dan hanya TAMPIL kapital lewat CSS. Mengubahnya di tengah ketikan membuat keyboard HP
  // menghapus atau mengulang kata saat spasi ditekan. Huruf kapital yang sebenarnya dipasang bersihkanForm saat disimpan.
  const ubahKolom = (k, nilai) => setDataForm((d) => ({ ...d, [k.kunci]: k.jenis === 'teks' ? nilai : rapikanNilai(k, nilai) }));
  // Pemohon & STNK: foto #1 = KTP Pemohon, #2 = KTP STNK/BPKB — tombol tukar bila terbalik
  const tukarUrutan = () => setFoto((lama) => (lama.length === 2 ? [lama[1], lama[0]] : lama));
  const putar = (id, arah) => setFoto((lama) => lama.map((f) => (f.id === id ? { ...f, putaran: (f.putaran + arah + 4) % 4 } : f)));
  const hapusFoto = (id) => setFoto((lama) => {
    const f = lama.find((x) => x.id === id);
    if (f) lepasUrl(f);
    return lama.filter((x) => x.id !== id);
  });

  // Potong 4 sudut: hasilnya sudah tegak, jadi putaran kartu kembali 0 (putaran berikutnya berlaku untuk hasil potongan)
  const terapkanPotongan = (id, potongan) => setFoto((lama) => lama.map((f) => {
    if (f.id !== id) return f;
    if (f.potongan) URL.revokeObjectURL(f.potongan.url);
    return { ...f, potongan, putaran: 0 };
  }));
  const kembalikanAsli = (id) => setFoto((lama) => lama.map((f) => {
    if (f.id !== id || !f.potongan) return f;
    URL.revokeObjectURL(f.potongan.url);
    return { ...f, putaran: f.potongan.putaranSumber, potongan: null };
  }));

  // Brosur dicetak apa adanya; dokumen lain bisa dipotong. Slot KTP: hasil dikunci ke rasio kartu.
  const bolehPotong = !!dipilih && !dipilih.is_brosur;
  const layoutKtp = !!dipilih && LAYOUT_KTP.includes(dipilih.kode_layout);
  const fotoSunting = foto.find((f) => f.id === sunting) || null;

  const reset = () => {
    foto.forEach(lepasUrl);
    setFoto([]);
    setDipilih(null);
    setJumlahLembar(1);
    setCatatan('');
    setDataForm({});
    setTandaiKosong(false);
    if (inputFile.current) inputFile.current.value = '';
  };

  const kirim = async () => {
    const namaBersih = namaPengirim.replace(/\s+/g, ' ').trim().toUpperCase();
    if (namaBersih.length < 2) { setModal({ isOpen: true, type: 'error', title: 'Isi Nama Pengirim', message: 'Tulis nama Marketing / CS yang mengirim berkas ini.' }); return; }
    if (bagian !== 'MARKETING' && bagian !== 'CS') { setModal({ isOpen: true, type: 'error', title: 'Pilih Marketing / CS', message: 'Pilih apakah Anda Marketing atau CS.' }); return; }
    if (!dipilih) { setModal({ isOpen: true, type: 'error', title: 'Pilih Jenis Dokumen', message: 'Pilih dulu jenis susunan cetak yang diinginkan.' }); return; }
    if (foto.length === 0 && maksFoto > 0) { setModal({ isOpen: true, type: 'error', title: 'Belum Ada Foto', message: 'Tambahkan minimal satu foto dokumen.' }); return; }
    if (dipilih.is_brosur && !(Number(jumlahLembar) >= 1)) { setModal({ isOpen: true, type: 'error', title: 'Jumlah Cetak', message: 'Isi jumlah cetak brosur (minimal 1 lembar).' }); return; }
    if (susunan && foto.length !== susunan.foto.length) {
      const pesan = susunan.foto.length === 0
        ? `${dipilih.nama_kategori} tidak memakai foto. Hapus ${foto.length} foto yang ditandai "Tidak dipakai".`
        : susunan.foto.length === 1
        ? `${dipilih.nama_kategori} memakai 1 foto KTP (dicetak ${susunan.ulang}× dalam satu halaman). Sisakan 1 foto saja.`
        : `${dipilih.nama_kategori} membutuhkan tepat ${susunan.foto.length} foto: ${susunan.foto.join(' dan ')}.`;
      setModal({ isOpen: true, type: 'error', title: 'Jumlah Foto Tidak Sesuai', message: pesan });
      return;
    }
    const galatForm = susunan ? periksaForm(dipilih.kode_layout, dataForm) : null;
    if (galatForm) {
      setTandaiKosong(true);
      const pertama = kolomKosong(dipilih.kode_layout, dataForm)[0];
      if (pertama) document.getElementById(`form-${pertama}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setModal({ isOpen: true, type: 'error', title: 'Data Pengajuan Belum Lengkap', message: galatForm });
      return;
    }

    setMengirim(true);
    setProgres('Membuat antrean...');
    let antreanId = null;
    const terunggah = []; // { storage_path, id }
    try {
      const { data: sesi } = await supabase.auth.getSession();
      const userId = sesi?.session?.user?.id;
      if (!userId) throw new Error('Sesi login berakhir. Silakan login kembali.');
      if (akun && akun.id !== userId) {
        setAkun(await ambilAkunAktif());
        throw new Error('Akun yang login di browser ini sudah berganti. Periksa tulisan "Dikirim sebagai", lalu kirim lagi.');
      }

      const { data: antrean, error: errAntrean } = await supabase.from('antrean_cetak').insert([{
        user_id: userId,
        kategori_id: dipilih.id,
        nama_pengirim_snapshot: namaBersih.slice(0, 60),
        bagian_pengirim: bagian,
        nama_kategori_snapshot: dipilih.nama_kategori,
        kode_layout_snapshot: dipilih.kode_layout,
        jumlah_lembar: dipilih.is_brosur ? Number(jumlahLembar) : 1,
        jenis_kertas: null,
        catatan: catatan.trim() || null,
        // Hanya dikirim untuk jenis berformulir — jenis lain tidak bergantung pada kolom ini
        ...(kolomForm.length > 0 ? { data_form: bersihkanForm(dipilih.kode_layout, dataForm) } : {}),
      }]).select('id, nomor_antrean, pos').single();
      if (errAntrean) throw errAntrean;
      antreanId = antrean.id;

      // Kecilkan + unggah + catat SEMUA foto bersamaan (bukan satu per satu)
      let selesai = 0;
      if (foto.length > 0) setProgres(`Mengunggah 0/${foto.length} foto...`);
      const hasil = await Promise.allSettled(foto.map(async (f, i) => {
        // Foto yang sudah dipotong: unggah HASIL potongan (sudah lurus & pas), bukan foto mentahnya
        const kecil = await fotoSiapUnggah(f);
        const path = await unggahBerkas(antreanId, i + 1, kecil);
        const { data: baris, error } = await supabase.from('antrean_files').insert([{
          antrean_id: antreanId, storage_path: path, urutan: i + 1, ukuran_kb: Math.round(kecil.size / 1024),
        }]).select('id').single();
        if (error) { terunggah.push({ storage_path: path, id: null }); throw error; }
        terunggah.push({ storage_path: path, id: baris.id });
        selesai++;
        setProgres(`Mengunggah ${selesai}/${foto.length} foto...`);
      }));

      const gagal = hasil.filter((h) => h.status === 'rejected');
      if (gagal.length > 0) {
        const pesan = gagal[0].reason?.message || 'Koneksi terputus.';
        // Batalkan antreannya agar tidak setengah jadi. Foto yang terlanjur terunggah TIDAK dihapus di sini
        // (Marketing/CS tidak berhak menghapus); ADMIN membersihkannya lewat tombol Del di tab Dibatalkan.
        await supabase.from('antrean_cetak').update({ status: 'BATAL' }).eq('id', antreanId);
        throw new Error(`${gagal.length} dari ${foto.length} foto gagal dikirim (${pesan}). Pengajuan dibatalkan, silakan coba kirim lagi.`);
      }

      try { localStorage.setItem('printNamaPengirim', namaBersih); localStorage.setItem('printBagianPengirim', bagian); } catch { /* mode privat: tidak diingat */ }
      setNamaPengirim(namaBersih);
      reset();
      setModal({ isOpen: true, type: 'success', title: 'Terkirim ke Antrean', message: `Nomor antrean ${antrean.nomor_antrean}, masuk antrean ${labelPos(antrean.pos)}. Berkas akan dicetak sesuai urutan masuk.` });
    } catch (err) {
      if (antreanId && terunggah.length === 0) {
        await supabase.from('antrean_cetak').update({ status: 'BATAL' }).eq('id', antreanId);
      }
      setModal({ isOpen: true, type: 'error', title: 'Gagal Mengirim', message: err?.message || 'Terjadi kesalahan saat mengirim. Periksa koneksi internet lalu coba lagi.' });
    }
    setProgres('');
    setMengirim(false);
  };

  const tutupModal = () => setModal(MODAL_TUTUP);

  const renderModal = () => {
    if (!modal.isOpen) return null;
    return createPortal(
      <div className="ui-overlay">
        <div className="absolute inset-0" onClick={tutupModal}></div>
        <div className="ui-modal">
          <div className="flex flex-col items-center text-center">
            {modal.type === 'success'
              ? <div className="ui-modal-icon-success"><CheckCircle2 className="w-6 h-6" /></div>
              : <div className="ui-modal-icon-danger"><AlertCircle className="w-6 h-6" /></div>}
            <h3 className="ui-modal-title">{modal.title}</h3>
            <p className="ui-modal-text">{modal.message}</p>
            <button onClick={tutupModal} className="ui-btn-primary w-full">{modal.type === 'success' ? 'Tutup' : 'Mengerti'}</button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <>
      {renderModal()}
      {fotoSunting && (
        <PemotongPerspektif
          key={fotoSunting.id}
          berkas={fotoSunting.file}
          putaranAwal={fotoSunting.potongan ? fotoSunting.potongan.putaranSumber : fotoSunting.putaran}
          sudutAwal={fotoSunting.potongan ? fotoSunting.potongan.sudut : null}
          rasioKtp={layoutKtp}
          adaPotongan={!!fotoSunting.potongan}
          onBatal={() => setSunting(null)}
          onTerapkan={(hasil) => { terapkanPotongan(fotoSunting.id, hasil); setSunting(null); }}
          onKembalikan={() => { kembalikanAsli(fotoSunting.id); setSunting(null); }}
        />
      )}
      <div className="max-w-4xl mx-auto pb-12 space-y-6">
        <div>
          <h2 className="ui-page-title"><Send className="w-6 h-6 text-stone-500" /> Kirim Berkas Baru</h2>
          <p className="ui-page-subtitle">Pilih susunan cetak, tambahkan foto dokumen, lalu kirim ke antrean cetak</p>
        </div>

        <div className="ui-card overflow-hidden">
          <div className="p-5 md:p-7 space-y-6">
            {akun && (
              <div id="dikirim-sebagai" className="ui-panel flex items-start gap-3 px-4 py-3">
                <MapPin className="w-5 h-5 mt-0.5 flex-shrink-0 text-stone-500" />
                <div className="min-w-0">
                  <p className="text-sm text-stone-600">Dikirim sebagai: <b className="text-base text-stone-900">{labelPos(posAkun(akun))}</b></p>
                  <p className="text-xs text-stone-500 break-words">Akun {akun.email}.{posAkun(akun) === 'INDUK' && ' Dari POS Buol atau POS Lakea? Keluar, lalu login dengan akun pos Anda.'}</p>
                </div>
              </div>
            )}
            <div>
              <span className="ui-label" id="label-bagian">Bagian *</span>
              <div className="grid grid-cols-2 gap-2 mb-4" role="radiogroup" aria-labelledby="label-bagian">
                {[{ nilai: 'MARKETING', label: 'Marketing' }, { nilai: 'CS', label: 'CS' }].map((p) => (
                  <button key={p.nilai} type="button" role="radio" aria-checked={bagian === p.nilai} data-bagian={p.nilai} onClick={() => setBagian(p.nilai)} disabled={mengirim} className={bagian === p.nilai ? 'ui-choice-active' : 'ui-choice'}>
                    {p.label}
                  </button>
                ))}
              </div>
              <label className="ui-label" htmlFor="nama-pengirim">Nama Marketing / CS *</label>
              <input
                id="nama-pengirim"
                type="text"
                autoComplete="name"
                value={namaPengirim}
                autoCapitalize="characters"
                onChange={(e) => setNamaPengirim(e.target.value)}
                placeholder="Tulis nama Anda, mis. WIDYA"
                disabled={mengirim}
                className="ui-input uppercase placeholder:normal-case"
              />
              <p className="mt-1.5 text-xs text-stone-500">Akun dipakai bersama, jadi pilih bagian dan tulis nama Anda. Keduanya diingat di perangkat ini.</p>
            </div>

            <div>
              <label className="ui-label">Jenis Susunan Cetak</label>
              {muatKategori ? (
                <div className="ui-empty"><RefreshCw className="w-6 h-6 animate-spin mx-auto mb-3 text-stone-400" /> Memuat data...</div>
              ) : gagalKategori ? (
                <div className="ui-alert-danger"><AlertCircle className="w-4 h-4 flex-shrink-0" /> Gagal terhubung ke server database. <button type="button" onClick={muatDaftarKategori} className="underline ml-1">Coba lagi</button></div>
              ) : kategori.length === 0 ? (
                <div className="ui-empty">Belum ada jenis susunan cetak yang tersedia.</div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {kategori.map((k) => (
                    <button key={k.id} type="button" onClick={() => { setDipilih(k); setTandaiKosong(false); }} disabled={mengirim} className={`${dipilih?.id === k.id ? 'ui-choice-active' : 'ui-choice'} !h-auto min-h-12 py-2`}>
                      {k.nama_kategori}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(maksFoto > 0 || foto.length > 0) && (
            <div>
              <label className="ui-label">Foto Dokumen ({foto.length}/{maksFoto})</label>
              <input ref={inputFile} id="input-foto" type="file" accept="image/*" multiple={maksFoto > 1} className="sr-only" onChange={(e) => { tambahFoto(e.target.files); e.target.value = ''; }} />
              {foto.length < maksFoto && (
                <label htmlFor="input-foto" className={`flex flex-col items-center justify-center gap-1.5 w-full py-8 rounded-lg border-2 border-dashed border-stone-300 bg-stone-50 text-stone-600 cursor-pointer hover:border-stone-400 transition-colors ${mengirim ? 'opacity-60 pointer-events-none' : ''}`}>
                  <ImagePlus className="w-7 h-7 text-stone-400" />
                  <span className="text-sm font-semibold text-stone-800">Pilih Gambar dari Perangkat</span>
                  <span className="text-xs text-stone-500 text-center px-3">
                    {!susunan
                      ? 'Klik untuk membuka kamera / galeri foto. Bisa lebih dari satu.'
                      : susunan.foto.length === 1
                        ? `Pilih 1 foto KTP — akan dicetak ${susunan.ulang}× dalam satu halaman.`
                        : `Pilih ${susunan.foto.length} foto: ${susunan.foto.join(' lalu ')}.`}
                  </span>
                </label>
              )}

              {fotoBerlebih > 0 && (
                <div className="ui-alert-danger mt-3" role="alert"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {maksFoto === 0 ? `${dipilih.nama_kategori} tidak memakai foto.` : `${dipilih.nama_kategori} hanya memakai ${maksFoto} foto.`} Hapus {fotoBerlebih} foto yang ditandai &quot;Tidak dipakai&quot;.</div>
              )}

              {susunan && susunan.foto.length === 2 && foto.length === 2 && (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2">
                  <p className="text-xs text-stone-500 sm:mr-auto">Foto #1 dicetak sebagai {susunan.foto[0]}, foto #2 sebagai {susunan.foto[1]}.</p>
                  <button type="button" onClick={tukarUrutan} disabled={mengirim} className="ui-btn-sm"><ArrowUpDown className="w-4 h-4" /> Tukar urutan</button>
                </div>
              )}

              {foto.length > 0 && !dipilih?.is_brosur && (
                <p className="mt-3 text-xs text-stone-500">
                  {!dipilih
                    ? 'Pilih jenis susunan dulu agar foto bisa dipotong.'
                    : layoutKtp
                      ? 'Klik foto (atau ikon potong) lalu tandai 4 sudut KTP — hasil cetak jadi pas ukuran KTP dan lurus.'
                      : 'Klik foto (atau ikon potong) lalu tandai 4 sudut dokumen agar hasil cetak pas dan lurus.'}
                </p>
              )}

              {foto.length > 0 && (
                <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {foto.map((f, i) => {
                    const Bingkai = bolehPotong ? 'button' : 'div';
                    return (
                    <li key={f.id} className="ui-panel p-2.5 flex flex-col gap-2.5">
                      {/* Peran foto (mis. KTP Pemohon / KTP STNK/BPKB) sebagai judul kartu agar tidak tertukar */}
                      {susunan && (
                        <div className="px-0.5 text-xs font-semibold text-stone-700">
                          {i < maksFoto ? susunan.foto[i] : 'Tidak dipakai'}
                        </div>
                      )}
                      {/* Putaran ganjil: kotak gambar ditukar (75% × 133,33% dari kotak 4:3) lalu diputar, sehingga tepat memenuhi kotak */}
                      <Bingkai
                        {...(bolehPotong ? { type: 'button', onClick: () => setSunting(f.id), disabled: mengirim, 'aria-label': `Buka foto ${i + 1} untuk dipotong`, title: 'Klik untuk memotong 4 sudut' } : {})}
                        className={`relative block w-full aspect-[4/3] bg-stone-200 rounded-md overflow-hidden ${bolehPotong ? 'cursor-zoom-in hover:ring-2 hover:ring-brand/60 transition-shadow' : ''}`}
                      >
                        <div className="absolute top-1/2 left-1/2 transition-transform" style={{ width: f.putaran % 2 ? '75%' : '100%', height: f.putaran % 2 ? '133.333%' : '100%', transform: `translate(-50%, -50%) rotate(${f.putaran * 90}deg)` }}>
                          <img src={f.potongan ? f.potongan.url : f.url} alt={`Foto ${i + 1}`} className="w-full h-full object-contain" />
                        </div>
                      </Bingkai>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-stone-600">#{i + 1}</span>
                          {susunan && i >= maksFoto && <span className="ui-badge-danger whitespace-nowrap">Tidak dipakai</span>}
                          {f.potongan
                            ? <span className="ui-badge-success whitespace-nowrap">Sudah dipotong</span>
                            : layoutKtp ? <span className="ui-badge-warning whitespace-nowrap">Belum dipotong</span> : null}
                        </div>
                        <div className="flex gap-1">
                          {bolehPotong && (
                            <button type="button" onClick={() => setSunting(f.id)} disabled={mengirim} className="ui-btn-icon !w-8 !h-8" title="Potong 4 sudut" aria-label={`Potong foto ${i + 1}`}><Crop className="w-4 h-4" /></button>
                          )}
                          <button type="button" onClick={() => putar(f.id, -1)} disabled={mengirim} className="ui-btn-icon !w-8 !h-8" title="Putar ke kiri" aria-label={`Putar foto ${i + 1} ke kiri`}><RotateCcw className="w-4 h-4" /></button>
                          <button type="button" onClick={() => putar(f.id, 1)} disabled={mengirim} className="ui-btn-icon !w-8 !h-8" title="Putar ke kanan" aria-label={`Putar foto ${i + 1} ke kanan`}><RotateCw className="w-4 h-4" /></button>
                          <button type="button" onClick={() => hapusFoto(f.id)} disabled={mengirim} className="ui-btn-icon !w-8 !h-8 text-red-700" title="Hapus foto" aria-label={`Hapus foto ${i + 1}`}><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    </li>
                    );
                  })}
                </ul>
              )}
            </div>
            )}

            {kolomForm.length > 0 && (
              <div className="ui-panel p-4 sm:p-5">
                <div className="flex items-baseline justify-between gap-3 mb-1">
                  <span className="ui-label !mb-0">{dipilih?.is_brosur ? 'Data Cetak Brosur' : 'Data Pengajuan'}</span>
                  <span className="text-xs font-bold text-red-600">* wajib diisi</span>
                </div>
                <p className="text-xs text-stone-500 mb-4">{dipilih?.is_brosur ? 'Brosur dicetak ADMIN dari template Excel. Tidak perlu foto.' : 'Ikut tercetak: Leasing/CMO & Sales di samping kartu, tipe motor dan data di bawah kartu.'}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {kolomForm.map((k) => (
                    <div key={k.kunci} className={k.lebar ? 'sm:col-span-2' : ''}>
                      <label className="ui-label" htmlFor={`form-${k.kunci}`}>{k.label}{k.satuan ? ` (${k.satuan})` : ''}{k.wajib ? ' *' : ''}</label>
                      <input
                        id={`form-${k.kunci}`}
                        type={k.jenis === 'hp' ? 'tel' : 'text'}
                        inputMode={k.jenis === 'hp' ? 'tel' : k.jenis === 'teks' ? undefined : 'numeric'}
                        autoComplete="off"
                        autoCapitalize={k.jenis === 'teks' ? 'characters' : undefined}
                        value={k.otomatis ? hitungTotal(dataForm) : (dataForm[k.kunci] || '')}
                        readOnly={k.otomatis}
                        onChange={(e) => ubahKolom(k, e.target.value)}
                        placeholder={k.contoh}
                        disabled={mengirim}
                        aria-invalid={isianKosong.has(k.kunci) || undefined}
                        className={`ui-input ${k.jenis === 'teks' ? 'uppercase placeholder:normal-case' : ''} ${k.otomatis ? 'bg-stone-100 text-stone-700 cursor-not-allowed' : ''} ${isianKosong.has(k.kunci) ? '!border-red-500 !bg-red-50' : ''}`}
                      />
                      {isianKosong.has(k.kunci) && <p className="mt-1 text-xs font-semibold text-red-600">Wajib diisi</p>}
                    </div>
                  ))}
                  {dipilih?.is_brosur && (
                    <div className="sm:col-span-2">
                      <label className="ui-label" htmlFor="jumlah-lembar">Jumlah Cetak (Berapa Lembar) *</label>
                      <input id="jumlah-lembar" type="number" min="1" inputMode="numeric" value={jumlahLembar} onChange={(e) => setJumlahLembar(e.target.value)} placeholder="Contoh: 50" disabled={mengirim} className="ui-input" />
                    </div>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="ui-label" htmlFor="catatan">Catatan (Opsional)</label>
              <input id="catatan" type="text" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Mis. nama konsumen / keperluan cetak" className="ui-input" />
            </div>

            <div className="pt-2 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center sm:justify-end gap-3">
              {progres && <span role="status" className="text-sm text-stone-600 sm:mr-auto">{progres}</span>}
              <button type="button" onClick={kirim} disabled={mengirim} className="ui-btn-primary w-full sm:w-auto px-8">
                {mengirim ? <><RefreshCw className="w-4 h-4 animate-spin" /> Mengirim...</> : <><Send className="w-4 h-4" /> Kirim ke Antrean</>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
