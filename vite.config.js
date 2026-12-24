import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// https://vite.dev/config/
export default defineConfig({
  root: path.resolve(__dirname, "."),
  plugins: [
    tailwindcss(),
    react(),
  ],
  server: {
    port: 5174,
    strictPort: false,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true
      }
    }
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.js'],
    css: false,
    // The UI tests drive heavy pages through userEvent in jsdom. Run in parallel, a single test can take
    // 4-6 s, which trips vitest's 5 s default at random (a different test each run) although nothing is
    // wrong. 20 s still catches a genuine hang.
    testTimeout: 20000,
  },
})
