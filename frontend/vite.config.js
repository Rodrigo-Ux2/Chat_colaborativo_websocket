import { defineConfig } from 'vite'

export default defineConfig({
  // Puerto 5173 (el que espera el backend en CORS_ORIGINS)
  server: {
    port: 5173,
    // Si el puerto está ocupado, falla en vez de usar otro
    strictPort: true,
    // Hot-reload automático al guardar cualquier archivo
    watch: {
      usePolling: false,
    },
  },
})