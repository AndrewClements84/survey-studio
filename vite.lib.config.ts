import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()], publicDir: false,
  build: {
    outDir:'dist', emptyOutDir:true, sourcemap:true,
    lib:{entry:{index:'src/index.ts','react/index':'src/react/index.ts','editor/index':'src/editor/index.ts'},formats:['es'],fileName:(_format,name) => `${name}.js`},
    rolldownOptions:{external:['react','react/jsx-runtime','react-dom','react-dom/client','zod']},
  },
});
