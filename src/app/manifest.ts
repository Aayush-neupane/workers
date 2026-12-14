import type { MetadataRoute } from "next";
import { cookies } from "next/headers";
import { brand } from "@/config/brand";
import { tokens } from "@/design/tokens";
import { parseLocale, LOCALE_COOKIE } from "@/i18n/dict";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const jar = await cookies();
  const lang = parseLocale(jar.get(LOCALE_COOKIE)?.value);
  return {
    name: `${brand.name} — ${brand.tagline}`,
    short_name: brand.name,
    description: brand.shortDescription,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: tokens.color.paper,
    theme_color: tokens.color.brand900,
    lang,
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
