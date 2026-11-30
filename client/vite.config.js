import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true, // so a phone on the same Wi-Fi can open http://<your-pc-ip>:5173
    proxy: { '/api': 'http://localhost:4000' },
  },
});
