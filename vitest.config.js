import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.test.js', '**/*.spec.js'],
    exclude: ['**/node_modules/**', '**/__fixtures__/**', 'dashboard/**'],
    coverage: {
      reporter: ['text', 'html'],
      exclude: ['node_modules', 'dashboard/**', '**/*.test.js'],
    },
  },
});