import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  clearScreen: false,
  // The desktop CSP allows local fonts only. Separate files also keep the
  // planner's SVG catalog out of the initial topology bundle.
  build: { assetsInlineLimit: 0 },
  server: {
    port: 5173,
    strictPort: true
  }
});
