import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// The repo root is this app; pin Turbopack's root so a lockfile in a parent
// directory cannot widen module resolution.
const projectRoot = fileURLToPath(new URL(".", import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: true,
  turbopack: { root: projectRoot },
};

export default nextConfig;
