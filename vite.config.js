import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The /api/celestrak proxy only exists while running `npm run dev` / `npm run preview`.
// In a static deployment the app falls back to direct CORS requests, then a public proxy.
const celestrakProxy = {
  '/api/celestrak': {
    target: 'https://celestrak.org',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/api\/celestrak/, ''),
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: celestrakProxy },
  preview: { proxy: celestrakProxy },
  // satellite.js 7 ships an optional WASM/pthreads build; its worker needs ES module output.
  worker: { format: 'es' },
})
