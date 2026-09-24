import type { MetadataRoute } from "next";

const baseUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/$/, "");

const routes = [
  "/",
  "/about",
  "/experiences",
  "/kenya-safaris",
  "/destinations/maasai-mara",
  "/travel-guides/best-time-to-visit-kenya",
  "/journey",
  "/contact",
  "/travel-information",
  "/booking-conditions",
  "/cancellation-policy",
  "/cancellation-refunds",
  "/complaints",
  "/cookies",
  "/payment-policy",
  "/pricing-policy",
  "/privacy",
  "/supplier-terms",
  "/terms",
];

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    changeFrequency: route === "/" || route === "/experiences" || route === "/journey" || route === "/kenya-safaris" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : route === "/experiences" || route === "/journey" || route === "/kenya-safaris" ? 0.9 : 0.5,
  }));
}
