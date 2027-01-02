import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // FastAPI serves the exported files; a folder per route lets it find them by URL.
  output: "export",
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

export default nextConfig;
