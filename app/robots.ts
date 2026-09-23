import type { MetadataRoute } from "next";

const baseUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/account", "/admin", "/api/"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
