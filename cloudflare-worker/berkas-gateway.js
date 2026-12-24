// =====================================================================
// Penjaga Berkas R2 — Cloudflare Worker untuk Print Station Marisko
//
// Tugas: menyimpan & menyajikan berkas (KTP, KK, bukti transfer) di bucket
// R2 PRIVAT, tanpa tautan publik. Keamanan bersandar pada aturan akses (RLS)
// di Supabase, BUKAN pada logika di Worker ini:
//   - Worker meneruskan token login pengguna ke Supabase.
//   - Supabase (RLS tabel antrean_cetak / antrean_files) yang memutuskan
//     apakah pengguna boleh menyentuh antrean/berkas yang dirujuk.
//   - Hanya bila Supabase mengiyakan, Worker membaca/menulis objek di R2.
// Worker ini TIDAK menyimpan kunci rahasia apa pun (anon key bersifat publik).
//
// Binding & variabel (diatur saat deploy, lihat README.md):
//   - BERKAS            : R2 bucket binding -> bucket "marisko-berkas"
//   - SUPABASE_URL      : https://ygqdpsmifqnmjfhircry.supabase.co
//   - SUPABASE_ANON_KEY : anon/publishable key (publik, dari src/lib/supabase.js)
//   - ALLOWED_ORIGINS   : daftar origin aplikasi, dipisah koma
//                         (mis. https://marisko-app.vercel.app,http://localhost:5173)
//
// Endpoint:
//   POST   /upload?antrean=<id>&urutan=<n>   body = bytes foto  -> { storage_path }
//   GET    /file?key=<storage_path>                              -> bytes foto
//   DELETE /file?key=<storage_path>                              -> { ok: true }  (HANYA ADMIN)
// =====================================================================

const MAKS_UKURAN = 15 * 1024 * 1024; // 15 MB per berkas (foto sudah dikecilkan jauh di bawah ini)
const TIPE_DIIZINKAN = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = headerCors(origin, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) {
      return jsonRes({ error: 'Belum login (token tidak ada).' }, 401, cors);
    }

    // Konfigurasi wajib: tanpa ini fetch ke Supabase akan gagal (dulu tampil 500 tak jelas).
    // SUPABASE_URL harus URL lengkap berawalan https:// (mis. https://xxxx.supabase.co).
    if (!/^https?:\/\//.test(env.SUPABASE_URL || '') || !env.SUPABASE_ANON_KEY) {
      return jsonRes({ error: 'Konfigurasi penjaga berkas belum lengkap: pastikan variabel SUPABASE_URL (berawalan https://) dan SUPABASE_ANON_KEY sudah diisi di Worker.' }, 503, cors);
    }

    const url = new URL(request.url);
    try {
      if (request.method === 'POST' && url.pathname === '/upload') {
        return await tanganiUnggah(request, env, url, auth, cors);
      }
      if (request.method === 'GET' && url.pathname === '/file') {
        return await tanganiAmbil(env, url, auth, cors);
      }
      if (request.method === 'DELETE' && url.pathname === '/file') {
        return await tanganiHapus(env, url, auth, cors);
      }
      return jsonRes({ error: 'Rute tidak dikenal.' }, 404, cors);
    } catch (err) {
      return jsonRes({ error: 'Kesalahan server penjaga berkas.' }, 500, cors);
    }
  },
};

