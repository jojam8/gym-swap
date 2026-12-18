import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Pin the project root so a stray package-lock.json in a parent folder can't confuse the build.
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
};
export default nextConfig;
