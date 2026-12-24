import type { Wrap } from "@/lib/types";
import { MountainPicture } from "@/components/mountain/MountainStill";
import { sheetName, tilesOf, titleOf, twoRowSize } from "./sheet";

const ROUND = "Round, RoundExt";

/** 1200 x 630, read at thumbnail size: whose year it is, the title and three numbers. */
export function ShareSheet({ wrap, heights = wrap?.facts.heights ?? [] }: { wrap?: Wrap; heights?: number[] }) {
  const title = wrap ? titleOf(wrap) : "Your year on GitHub, but fun";
  const top = wrap ? `${sheetName(wrap.facts)}’s ${wrap.facts.year}` : "Commit Climb";
  return (
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: "#0e1a2b", color: "#0e1a2b", fontFamily: "Sans, SansExt" }}>
      <div style={{ display: "flex", position: "absolute", left: 0, top: -110, width: 1200, height: 750 }}>
        {MountainPicture({ id: "share", heights, week: heights.length - 1, whole: true, fill: true })}
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", position: "absolute", left: 40, right: 40, bottom: 40, height: 380, padding: "30px 44px", background: "#ffc24b", borderRadius: 40 }}>
        <div style={{ display: "flex", fontFamily: ROUND, fontSize: Math.min(42, 1000 / (0.57 * top.length)) }}>{top}</div>
        <div style={{ display: "flex", fontFamily: ROUND, fontSize: twoRowSize(title, 1000, 104), lineHeight: 1 }}>{title}</div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 30, fontWeight: 600 }}>
          <div style={{ display: "flex", gap: 34 }}>
            {(wrap ? tilesOf(wrap, 3) : []).map(({ value, label }) => (
              <div key={label} style={{ display: "flex" }}>{`${value} ${label}`}</div>
            ))}
          </div>
          {wrap && <div style={{ display: "flex" }}>Commit Climb</div>}
        </div>
      </div>
    </div>
  );
}
