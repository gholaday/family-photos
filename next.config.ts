import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // exifr loads fs at runtime, which breaks when bundled.
  serverExternalPackages: ["exifr"],
  // The local test library and index are never part of the app.
  outputFileTracingExcludes: { "*": ["library/**", "data/**"] },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"] },
    },
  },
};

export default config;
