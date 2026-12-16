import type { MetadataRoute } from "next";

const baseUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/$/, "");

const routes = [
  "/",
  "/about",
  "/experiences",
  "/experiences/wildlife-safaris",
  "/experiences/safari-and-beach",
  "/experiences/private-kenya-safaris",
  "/experiences/honeymoon-safaris",
  "/experiences/family-safaris",
  "/experiences/nightlife-and-party",
  "/kenya-safaris",
  "/destinations",
  "/destinations/maasai-mara",
  "/destinations/amboseli",
  "/destinations/laikipia",
  "/destinations/tsavo",
  "/destinations/samburu",
  "/destinations/lake-naivasha",
  "/destinations/lake-nakuru",
  "/destinations/malindi",
  "/destinations/watamu",
  "/destinations/diani",
  "/destinations/nairobi",
  "/travel-guides",
  "/travel-guides/best-time-to-visit-kenya",
  "/travel-guides/kenya-safari-cost",
  "/travel-guides/how-many-days-kenya-safari",
  "/travel-guides/kenya-safari-packing-list",
  "/travel-guides/first-time-kenya-safari",
  "/journey",
  "/luxury-lodges",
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
    changeFrequency: route === "/" || route === "/experiences" || route === "/journey" || route === "/kenya-safaris" || route === "/destinations" || route === "/travel-guides" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : route === "/experiences" || route === "/journey" || route === "/kenya-safaris" ? 0.9 : route === "/destinations" || route === "/travel-guides" ? 0.8 : 0.5,
  }));
}
