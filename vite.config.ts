/**
 * Build and unit-test configuration. `VITE_BASE` sets the public base path so the same build serves
 * from "/" locally and from "/<repo>/" on GitHub Pages (docs/DECISIONS.md D5).
 */
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  base: loadEnv(mode, process.cwd(), 'VITE_').VITE_BASE || '/',
  plugins: [react()],
  server: { strictPort: true },
  preview: { strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/unit/**/*.test.{ts,tsx}'],
    css: false,
  },
}));