// --- CORS: hanya origin aplikasi yang diizinkan ---
function headerCors(origin, env) {
  const daftar = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const boleh = daftar.includes(origin) ? origin : (daftar[0] || '');
  return {
    'Access-Control-Allow-Origin': boleh,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonRes(obj, status, cors) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

// --- Tanya Supabase (sebagai pengguna) apakah baris ini boleh diaksesnya ---
// Mengembalikan true hanya bila RLS mengembalikan minimal satu baris.
async function bolehLewatRls(env, auth, pathRest) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${pathRest}`, {
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: auth, // token pengguna -> RLS berjalan sebagai dia
      Accept: 'application/json',
    },
  });
  if (!res.ok) return false; // token tidak valid / kedaluwarsa -> 401/403
  const data = await res.json().catch(() => null);
  return Array.isArray(data) && data.length > 0;
}

const bolehAksesAntrean = (env, auth, id) =>
  bolehLewatRls(env, auth, `antrean_cetak?id=eq.${encodeURIComponent(id)}&select=id`);

const bolehAksesBerkas = (env, auth, key) =>
  bolehLewatRls(env, auth, `antrean_files?storage_path=eq.${encodeURIComponent(key)}&select=id`);

// --- POST /upload : simpan bytes ke R2 setelah RLS mengizinkan antrean-nya ---
async function tanganiUnggah(request, env, url, auth, cors) {
  const antrean = url.searchParams.get('antrean');
  const urutan = url.searchParams.get('urutan') || '1';
  if (!antrean) return jsonRes({ error: 'Parameter antrean wajib.' }, 400, cors);

  if (!(await bolehAksesAntrean(env, auth, antrean))) {
    return jsonRes({ error: 'Tidak berhak mengunggah ke antrean ini.' }, 403, cors);
  }

  const tipe = (request.headers.get('Content-Type') || '').split(';')[0].trim();
  if (!TIPE_DIIZINKAN.includes(tipe)) {
    return jsonRes({ error: 'Jenis berkas tidak diizinkan (hanya foto/PDF).' }, 415, cors);
  }

  const bytes = await request.arrayBuffer();
  if (bytes.byteLength === 0) return jsonRes({ error: 'Berkas kosong.' }, 400, cors);
  if (bytes.byteLength > MAKS_UKURAN) return jsonRes({ error: 'Berkas terlalu besar.' }, 413, cors);

  // Nama objek acak di bawah folder antrean; tidak memakai NIK/nama konsumen
  const ext = tipe === 'application/pdf' ? 'pdf' : tipe.split('/')[1];
  const key = `${antrean}/${urutan}-${crypto.randomUUID()}.${ext}`;

  await env.BERKAS.put(key, bytes, { httpMetadata: { contentType: tipe } });
  return jsonRes({ storage_path: key }, 200, cors);
}

// --- GET /file : sajikan bytes bila RLS mengizinkan berkas-nya ---
async function tanganiAmbil(env, url, auth, cors) {
  const key = url.searchParams.get('key');
  if (!key) return jsonRes({ error: 'Parameter key wajib.' }, 400, cors);

  if (!(await bolehAksesBerkas(env, auth, key))) {
    return jsonRes({ error: 'Tidak berhak membuka berkas ini.' }, 403, cors);
  }

  const objek = await env.BERKAS.get(key);
  if (!objek) return jsonRes({ error: 'Berkas tidak ditemukan.' }, 404, cors);

  return new Response(objek.body, {
    status: 200,
    headers: {
      ...cors,
      'Content-Type': objek.httpMetadata?.contentType || 'application/octet-stream',
      'Cache-Control': 'private, no-store',
    },
  });
}

// --- Tanya Supabase: bolehkah pengguna ini MENGHAPUS berkas? (hanya ADMIN; lihat SQL 12) ---
async function bolehHapusBerkas(env, auth, key) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/boleh_hapus_berkas`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: auth,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ p_key: key }),
  });
  if (!res.ok) return false; // token tidak valid / fungsi belum dipasang -> tolak
  return (await res.json().catch(() => false)) === true;
}

// --- DELETE /file : hapus objek, HANYA ADMIN (Marketing/CS boleh melihat, tidak boleh menghapus) ---
async function tanganiHapus(env, url, auth, cors) {
  const key = url.searchParams.get('key');
  if (!key) return jsonRes({ error: 'Parameter key wajib.' }, 400, cors);

  if (!(await bolehHapusBerkas(env, auth, key))) {
    return jsonRes({ error: 'Tidak berhak menghapus berkas ini.' }, 403, cors);
  }

  await env.BERKAS.delete(key);
  return jsonRes({ ok: true }, 200, cors);
}
