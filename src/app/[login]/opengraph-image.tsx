import { ImageResponse } from "next/og";
import { EXAMPLE_HEIGHTS } from "@/components/story/example-year";
import { loadWrap } from "@/components/story/load-wrap";
import { ShareSheet } from "@/components/story/ShareSheet";
import { sheetFonts } from "@/components/story/sheet";

export const dynamic = "force-dynamic";
export const alt = "A year of GitHub activity drawn as a contour map of a mountain";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ShareImage({ params }: { params: Promise<{ login: string }> }) {
  const { login } = await params;
  const saved = await loadWrap(login);
  // Anyone without a saved climb, or opted out, gets the same picture with no name on it.
  const sheet =
    saved?.status === "ready" ? <ShareSheet wrap={saved.wrap} /> : <ShareSheet heights={EXAMPLE_HEIGHTS} />;
  return new ImageResponse(sheet, { ...size, fonts: sheetFonts, headers: { "cache-control": "no-store" } });
}
