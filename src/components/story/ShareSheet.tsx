import type { Wrap } from "@/lib/types";
import { contentOf, EXAMPLE_ROOM } from "@/components/room/content";
import { RoomPicture, sheetName, tilesOf, titleOf, twoRowSize } from "./sheet";

const ROUND = "Round, RoundExt";

/** 1200 x 630, read at thumbnail size: whose year it is, the title and three numbers. */
export function ShareSheet({ wrap }: { wrap?: Wrap }) {
  const title = wrap ? titleOf(wrap) : "Your year on GitHub, but fun";
  const top = wrap ? `${sheetName(wrap.facts)}’s ${wrap.facts.year}` : "Commit Climb";
  return (
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: "#0e1a2b", color: "#0e1a2b", fontFamily: "Sans, SansExt" }}>
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0 }}>
        <RoomPicture content={wrap ? contentOf(wrap.facts) : EXAMPLE_ROOM} width={1200} height={630} box={[70, 40, 1530, 803]} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", position: "absolute", left: 40, right: 40, bottom: 40, height: 300, padding: "24px 44px", background: "#ffc24b", borderRadius: 40 }}>
        <div style={{ display: "flex", fontFamily: ROUND, fontSize: Math.min(42, 1000 / (0.57 * top.length)) }}>{top}</div>
        <div style={{ display: "flex", fontFamily: ROUND, fontSize: twoRowSize(title, 1000, 72), lineHeight: 1 }}>{title}</div>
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
