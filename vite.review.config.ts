import path from 'node:path';
import { defineConfig } from 'vite';

// Build the same canvas/menu preview used locally alongside the public website.
// A separate root preserves their URLs without copying desktop HTML templates.
export default defineConfig({
  publicDir: false,
  base: '/',
  build: {
    outDir: path.resolve(__dirname, 'dist-web'),
    emptyOutDir: false,
    rollupOptions: {
      input: {
        desktopReview: path.resolve(__dirname, 'desktop-review.html'),
        companionConfirmation: path.resolve(__dirname, 'dev/companion-confirmation-preview.html'),
        boyStage: path.resolve(__dirname, 'dev/boy-stage.html'),
        boyMenu: path.resolve(__dirname, 'menu.html'),
      },
    },
  },
});
