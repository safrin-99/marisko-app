import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Crop, RotateCcw, RotateCw, RefreshCw, Undo2, X, AlertCircle, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import { urutkanSudut, rasioDariSudut, hitungHomografi, ukuranKotak } from '../lib/perspektif';
import { RASIO_KTP } from '../lib/tataLetak';

// SAKTI: Editor "Potong 4 Sudut" — pengguna menyeret 4 titik ke pojok dokumen (KTP/KK/bukti TF),
// lalu foto dipotong + DILURUSKAN (perspektif) menjadi dokumen rapi. Dengan begitu dokumen memenuhi
// slot cetaknya (tidak kecil dikelilingi latar) dan lurus walau difoto miring.

const MAKS_SUMBER = 2000; // sisi terpanjang gambar kerja: cukup tajam untuk hasil 1100 px, tetap ringan
const MAKS_HASIL = 1100; // sama dengan batas kompres unggahan
const SUDUT_AWAL = [{ x: 0.08, y: 0.08 }, { x: 0.92, y: 0.08 }, { x: 0.92, y: 0.92 }, { x: 0.08, y: 0.92 }];
const NAMA_SUDUT = ['kiri atas', 'kanan atas', 'kanan bawah', 'kiri bawah'];
const batas = (n, min, maks) => Math.min(maks, Math.max(min, n));
const ZOOM_MAKS = 6; // perbesaran tampilan maksimum (gambar kerja sampai 2000 px, tetap tajam)
const LANGKAH_ZOOM = 1.5; // tiap tekan tombol +/−
const PANDANG_AWAL = { z: 1, x: 0, y: 0 }; // zoom & geseran tampilan (px layar dari posisi tengah)

// Batasi geseran supaya tepi foto tidak bisa ditarik masuk melewati tepi area tampil
function jepitPandang(v, dasar, ruang) {
  const z = batas(v.z, 1, ZOOM_MAKS);
  if (!dasar || !ruang) return { z, x: 0, y: 0 };
  const mx = Math.max(0, (dasar.w * z - ruang.w) / 2);
  const my = Math.max(0, (dasar.h * z - ruang.h) / 2);
  return { z, x: batas(v.x, -mx, mx), y: batas(v.y, -my, my) };
}

// Ukur ruang kosong di dalam elemen (tanpa padding) — tempat foto ditampilkan utuh
function ukurRuang(el) {
  const cs = getComputedStyle(el);
  const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  return { w: Math.max(0, Math.floor(w)), h: Math.max(0, Math.floor(h)) };
}

// Foto (arah kamera/EXIF dihormati) diputar per 90° ke kanvas kerja, sisi terpanjang dibatasi
async function gambarKeKanvas(kanvas, berkas, putaran) {
  const bitmap = await createImageBitmap(berkas, { imageOrientation: 'from-image' });
  const miring = putaran % 2 === 1;
  const wAsli = miring ? bitmap.height : bitmap.width;
  const hAsli = miring ? bitmap.width : bitmap.height;
  const skala = Math.min(1, MAKS_SUMBER / Math.max(wAsli, hAsli));
  const w = Math.max(1, Math.round(wAsli * skala));
  const h = Math.max(1, Math.round(hAsli * skala));
  kanvas.width = w;
  kanvas.height = h;
  const ctx = kanvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((putaran * Math.PI) / 2);
  const gw = miring ? h : w;
  const gh = miring ? w : h;
  ctx.drawImage(bitmap, -gw / 2, -gh / 2, gw, gh);
  ctx.restore();
  bitmap.close?.();
  return { w, h };
}

// Luas segiempat (rumus shoelace) — untuk menolak titik yang berdempet
const luas = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;

