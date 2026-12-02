import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Operator-private reading links must never be copied into a build's file trace.
  outputFileTracingExcludes: { "/*": ["./private/**/*"] },
};

export default nextConfig;
