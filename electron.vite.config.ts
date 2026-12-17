import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const version = JSON.parse(readFileSync('package.json', 'utf8')).version as string

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: { alias: { '@': resolve('src/renderer/src') } },
    define: { __APP_VERSION__: JSON.stringify(version) },
    plugins: [react()]
  }
})
