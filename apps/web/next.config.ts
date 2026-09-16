import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@cyberguard/database", "@cyberguard/detection", "@cyberguard/shared"],
  async rewrites() {
    return [
      {
        source: "/demo/pre%20click%20redirect",
        destination: "/demo/pre-click-redirect",
      },
      {
        source: "/demo/pre click redirect",
        destination: "/demo/pre-click-redirect",
      }
    ];
  }
};

export default nextConfig;

