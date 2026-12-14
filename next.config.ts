import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// The repo root is this app; pin Turbopack's root so a lockfile in a parent
// directory cannot widen module resolution.
const projectRoot = fileURLToPath(new URL(".", import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  // Dev binds 127.0.0.1 but browsers open localhost (and vice versa). Without
  // this, the HMR channel fails the origin check and reconnects forever.
  allowedDevOrigins: ["localhost", "127.0.0.1"],
  turbopack: { root: projectRoot },
  images: { qualities: [62, 72, 75] },
  async headers() {
    return [
      {
        source: "/_next/static/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
