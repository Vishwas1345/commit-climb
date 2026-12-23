import { ImageResponse } from "next/og";
import { loadWrap } from "@/components/story/load-wrap";
import { PosterSheet } from "@/components/story/PosterSheet";
import { sheetFonts } from "@/components/story/sheet";

export const dynamic = "force-dynamic";

const plain = (text: string, status: number) =>
  new Response(text, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export async function GET(_request: Request, { params }: { params: Promise<{ login: string }> }) {
  const { login } = await params;
  const saved = await loadWrap(login);
  if (saved?.status === "error" && saved.code === "opted_out") return plain("Not available", 410);
  if (saved?.status !== "ready") return plain("No poster here yet", 404);
  return new ImageResponse(<PosterSheet wrap={saved.wrap} />, {
    width: 1080,
    height: 1350,
    fonts: sheetFonts,
    headers: { "cache-control": "no-store" },
  });
}
