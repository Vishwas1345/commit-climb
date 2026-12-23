import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets several dev servers run side by side, each with its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
