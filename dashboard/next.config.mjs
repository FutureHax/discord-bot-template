import path from 'node:path';

// The dashboard is an npm workspace: dependencies are hoisted to the repository
// root, so file tracing (and Turbopack) must start there, not in dashboard/.
const repoRoot = path.join(import.meta.dirname, '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: repoRoot,
  turbopack: {
    root: repoRoot,
  },
  experimental: {
    optimizePackageImports: ['@chakra-ui/react'],
  },
};

export default nextConfig;
