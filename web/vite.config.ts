import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' → derlenen site herhangi bir alt klasörden (ör. Cloudflare Pages) sunulabilir.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 3000 },
});
