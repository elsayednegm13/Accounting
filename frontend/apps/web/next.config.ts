import type { NextConfig } from 'next';

/**
 * Enable Next.js `standalone` output automatically on Linux/macOS/Docker builds
 * (and whenever `NEXT_OUTPUT_STANDALONE=true` is set), while avoiding Windows
 * unprivileged symlink `EPERM` errors during local pnpm workspace builds.
 */
const enableStandalone =
  process.env.NEXT_OUTPUT_STANDALONE === 'true' || process.platform !== 'win32';

const nextConfig: NextConfig = {
  ...(enableStandalone ? { output: 'standalone' as const } : {}),
  transpilePackages: ['@accounting/shared'],
  reactStrictMode: true,
};

export default nextConfig;
