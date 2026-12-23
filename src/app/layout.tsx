import type { Metadata, Viewport } from "next";
import "@fontsource/fredoka/500.css";
import "@fontsource/fredoka/600.css";
import "@fontsource/schibsted-grotesk/400.css";
import "@fontsource/schibsted-grotesk/600.css";
import "./globals.css";

export const metadata: Metadata = {
  // Vercel fills this in by itself. Anywhere else, share images need the site's own address.
  metadataBase: process.env.SITE_URL ? new URL(process.env.SITE_URL) : undefined,
  title: "Commit Climb",
  description: "Your year on GitHub in one fun minute: top repo, streak, stars and a title to brag about.",
};

export const viewport: Viewport = { themeColor: "#0e1a2b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
