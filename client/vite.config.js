import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Set TUNNEL=1 when exposing the dev server through a Cloudflare quick tunnel
// (cloudflared tunnel --url http://localhost:5173). It whitelists the generated
// *.trycloudflare.com host and points HMR at the tunnel's TLS port so the
// websocket still connects. Local dev is unaffected when TUNNEL is unset.
const tunnel = process.env.TUNNEL === '1';

export default defineConfig({
  plugins: [react()],
  // Transpile optional chaining/nullish coalescing and other modern syntax so
  // older supported mobile browsers do not fail before React can render.
  build: { target: 'es2018' },
  server: {
    port: 5173,
    ...(tunnel && {
      allowedHosts: ['.trycloudflare.com'],
      hmr: { protocol: 'wss', clientPort: 443 },
    }),
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      // WebSocket proxy for Socket.IO
      '/socket.io': {
        target: 'http://localhost:3001',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
  },
});