// Luruskan segiempat (titik dalam px kanvas kerja) menjadi persegi panjang rata.
// Tiap piksel hasil mengambil warna dari sumber lewat homografi + interpolasi bilinear.
function luruskan(kanvasSumber, sudutPx, rasioTarget) {
  const sw = kanvasSumber.width;
  const sh = kanvasSumber.height;
  const src = kanvasSumber.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
  const urut = urutkanSudut(sudutPx);
  const { lebar: W, tinggi: H } = ukuranKotak(urut, rasioTarget, MAKS_HASIL);
  const [a, b, c, d, e, f, g, hh] = hitungHomografi([{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }], urut);
  const hasil = document.createElement('canvas');
  hasil.width = W;
  hasil.height = H;
  const ctx = hasil.getContext('2d');
  const gambar = ctx.createImageData(W, H);
  const o = gambar.data;
  for (let y = 0; y < H; y++) {
    const py = y + 0.5;
    for (let x = 0; x < W; x++) {
      const px = x + 0.5;
      const den = g * px + hh * py + 1;
      const u = (a * px + b * py + c) / den - 0.5;
      const v = (d * px + e * py + f) / den - 0.5;
      const i = (y * W + x) * 4;
      o[i + 3] = 255;
      if (u < -0.5 || v < -0.5 || u > sw - 0.5 || v > sh - 0.5) { o[i] = 255; o[i + 1] = 255; o[i + 2] = 255; continue; }
      const xa = Math.floor(u);
      const ya = Math.floor(v);
      const fx = u - xa;
      const fy = v - ya;
      const x0 = batas(xa, 0, sw - 1);
      const x1 = batas(xa + 1, 0, sw - 1);
      const y0 = batas(ya, 0, sh - 1);
      const y1 = batas(ya + 1, 0, sh - 1);
      const p00 = (y0 * sw + x0) * 4;
      const p10 = (y0 * sw + x1) * 4;
      const p01 = (y1 * sw + x0) * 4;
      const p11 = (y1 * sw + x1) * 4;
      for (let k = 0; k < 3; k++) {
        const atas = src[p00 + k] * (1 - fx) + src[p10 + k] * fx;
        const bawah = src[p01 + k] * (1 - fx) + src[p11 + k] * fx;
        o[i + k] = atas * (1 - fy) + bawah * fy;
      }
    }
  }
  ctx.putImageData(gambar, 0, 0);
  return hasil;
}

