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

// Content Security Policy for the production build: the app may only talk to the services it uses.
// (Not applied in dev, where Vite injects inline scripts for hot reload.)
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://server.arcgisonline.com",
  "connect-src 'self' https://celestrak.org https://api.allorigins.win https://api.open-meteo.com https://geocoding-api.open-meteo.com https://query.wikidata.org",
  "worker-src 'self'",
  "manifest-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

const cspPlugin = {
  name: 'skyover-csp',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
}

export default defineConfig({
  // GitHub Pages serves the site from /skyover/. Override with BASE_PATH=/ for other hosts.
  base: process.env.BASE_PATH ?? (process.env.GITHUB_ACTIONS ? '/skyover/' : '/'),
  plugins: [react(), tailwindcss(), cspPlugin],
  server: { proxy: celestrakProxy },
  preview: { proxy: celestrakProxy },
  // satellite.js 7 ships an optional WASM/pthreads build; its worker needs ES module output.
  worker: { format: 'es' },
  build: {
    // The 3D globe (three.js) is a separate chunk that loads only when someone opens it.
    chunkSizeWarningLimit: 700,
    rolldownOptions: {
      output: {
        // Libraries change rarely: separate chunks stay cached in the browser across app updates.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'satellite', test: /node_modules[\\/]satellite\.js[\\/]/ },
          ],
        },
      },
    },
  },
})
