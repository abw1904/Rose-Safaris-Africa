import type { MetadataRoute } from "next";

const baseUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/$/, "");

const routes = [
  "/",
  "/about",
  "/experiences",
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
    changeFrequency: route === "/" || route === "/experiences" || route === "/journey" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : route === "/experiences" || route === "/journey" ? 0.9 : 0.5,
  }));
}
