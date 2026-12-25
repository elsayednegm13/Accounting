import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@accounting/shared'],
  reactStrictMode: true,
};

export default nextConfig;
