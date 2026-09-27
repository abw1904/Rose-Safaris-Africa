import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";
import AdminAwareSiteFooter from "@/components/admin-site-footer";

const siteUrl = (process.env.BETTER_AUTH_URL || process.env.URL || "https://rosesafarisafrica.com").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Rose Safaris Africa | Private Kenya Safaris & Bespoke Journeys",
    template: "%s | Rose Safaris Africa",
  },
  description:
    "Private Kenya safaris and bespoke African journeys, designed around your pace, interests and travel style. Explore wildlife, coast, culture and adventure with Rose Safaris Africa.",
  alternates: { canonical: "/" },
  applicationName: "Rose Safaris Africa",
  category: "travel",
  keywords: [
    "Kenya safaris","Kenya safari","private Kenya safari","African safari",
    "bespoke Kenya travel","luxury Kenya safari","Maasai Mara safari",
    "Diani Beach holidays","Kenya travel",
  ],
  openGraph: {
    type: "website", url: siteUrl, siteName: "Rose Safaris Africa",
    title: "Rose Safaris Africa | Private Kenya Safaris & Bespoke Journeys",
    description: "Private Kenya safaris and bespoke African journeys, designed around your pace, interests and travel style.",
    locale: "en_KE",
  },
  twitter: {
    card: "summary_large_image",
    title: "Rose Safaris Africa | Private Kenya Safaris & Bespoke Journeys",
    description: "Private Kenya safaris and bespoke African journeys, designed around your pace, interests and travel style.",
  },
  robots: {
    index: true, follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
  },
};

const organizationSchema = {
  "@context": "https://schema.org", "@type": "TravelAgency",
  name: "Rose Safaris Africa", url: siteUrl,
  description: "Private Kenya safaris and bespoke African journeys designed around each traveller.",
  email: "info@rosesafarisafrica.com", areaServed: ["Kenya", "Africa"],
};

const websiteSchema = {
  "@context": "https://schema.org", "@type": "WebSite",
  name: "Rose Safaris Africa", url: siteUrl,
  description: "Private Kenya safaris and bespoke African journeys.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=AW-18477008318"
          strategy="afterInteractive"
        />
        <Script id="google-ads-tag" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];\nfunction gtag(){dataLayer.push(arguments);}\ngtag("js", new Date());\ngtag("config", "AW-18477008318");`}
        </Script>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema) }} />
        {children}
        <AdminAwareSiteFooter />
      </body>
    </html>
  );
}
