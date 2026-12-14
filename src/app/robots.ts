import type { MetadataRoute } from "next";
import { appOrigin } from "@/lib/api";

export default function robots(): MetadataRoute.Robots {
  const origin = appOrigin();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api/",
          "/book/",
          "/account",
          "/bookings",
          "/alerts",
          "/quotes",
          "/receipts",
          "/rewards",
          "/support",
          "/worker",
          "/signin",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
