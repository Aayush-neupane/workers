import type { MetadataRoute } from "next";
import { brand } from "@/config/brand";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${brand.name} — ${brand.tagline}`,
    short_name: brand.name,
    description: brand.shortDescription,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F7F4ED",
    theme_color: "#0B1F16",
    lang: "en",
    categories: ["shopping", "services"],
    icons: [
      { src: "/icon-192-v3.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512-v3.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-512-maskable-v3.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
