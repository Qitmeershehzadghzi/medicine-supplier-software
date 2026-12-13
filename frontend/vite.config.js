import demoPlugin from './sample/plugin.js';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

let apiOrigin;
export default defineConfig({
  plugins: [
    react(),
    demoPlugin(),
    {
      name: 'api-preconnect',
      configResolved(config) {
        const url = config.env.VITE_API_BASE_URL;
        if (url && /^https?:\/\//i.test(url)) apiOrigin = new URL(url).origin;
      },
      transformIndexHtml() {
        return apiOrigin ? [{ tag:'link', attrs:{ rel:'preconnect', href:apiOrigin, crossorigin:'anonymous' }, injectTo:'head-prepend' }] : [];
      }
    }
  ],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
});
