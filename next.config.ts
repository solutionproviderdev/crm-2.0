import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ['192.168.68.111', 'localhost:3000'],
  cacheComponents: true,
  async headers() {
    // "/" serves HTML or Markdown depending on the Accept header.
    return [{ source: "/", headers: [{ key: "Vary", value: "Accept" }] }];
  },
};

export default nextConfig;
