"use client";

import Link from "next/link";
import { useRef, useState } from "react";

export function SummitShare({ login, year }: { login: string; year: number }) {
  const [copied, setCopied] = useState<"no" | "yes" | "by-hand">("no");
  const [url, setUrl] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  async function copy() {
    const link = `${window.location.origin}/${login}`;
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
      timer.current = setTimeout(() => setCopied("no"), 4000);
    } catch {
      // Browsers block the clipboard without https or permission, so offer the text itself.
      setUrl(link);
      setCopied("by-hand");
    }
  }

  return (
    <div className="share">
      <div className="actions">
        <a className="solid" href={`/${login}/poster`} download={`commit-climb-${login}-${year}.png`}>
          Download poster
        </a>
        <button type="button" className="outline" data-done={copied === "yes" ? "" : undefined} onClick={copy}>
          {copied === "yes" ? "Link copied" : "Copy link"}
        </button>
        <Link href="/" className="plain">
          Try a friend
        </Link>
      </div>
      <p className="sr-only" role="status">
        {copied === "yes" ? "Link copied" : ""}
      </p>
      {copied === "by-hand" && (
        <label className="share-link">
          Your browser blocked copying. Select this link:
          <input readOnly value={url} onFocus={(event) => event.target.select()} />
        </label>
      )}
    </div>
  );
}
