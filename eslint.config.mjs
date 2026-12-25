import js from '@eslint/js';
import { createNodeConfig } from './.shared-tooling/eslint/node-base.mjs';

// The shared preset lives in the .shared-tooling submodule:
//   git submodule update --init .shared-tooling
export default [
  // Global ignores. The dashboard has its own config (dashboard/eslint.config.mjs).
  {
    ignores: ['dashboard/**', '.shared-tooling/**', 'dist/**', 'coverage/**', 'chart/**', 'chart-tmp/**'],
  },
  js.configs.recommended,
  ...createNodeConfig({
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'prefer-const': 'error',
    },
  }),
];
