import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // No remote images, no external fonts: the app must render with zero
  // third-party requests at runtime (judge on any network).
  reactStrictMode: true,
};

export default nextConfig;
