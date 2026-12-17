import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1600 }, // Phaser is one big file, loaded only by the story screens
  server: { port: 5173 },
});
