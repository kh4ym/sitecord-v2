import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1000 }, // three.js is large, but loads on its own after the page
  server: {
    port: 5180,
    strictPort: true,
    // Keep the original Host header: the API compares it with the page's origin.
    proxy: { '/api': { target: `http://localhost:${process.env.API_PORT ?? 4000}`, changeOrigin: false } },
  },
})
