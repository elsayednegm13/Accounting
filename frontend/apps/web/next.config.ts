import type { NextConfig } from 'next';

/**
 * Enable Next.js `standalone` output automatically on Linux/macOS/Docker builds
 * (and whenever `NEXT_OUTPUT_STANDALONE=true` is set), while avoiding Windows
 * unprivileged symlink `EPERM` errors during local pnpm workspace builds.
 *
 * Transpiling `framer-motion`, `motion-dom`, and `motion-utils` prevents Next.js 15
 * dev-mode vendor-chunk resolution crashes (`Cannot find module './vendor-chunks/motion-dom@...'`).
 */
const enableStandalone =
  process.env.NEXT_OUTPUT_STANDALONE === 'true' || process.platform !== 'win32';

const nextConfig: NextConfig = {
  ...(enableStandalone ? { output: 'standalone' as const } : {}),
  transpilePackages: [
    '@accounting/shared',
    '@accounting/ui',
    'framer-motion',
    'motion-dom',
    'motion-utils',
  ],
  reactStrictMode: true,
};

export default nextConfig;
