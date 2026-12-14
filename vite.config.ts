import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handleProxyRequest } from './api/proxy';

function liveInterfaceProxyPlugin(): Plugin {
  return {
    name: 'anime-vault-live-proxy',
    configureServer(server) {
      server.middlewares.use('/api/proxy', (req, res) => {
        void handleProxyRequest(req, res);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/proxy', (req, res) => {
        void handleProxyRequest(req, res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), liveInterfaceProxyPlugin()],
});
