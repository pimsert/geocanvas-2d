import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    globals: true,
    include: ['tests/unit/**/*.test.{ts,tsx}', 'tests/mathematics/**/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts'],
  },
});