export default function PemotongPerspektif({ berkas, putaranAwal = 0, sudutAwal = null, rasioKtp = false, adaPotongan = false, onBatal, onTerapkan, onKembalikan }) {
  const kanvasRef = useRef(null);
  const panggungRef = useRef(null); // area gelap tempat foto ditampilkan
  const jari = useRef(new Map()); // pointerId -> { x, y } jari/mouse yang sedang menyentuh panggung (bukan titik)
  const gestur = useRef(null); // gestur geser/cubit yang sedang berjalan
  const seret = useRef(null); // { i, id, titikAwal, pos } titik yang sedang diseret
  const awal = useRef({ putaran: putaranAwal, sudut: sudutAwal }); // dipakai untuk membuka ulang potongan lama
  const [putaran, setPutaran] = useState(putaranAwal);
  const [dimuat, setDimuat] = useState(null); // { putaran, w, h } gambar kerja yang sudah tergambar
  const [sudut, setSudut] = useState(null); // 4 titik dalam px gambar kerja
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState(null); // { putaran, pesan }
  const [ruang, setRuang] = useState(null); // { w, h } px ruang tampil di panggung
  const [pandangMentah, setPandang] = useState(PANDANG_AWAL); // zoom & geseran (dijepit saat dipakai)
  const memuat = !dimuat || dimuat.putaran !== putaran;

  // Foto ditampilkan UTUH (contain) di panggung: lebar & tinggi tampil dihitung dari ruang yang tersedia,
  // jadi pojok foto — dan ke-4 titik — tidak pernah terpotong di luar area yang terlihat (foto HP tegak/tinggi).
  // Saat di-zoom, kanvas dibuat lebih besar (bukan di-scale lewat transform) supaya titik tetap berukuran sama
  // dan tetap mudah diseret; bagian yang keluar area tampil dipotong dan bisa digeser.
  const skalaTampil = dimuat && ruang && ruang.w > 0 && ruang.h > 0 ? Math.min(ruang.w / dimuat.w, ruang.h / dimuat.h) : null;
  const dasar = skalaTampil ? { w: dimuat.w * skalaTampil, h: dimuat.h * skalaTampil } : null; // ukuran tampil zoom 1
  const pandang = jepitPandang(pandangMentah, dasar, ruang);
  const ukuranTampil = dasar
    ? { width: `${Math.max(1, Math.floor(dasar.w * pandang.z))}px`, height: `${Math.max(1, Math.floor(dasar.h * pandang.z))}px` }
    : undefined;

  // Gambar ulang saat foto/putaran berubah; titik kembali ke posisi awal (atau potongan lama bila ada)
  useEffect(() => {
    let aktif = true;
    gambarKeKanvas(kanvasRef.current, berkas, putaran)
      .then(({ w, h }) => {
        if (!aktif) return;
        const pakai = putaran === awal.current.putaran && awal.current.sudut ? awal.current.sudut : SUDUT_AWAL;
        setSudut(pakai.map((p) => ({ x: p.x * w, y: p.y * h })));
        setDimuat({ putaran, w, h });
      })
      .catch(() => { if (aktif) setGalat({ putaran, pesan: 'Foto tidak bisa dibuka. Coba foto lain.' }); });
    return () => { aktif = false; };
  }, [berkas, putaran]);

  // Ikuti ukuran panggung (layar HP diputar, keyboard, ubah ukuran jendela) supaya foto selalu muat utuh
  useEffect(() => {
    const el = panggungRef.current;
    if (!el) return undefined;
    const ukur = () => {
      const r = ukurRuang(el);
      setRuang((lama) => (lama && lama.w === r.w && lama.h === r.h ? lama : r));
    };
    ukur();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', ukur);
      return () => window.removeEventListener('resize', ukur);
    }
    const ro = new ResizeObserver(ukur);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Nilai terbaru untuk penangan gestur/roda mouse (dibaca di luar render)
  const terkini = useRef({ pandang: PANDANG_AWAL, dasar: null, ruang: null, aktif: false });
  useLayoutEffect(() => {
    terkini.current = { pandang, dasar, ruang, aktif: !memuat && !memproses && !!dasar };
  });

  // Ubah zoom dengan menjaga titik foto di bawah `jangkar` (px layar relatif tengah panggung) tetap di tempat
  const zoomDi = (zBaru, jangkar = { x: 0, y: 0 }, awalPandang = null) => {
    const { pandang: p, dasar: d, ruang: r } = terkini.current;
    const asal = awalPandang || p;
    const z = batas(zBaru, 1, ZOOM_MAKS);
    const k = z / asal.z;
    setPandang(jepitPandang({ z, x: jangkar.x - (jangkar.x - asal.x) * k, y: jangkar.y - (jangkar.y - asal.y) * k }, d, r));
  };
  const tengahPanggung = () => {
    const r = panggungRef.current.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };

  // Gestur di panggung (selain di titik): 1 jari/mouse = geser tampilan, 2 jari = cubit untuk zoom (sambil geser)
  const mulaiGestur = () => {
    const pts = [...jari.current.values()];
    const { pandang: p } = terkini.current;
    if (pts.length >= 2) {
      const [a, b] = pts;
      gestur.current = { jenis: 'cubit', awal: p, tengah: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, jarak: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    } else if (pts.length === 1) {
      gestur.current = { jenis: 'geser', awal: p, mulai: pts[0] };
    } else {
      gestur.current = null;
    }
  };
  const panggungDown = (e) => {
    if (!terkini.current.aktif) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const sr = seret.current;
    if (sr && e.pointerType === 'mouse') return;
    e.preventDefault();
    if (sr) {
      // Jari kedua menyentuh saat jari pertama memegang titik: itu niat CUBIT, bukan seret.
      // Kembalikan titik ke posisi semula lalu jadikan kedua jari gestur cubit.
      seret.current = null;
      setSudut((s) => s.map((q, j) => (j === sr.i ? sr.titikAwal : q)));
      jari.current.set(sr.id, sr.pos); // gerakannya tetap sampai ke panggung (bubbling dari titik)
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    jari.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    mulaiGestur();
  };
  const panggungMove = (e) => {
    if (!jari.current.has(e.pointerId) || !gestur.current) return;
    jari.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gestur.current;
    const { dasar: d, ruang: r } = terkini.current;
    const pts = [...jari.current.values()];
    if (g.jenis === 'geser') {
      setPandang(jepitPandang({ z: g.awal.z, x: g.awal.x + pts[0].x - g.mulai.x, y: g.awal.y + pts[0].y - g.mulai.y }, d, r));
    } else if (pts.length >= 2) {
      const [a, b] = pts;
      const c = tengahPanggung();
      const tengah = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const z = batas(g.awal.z * (Math.hypot(a.x - b.x, a.y - b.y) / g.jarak), 1, ZOOM_MAKS);
      // titik foto yang semula di bawah tengah dua jari tetap di bawah tengah dua jari
      const qx = (g.tengah.x - c.x - g.awal.x) / g.awal.z;
      const qy = (g.tengah.y - c.y - g.awal.y) / g.awal.z;
      setPandang(jepitPandang({ z, x: tengah.x - c.x - qx * z, y: tengah.y - c.y - qy * z }, d, r));
    }
  };
  const panggungUp = (e) => {
    if (!jari.current.delete(e.pointerId)) return;
    mulaiGestur(); // jari tersisa melanjutkan dari posisi sekarang (tidak meloncat)
  };

  // Roda mouse / cubit touchpad = zoom di posisi kursor (listener non-pasif agar halaman tidak ikut tergulir)
  useEffect(() => {
    const el = panggungRef.current;
    if (!el) return undefined;
    const roda = (e) => {
      if (!terkini.current.aktif) return;
      e.preventDefault();
      const c = tengahPanggung();
      const { pandang: p } = terkini.current;
      zoomDi(p.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), { x: e.clientX - c.x, y: e.clientY - c.y });
    };
    el.addEventListener('wheel', roda, { passive: false });
    return () => el.removeEventListener('wheel', roda);
  }, []); // penangan membaca nilai terbaru lewat ref `terkini`

  const perbesar = () => zoomDi(pandang.z * LANGKAH_ZOOM);
  const perkecil = () => zoomDi(pandang.z / LANGKAH_ZOOM);
  const pasLayar = () => setPandang(PANDANG_AWAL);

  // Esc = batal (kecuali sedang memproses)
  useEffect(() => {
    const tekan = (e) => {
      if (e.key === 'Escape' && !memproses) onBatal();
      if (!terkini.current.aktif || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
      const z = terkini.current.pandang.z;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomDi(z * LANGKAH_ZOOM); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomDi(z / LANGKAH_ZOOM); }
      else if (e.key === '0') { e.preventDefault(); setPandang(PANDANG_AWAL); }
    };
    window.addEventListener('keydown', tekan);
    return () => window.removeEventListener('keydown', tekan);
  }, [memproses, onBatal]); // zoomDi membaca nilai terbaru lewat ref `terkini`

  const keKoordinat = (clientX, clientY) => {
    const r = kanvasRef.current.getBoundingClientRect();
    return {
      x: batas(((clientX - r.left) / r.width) * dimuat.w, 0, dimuat.w),
      y: batas(((clientY - r.top) / r.height) * dimuat.h, 0, dimuat.h),
    };
  };
  const mulaiSeret = (i) => (e) => {
    e.stopPropagation(); // jangan ikut memulai geser/cubit tampilan di panggung
    if (memproses || jari.current.size > 0) return; // sedang geser/cubit tampilan
    e.preventDefault();
    setGalat(null); // pengguna sedang membetulkan titik: pesan lama tidak relevan lagi
    seret.current = { i, id: e.pointerId, titikAwal: sudut[i], pos: { x: e.clientX, y: e.clientY } };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const gerakSeret = (e) => {
    const sr = seret.current;
    if (!sr || sr.id !== e.pointerId) return;
    sr.pos = { x: e.clientX, y: e.clientY };
    const p = keKoordinat(e.clientX, e.clientY);
    setSudut((s) => s.map((q, j) => (j === sr.i ? p : q)));
  };
  const akhiriSeret = (e) => { if (seret.current?.id === e.pointerId) seret.current = null; };

  // Tombol panah menggeser titik yang sedang difokus (Shift = langkah besar) — presisi di komputer
  const geserKeyboard = (i) => (e) => {
    const arah = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!arah || memproses) return;
    e.preventDefault();
    setGalat(null);
    const langkah = (e.shiftKey ? 0.02 : 0.004) * Math.max(dimuat.w, dimuat.h);
    setSudut((s) => s.map((q, j) => (j === i ? { x: batas(q.x + arah[0] * langkah, 0, dimuat.w), y: batas(q.y + arah[1] * langkah, 0, dimuat.h) } : q)));
  };

  const putar = (arah) => { if (!memproses) { setGalat(null); setPandang(PANDANG_AWAL); setPutaran((p) => (p + arah + 4) % 4); } };
  const resetTitik = () => { if (dimuat && !memproses) { setGalat(null); setSudut(SUDUT_AWAL.map((p) => ({ x: p.x * dimuat.w, y: p.y * dimuat.h }))); } };

  const terapkan = async () => {
    if (memuat || memproses || !sudut) return;
    const urut = urutkanSudut(sudut);
    if (luas(urut) < dimuat.w * dimuat.h * 0.01) {
      setGalat({ putaran, pesan: 'Titik-titiknya terlalu berdempet. Seret ke empat pojok dokumen.' });
      return;
    }
    setGalat(null);
    setMemproses(true);
    try {
      await new Promise((r) => setTimeout(r, 30)); // beri waktu tulisan "Memproses..." tampil
      let rasio = null;
      if (rasioKtp) rasio = rasioDariSudut(urut) >= 1 ? RASIO_KTP : 1 / RASIO_KTP; // kunci ke slot KTP, arah mengikuti foto
      const hasil = luruskan(kanvasRef.current, sudut, rasio);
      const blob = await new Promise((res) => hasil.toBlob(res, 'image/jpeg', 0.92));
      if (!blob) throw new Error('kosong');
      onTerapkan({ blob, url: URL.createObjectURL(blob), sudut: sudut.map((p) => ({ x: p.x / dimuat.w, y: p.y / dimuat.h })), putaranSumber: putaran });
    } catch {
      setGalat({ putaran, pesan: 'Gagal memotong foto. Coba lagi.' });
      setMemproses(false);
    }
  };


  const pesanGalat = galat && galat.putaran === putaran ? galat.pesan : '';
  const poligon = sudut && dimuat && !memuat ? urutkanSudut(sudut) : null;
  const petunjuk = rasioKtp
    ? 'Seret ke-4 titik tepat ke pojok KTP. Cubit dua jari untuk memperbesar. Bila KTP menyamping/terbalik, putar dulu.'
    : 'Seret ke-4 titik tepat ke pojok dokumen. Cubit dua jari untuk memperbesar. Bila menyamping/terbalik, putar dulu.';

  return createPortal(
    <div className="ui-overlay" role="dialog" aria-modal="true" aria-labelledby="judul-potong">
      <div className="absolute inset-0" onClick={memproses ? undefined : onBatal}></div>
      <div className="ui-modal !max-w-5xl !p-0 flex flex-col h-[calc(100dvh-2rem)] sm:h-[min(calc(100dvh-2rem),56rem)]">
        <div className="px-5 py-4 border-b border-stone-200 flex items-start justify-between gap-3">
          <div>
            <h3 id="judul-potong" className="ui-modal-title !mb-0.5 flex items-center gap-2"><Crop className="w-5 h-5 text-stone-500" /> Potong 4 Sudut</h3>
            <p className="text-sm text-stone-600">{petunjuk}</p>
          </div>
          <button type="button" onClick={onBatal} disabled={memproses} className="ui-btn-icon" aria-label="Tutup"><X className="w-4 h-4" /></button>
        </div>

        {/* Padding panggung >= setengah titik (w-7) supaya titik di tepi foto tetap utuh & bisa diseret */}
        {/* touch-none: cubit/geser di sini mengatur zoom foto, bukan zoom halaman */}
        <div
          ref={panggungRef}
          onPointerDown={panggungDown}
          onPointerMove={panggungMove}
          onPointerUp={panggungUp}
          onPointerCancel={panggungUp}
          className={`relative flex-1 min-h-[16rem] bg-stone-900 flex items-center justify-center p-4 sm:p-6 overflow-hidden touch-none select-none ${pandang.z > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
        >
          <div className="relative inline-block shrink-0" style={{ transform: `translate(${pandang.x}px, ${pandang.y}px)` }}>
            <canvas ref={kanvasRef} style={ukuranTampil} className={`block ${ukuranTampil ? '' : 'max-w-full max-h-full'} ${memuat ? 'opacity-0' : ''}`} aria-label="Foto yang akan dipotong" />
            {poligon && (
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 ${dimuat.w} ${dimuat.h}`} preserveAspectRatio="none" aria-hidden="true">
                <path fillRule="evenodd" fill="rgba(12,10,9,0.55)" d={`M0 0H${dimuat.w}V${dimuat.h}H0Z M${poligon.map((p) => `${p.x} ${p.y}`).join(' L')}Z`} />
                <polygon points={poligon.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="rgba(0,0,0,0.6)" strokeWidth="4" vectorEffect="non-scaling-stroke" />
                <polygon points={poligon.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" className="stroke-brand" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>
            )}
            {sudut && dimuat && !memuat && sudut.map((p, i) => (
              <div
                key={i}
                role="slider"
                tabIndex={0}
                aria-label={`Titik ${i + 1} (${NAMA_SUDUT[i]}). Seret, atau geser dengan tombol panah.`}
                aria-valuetext={`${Math.round((p.x / dimuat.w) * 100)}% dari kiri, ${Math.round((p.y / dimuat.h) * 100)}% dari atas`}
                data-titik={i}
                onPointerDown={mulaiSeret(i)}
                onPointerMove={gerakSeret}
                onPointerUp={akhiriSeret}
                onPointerCancel={akhiriSeret}
                onKeyDown={geserKeyboard(i)}
                className="absolute w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-brand/25 shadow-[0_0_0_1px_rgba(0,0,0,0.6),0_2px_6px_rgba(0,0,0,0.4)] cursor-grab active:cursor-grabbing outline-none focus-visible:ring-4 focus-visible:ring-brand/60 flex items-center justify-center"
                style={{ left: `${(p.x / dimuat.w) * 100}%`, top: `${(p.y / dimuat.h) * 100}%` }}
              >
                {/* Isi tembus pandang + titik tengah: pojok dokumen tetap terlihat saat menaruh titik */}
                <span className="block w-1.5 h-1.5 rounded-full bg-white ring-1 ring-black/70 pointer-events-none" />
              </div>
            ))}
            {memuat && !pesanGalat && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-stone-300 min-w-[12rem] min-h-[8rem]"><RefreshCw className="w-5 h-5 animate-spin mr-2" /> Membuka foto...</div>
            )}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-stone-200 flex flex-col gap-3">
          {pesanGalat && <div className="ui-alert-danger" role="alert"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {pesanGalat}</div>}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3">
            <div className="flex gap-2 flex-wrap">
              <button type="button" onClick={() => putar(-1)} disabled={memproses} className="ui-btn-sm"><RotateCcw className="w-4 h-4" /> Putar kiri</button>
              <button type="button" onClick={() => putar(1)} disabled={memproses} className="ui-btn-sm"><RotateCw className="w-4 h-4" /> Putar kanan</button>
              <button type="button" onClick={resetTitik} disabled={memproses || memuat} className="ui-btn-sm"><RefreshCw className="w-4 h-4" /> Reset titik</button>
              {/* Zoom di baris tombol (bukan melayang di atas foto) supaya tidak menutupi titik di pojok */}
              <div className="flex items-center gap-1" role="group" aria-label="Zoom foto">
                <button type="button" onClick={perkecil} disabled={memproses || memuat || pandang.z <= 1} className="ui-btn-icon disabled:opacity-40" aria-label="Perkecil foto" title="Perkecil (−)"><ZoomOut className="w-4 h-4" /></button>
                <span className="min-w-[2.75rem] text-center text-xs font-semibold tabular-nums text-stone-600" aria-live="polite">{Math.round(pandang.z * 100)}%</span>
                <button type="button" onClick={perbesar} disabled={memproses || memuat || pandang.z >= ZOOM_MAKS} className="ui-btn-icon disabled:opacity-40" aria-label="Perbesar foto" title="Perbesar (+)"><ZoomIn className="w-4 h-4" /></button>
                {pandang.z > 1 && <button type="button" onClick={pasLayar} disabled={memproses} className="ui-btn-icon" aria-label="Kembalikan ke ukuran pas" title="Pas layar (0)"><Maximize2 className="w-4 h-4" /></button>}
              </div>
              {adaPotongan && <button type="button" onClick={onKembalikan} disabled={memproses} className="ui-btn-sm"><Undo2 className="w-4 h-4" /> Pakai foto asli</button>}
            </div>
            <div className="flex gap-3 sm:ml-auto">
              <button type="button" onClick={onBatal} disabled={memproses} className="ui-btn-secondary flex-1 sm:flex-none">Batal</button>
              <button type="button" onClick={terapkan} disabled={memproses || memuat} className="ui-btn-primary flex-1 sm:flex-none">
                {memproses
                  ? <><RefreshCw className="w-4 h-4 animate-spin" /> Memproses...</>
                  : <><Crop className="w-4 h-4" /> Terapkan<span className="hidden sm:inline"> Potongan</span></>}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
