import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Detour } from "@/components/story/Detour";
import { Flight } from "@/components/story/Flight";
import { isFresh, loadWrap } from "@/components/story/load-wrap";
import { Refresh } from "@/components/story/Refresh";
import { Story } from "@/components/story/Story";
import { LOGIN_PATTERN } from "@/lib/types";

// Opting out must take effect at once, so nothing about a person is cached here.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ login: string }> }): Promise<Metadata> {
  const { login } = await params;
  const saved = LOGIN_PATTERN.test(login) ? await loadWrap(login) : null;
  if (saved?.status !== "ready") return { title: "Commit Climb", robots: { index: false } };
  const { facts } = saved.wrap;
  const title = `${facts.login}’s ${facts.year} | Commit Climb`;
  const description = `${saved.wrap.story.scenes.find((scene) => scene.id === "title")?.big}. See the whole year, then try your own name.`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image" } };
}

export default async function ClimbPage({ params }: { params: Promise<{ login: string }> }) {
  const { login } = await params;
  if (!LOGIN_PATTERN.test(login)) notFound();

  const saved = await loadWrap(login);
  if (saved?.status === "ready") {
    return (
      <>
        {!isFresh(saved.wrap.builtAt) && <Refresh login={login} />}
        <Story wrap={saved.wrap} />
      </>
    );
  }
  if (saved?.status === "error") return <Detour code={saved.code} login={login} />;
  const hold = process.env.NODE_ENV !== "production" && login === "sample-loading";
  return <Flight key={login} login={login} hold={hold} />;
}
