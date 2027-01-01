import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import path from 'node:path';

const useHttps = process.env.HTTPS === 'true';

/**
 * MindAR 1.2.5's prebuilt ESM bundle imports deprecated `sRGBEncoding` from `three`,
 * which was removed in Three.js r152+. This tiny transform maps it cleanly to `SRGBColorSpace`
 * and `outputColorSpace` so modern Three.js builds seamlessly on dev and Vercel CI.
 */
function mindarThreeCompatPlugin(): Plugin {
  return {
    name: 'mindar-three-compat',
    enforce: 'pre',
    transform(code, id) {
      if (id.includes('mind-ar') && code.includes('sRGBEncoding')) {
        return {
          code: code
            .replace(/\bsRGBEncoding\b/g, 'SRGBColorSpace')
            .replace(/\.outputEncoding\b/g, '.outputColorSpace'),
          map: null,
        };
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [
    mindarThreeCompatPlugin(),
    tailwindcss(),
    react(),
    ...(useHttps ? [basicSsl()] : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  optimizeDeps: {
    exclude: ['mind-ar'],
  },
  build: {
    target: 'es2020',
  },
});
