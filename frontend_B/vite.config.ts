// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,          // listen on 0.0.0.0
    port: 5173,
    strictPort: true,
    cors: true,
    allowedHosts: ['localhost', 'frontend_b'],  // Allow NGINX proxy
    hmr: false,          // Disable HMR when behind HTTPS proxy - reload page manually
    watch: {
      usePolling: true,  // reliable in Docker/WSL
      interval: 300,
    },
  },
});
