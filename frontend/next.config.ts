import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  // A folder per route lets FastAPI find the exported files by URL.
  trailingSlash: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return { ...nextConfig, output: "export" };
  return {
    ...nextConfig,
    // Static exports don't support rewrites, but only the development server needs to
    // pass API calls on: FastAPI serves both the exported files and the API.
    rewrites: async () => [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }],
    // Otherwise /api/chat is redirected to /api/chat/, which doesn't exist.
    skipTrailingSlashRedirect: true,
  };
}
