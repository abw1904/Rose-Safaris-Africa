import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Design Your Kenya Journey | Rose Safaris Africa",
  description: "Tell Rose Safaris Africa your dates, interests and travel style and start designing a private Kenya journey around you.",
  alternates: { canonical: "/journey" },
};

export default function JourneyLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
