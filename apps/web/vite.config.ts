import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { INTRO } from './src/intro-house.ts'

/** Tells the background worker which files make up the app, so it can open without a signal. */
function offlineFiles(): Plugin {
  return {
    name: 'offline-files',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(import.meta.dirname, 'dist')
      // Urdu letters and rarer alphabets are stored when first used, to keep the first visit light.
      const assets = readdirSync(`${dist}/assets`).filter((f) => !f.endsWith('.woff2') || (/latin-/.test(f) && !/latin-ext|noto|italic/.test(f)))
      const files = ['/', '/theme.js', '/icon.svg', '/icon-192.png', '/manifest.webmanifest', ...assets.sort().map((f) => `/assets/${f}`)]
      const version = createHash('sha256').update(files.join()).update(readFileSync(`${dist}/index.html`)).digest('hex').slice(0, 10)
      const worker = readFileSync(`${dist}/sw.js`, 'utf8').replace("VERSION = 'dev'", `VERSION = '${version}'`).replace('FILES = []', `FILES = ${JSON.stringify(files)}`)
      if (!worker.includes(version) || !worker.includes('/assets/')) throw new Error('sw.js no longer has the lines the build fills in')
      writeFileSync(`${dist}/sw.js`, worker)
    },
  }
}

/** Puts the opening animation in the page itself. */
const intro: Plugin = { name: 'intro', transformIndexHtml: (html) => html.replace('<!--intro-->', INTRO) }

export default defineConfig({
  plugins: [intro, react(), tailwindcss(), offlineFiles()],
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1000 }, // three.js is large, but loads on its own after the page
  server: {
    port: 5180,
    strictPort: true,
    // Keep the original Host header: the API compares it with the page's origin.
    proxy: { '/api': { target: `http://localhost:${process.env.API_PORT ?? 4000}`, changeOrigin: false } },
  },
})
