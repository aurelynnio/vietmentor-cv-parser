import type { NextConfig } from 'next';

const testDistDir = process.env.CV_STUDIO_NEXT_DIST_DIR?.trim();

const nextConfig: NextConfig = testDistDir ? { distDir: testDistDir } : {};

export default nextConfig;
