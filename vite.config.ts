import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  server: { host: '0.0.0.0' },
  build: {
    rollupOptions: {
      input: {
        main: resolve(process.cwd(), 'index.html'),
        ragaPractice: resolve(process.cwd(), 'raga-practice.html'),
        bansaxLab: resolve(process.cwd(), 'bansax-lab.html'),
        bansaxAnalysis: resolve(process.cwd(), 'bansax-analysis.html'),
        spectrogramLab: resolve(process.cwd(), 'experiments/spectrogram/index.html'),
      },
    },
  },
});
