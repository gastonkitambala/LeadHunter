import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import "./globals.css";
import "./site.css";

// Display face for headlines only; IBM Plex carries the rest of the app.
const display = Instrument_Sans({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LeadHunter: find local businesses that need a website",
  description:
    "Discover local businesses with no website, broken sites, or poor mobile performance. Generate personalized cold pitches and track your outreach.",
  keywords: "lead generation, web design agency, local business, cold outreach",
  openGraph: {
    title: "LeadHunter: your next client has no website",
    description:
      "Map every business in a city, audit each website, and pitch the ones that need a web designer most.",
    type: "website",
  },
  twitter: { card: "summary" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${display.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>
      <body className="bg-bg-base text-fg antialiased">{children}</body>
    </html>
  );
}
