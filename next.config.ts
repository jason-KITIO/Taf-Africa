import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: false,
  // La landing est une page statique (public/landing.html) construite avec le kit taste :
  // légère pour les connexions lentes, sans JavaScript React.
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/landing.html" }] };
  },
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
