import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const version = JSON.parse(readFileSync('package.json', 'utf8')).version as string

// Webversion für GitHub Pages: dieselbe Oberfläche ohne Electron
export default defineConfig({
  root: resolve('src/renderer'),
  base: './',
  plugins: [react()],
  resolve: { alias: { '@': resolve('src/renderer/src') } },
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { outDir: resolve('dist-web'), emptyOutDir: true }
})
