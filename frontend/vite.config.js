import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// When running inside Docker, the proxy must use the internal service name.
// Locally (no Docker) it falls back to localhost:8001.
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8001'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: BACKEND_URL,
        changeOrigin: true,
      }
    }
  }
})
