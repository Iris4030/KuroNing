import { defineConfig } from 'vite';
import path from 'node:path';
import { audioOutputPreview } from './scripts/audioOutputPreview';

export default defineConfig({
  plugins: [audioOutputPreview()],
  root: path.resolve(__dirname, 'website'),
  base: '/',
  publicDir: path.resolve(__dirname, 'website/public'),
  build: {
    outDir: path.resolve(__dirname, 'dist-web'),
    emptyOutDir: true,
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'website/index.html'),
        skinReview: path.resolve(__dirname, 'website/skin-review.html'),
      },
    },
  },
});
