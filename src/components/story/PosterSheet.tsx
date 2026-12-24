import type { Wrap } from "@/lib/types";
import { MountainPicture } from "@/components/mountain/MountainStill";
import { sheetName, tilesOf, titleOf, twoRowSize } from "./sheet";

const TILES = ["#ff8f73", "#7fd6b0", "#8cc8f2", "#c9adf0", "#fff3d6", "#ffffff"];
const ROUND = "Round, RoundExt";

/** 1080 x 1350. The title first, because that is what people share. */
export function PosterSheet({ wrap }: { wrap: Wrap }) {
  const { facts } = wrap;
  const title = titleOf(wrap);
  const name = sheetName(facts);
  const tiles = tilesOf(wrap, 6);
  const wide = tiles.length === 4 ? 486 : tiles.length < 3 ? 992 / tiles.length - 10 : 317;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#ffc24b", padding: 44, fontFamily: "Sans, SansExt", color: "#0e1a2b" }}>
      <div style={{ display: "flex", fontFamily: ROUND, fontSize: Math.min(52, 940 / (0.57 * (name.length + 7))) }}>{`${name}’s ${facts.year}`}</div>
      <div style={{ display: "flex", flexGrow: 1, alignItems: "center", fontFamily: ROUND, fontSize: twoRowSize(title, 960, 150), lineHeight: 1 }}>{title}</div>
      <div style={{ display: "flex", position: "relative", width: 992, height: 430, background: "#0e1a2b", borderRadius: 40, overflow: "hidden" }}>
        <div style={{ display: "flex", position: "absolute", left: 0, top: -48, width: 992, height: 620 }}>
          {MountainPicture({ id: "poster", heights: facts.heights, week: facts.weeks.length - 1, whole: true, fill: true })}
        </div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 20, marginTop: 24 }}>
        {tiles.map(({ value, label }, i) => (
          <div key={label} style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: wide, height: 158, padding: "0 28px", background: TILES[i], borderRadius: 32 }}>
            <div style={{ display: "flex", fontFamily: ROUND, fontSize: 68, lineHeight: 1 }}>{value}</div>
            <div style={{ display: "flex", fontSize: 32, fontWeight: 600, marginTop: 6 }}>{label}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", fontSize: 30, fontWeight: 600, marginTop: 26 }}>Commit Climb</div>
    </div>
  );
}
