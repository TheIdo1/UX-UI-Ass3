import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // Figma Make supplies PORT and host; locally Vite keeps its defaults.
  server: {
    port: process.env.FIGMA ? Number(process.env.PORT) : 5173,
    host: process.env.FIGMA ? process.env.FIGMA_DEV_SERVER_HOST || '0.0.0.0' : undefined,
    strictPort: Boolean(process.env.FIGMA),
  },
});
