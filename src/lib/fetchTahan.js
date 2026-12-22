// SAKTI: Permintaan BACA ke server yang macet (internet/VPN putus-putus: server sudah menjawab tetapi jawabannya
// tidak pernah tiba) diputus lalu diulang, supaya layar tidak menunggu tanpa akhir.
// Hanya GET/HEAD: menyimpan/menghapus tidak pernah diulang otomatis agar tidak ada data ganda.
const BATAS_MS = [8000, 12000, 20000];

export async function fetchTahan(alamat, opsi = {}) {
  const metode = (opsi.method || (alamat instanceof Request ? alamat.method : 'GET')).toUpperCase();
  if (metode !== 'GET' && metode !== 'HEAD') return fetch(alamat, opsi);
  for (let ke = 0; ; ke++) {
    const pemutus = new AbortController();
    const batalkan = () => pemutus.abort();
    opsi.signal?.addEventListener('abort', batalkan, { once: true });
    const pewaktu = setTimeout(batalkan, BATAS_MS[ke]);
    try {
      const jawaban = await fetch(alamat, { ...opsi, signal: pemutus.signal });
      // Isi jawaban juga harus tiba dalam batas waktu, bukan hanya kepalanya
      const isi = metode === 'HEAD' || jawaban.status === 204 || jawaban.status === 304 ? null : await jawaban.arrayBuffer();
      return new Response(isi, { status: jawaban.status, statusText: jawaban.statusText, headers: jawaban.headers });
    } catch (err) {
      if (opsi.signal?.aborted || ke >= BATAS_MS.length - 1 || !pemutus.signal.aborted) throw err;
    } finally {
      clearTimeout(pewaktu);
      opsi.signal?.removeEventListener('abort', batalkan);
    }
  }
}
