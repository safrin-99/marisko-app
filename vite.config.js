import { defineConfig } from 'vite'
import process from 'node:process'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// SAKTI: Penanda versi build. Di Vercel memakai commit yang di-deploy; lokal memakai waktu build.
// Aplikasi membandingkan versinya dengan /versi.json di server; bila berbeda, muncul tombol "Muat ulang"
// (tab yang sudah lama terbuka tidak otomatis memuat kode baru setelah ada pembaruan).
const VERSI_APP = process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 12) : `lokal-${Date.now()}`

const tulisVersi = () => ({
  name: 'marisko-versi',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'versi.json', source: JSON.stringify({ versi: VERSI_APP }) })
  },
})

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    tulisVersi(),
  ],
  define: {
    __VERSI_APP__: JSON.stringify(VERSI_APP),
  },
})
