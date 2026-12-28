import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Relative addresses: the site lives in a folder on GitHub Pages.
export default defineConfig({ base: './', plugins: [vue()], worker: { format: 'es' }, build: { target: 'es2022', assetsInlineLimit: 0 }, server: { port: 8125 } })
