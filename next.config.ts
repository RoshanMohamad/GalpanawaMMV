import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server build for the Oracle VM (CLAUDE.md §2a).
  output: "standalone",
  // PDF generation uses Node-only code; keep it out of the bundler.
  serverExternalPackages: ["@react-pdf/renderer"],
  cacheComponents: true,
  partialPrefetching: true,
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
