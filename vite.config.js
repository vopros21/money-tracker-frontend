import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import process from 'node:process'

// In production the API serves this build (same origin). In `npm run dev`,
// /api is proxied to a locally running API, so no CORS is needed.
export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    proxy: {
      '/api': process.env.API_PROXY_TARGET ?? 'http://localhost:3000',
    },
  },
})
