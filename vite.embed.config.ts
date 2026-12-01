import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'dist/embed', emptyOutDir: true,
    lib: { entry: 'src/embed/index.tsx', name: 'SurveyStudio', formats: ['iife'], fileName: () => 'survey-studio.js' },
  },
});
