import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  clearScreen: false,
  define: {
    'import.meta.env.WITH_NING_DESKTOP': 'true',
  },
  plugins: [{
    name: 'exclude-outline-comparison-from-installer',
    apply: 'build',
    enforce: 'pre',
    resolveId(source) {
      if (source === './assets/outline-boy/body-shape.png') return '\0withning-outline-placeholder';
    },
    load(id) {
      if (id === '\0withning-outline-placeholder') return 'export default ""';
    },
  }],
  build: {
    sourcemap: false,
    // Ensure compatibility with macOS 10.15 Catalina WKWebView (Safari 13-15) and Win7 WebView2 109
    target: ['safari13', 'chrome90'],
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        menu: path.resolve(__dirname, 'menu.html'),
      },
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ['**/src-tauri/**', '**/dist/**', '**/dist-web/**', '**/docs/**', '**/exports/**'],
    },
  },
});
