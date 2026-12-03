import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Artwork is pre-optimised WebP (scripts/extract-assets.py).
  images: { unoptimized: true },
};

export default nextConfig;
