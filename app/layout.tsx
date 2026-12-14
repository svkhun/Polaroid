import type { Metadata, Viewport } from "next";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource-variable/dm-sans";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/caveat/latin-400.css";
import "@fontsource/noto-sans-thai/thai-400.css";
import "./style.css";
export const metadata: Metadata = {
  title: "half / half. — Two places. One moment.",
  description:
    "An instant photobooth for two. Share a private link and take a picture together from anywhere.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f4ec",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
