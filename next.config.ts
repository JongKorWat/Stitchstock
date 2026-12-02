import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Keep the client bundle honest: the Anthropic SDK/route code is server-only.
  },
};

export default nextConfig;
