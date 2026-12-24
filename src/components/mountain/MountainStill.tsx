import { useId } from "react";
import { buildTerrain, noise, ringPath, type Point } from "@/lib/terrain";
import { plantTrees, randomFrom } from "./groves";

type Props = { heights: number[]; week: number; className?: string; /** Fill the parent box. */ fill?: boolean };
type PictureProps = Props & { id: string; /** The whole climb at sunrise, seen from far away. */ whole?: boolean };

const W = 1600;
const H = 1000;
/** Drawing units per world unit: across, away from the viewer, and up. And where the climber stands. */
const CLOSE = { across: 62, away: 33, up: 56, x: 900, y: 430, sheet: 0.36, person: 1.9 };
const WHOLE = { across: 25, away: 11, up: 30, x: 1390, y: 330, sheet: 0.4, person: 1.75 };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: number[], b: number[], t: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(" ")})`;
/** Reads a colour from a scale of [position, colour] steps. */
function tone(scale: [number, string][], at: number, towards = "#000000", amount = 0) {
  const k = Math.max(1, scale.findIndex(([edge]) => edge >= at) === -1 ? scale.length - 1 : scale.findIndex(([edge]) => edge >= at));
  const [[from, a], [to, b]] = [scale[k - 1], scale[k]];
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  const [x, y, z] = [rgb(a), rgb(b), rgb(towards)];
  return mix(x.map((v, i) => v + (y[i] - v) * t), z, amount);
}
/** Forest, rock, snow, like the 3D mountain. */
const LAND_COLORS: [number, string][] = [[0, "#24504c"], [2.6, "#3d6b66"], [4.4, "#4d5c86"], [6.6, "#7480ab"], [8.2, "#bdb9d2"], [15, "#f1e8e4"]];
const SKY_LOW: [number, string][] = [[0, "#1d4a4e"], [0.3, "#2f4480"], [0.55, "#4b4390"], [0.78, "#93628f"], [0.92, "#e58d84"], [1, "#ffc08d"]];
const SKY_HIGH: [number, string][] = [[0, "#0a1c28"], [0.3, "#141f42"], [0.55, "#1f1f4e"], [0.78, "#3c3c70"], [0.92, "#7a5f94"], [1, "#a678a0"]];

function ridge(seed: number, base: number, tall: number, shift: number) {
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 32) {
    const at = (x + shift) / 260;
    const y = base - tall * (1 - Math.abs(noise(at, seed, seed))) - tall * 0.3 * noise(at * 3.1, seed, seed + 1);
    d += `L${x} ${y.toFixed(0)}`;
  }
  return `${d}L${W} ${H}Z`;
}

/** The same mountain as the 3D scene, drawn as stacked sheets of cut paper. */
export function MountainStill(props: Props) {
  return <MountainPicture {...props} id={useId().replace(/[^a-zA-Z0-9]/g, "")} />;
}

/** Without hooks, so the poster and share image can draw it too. */
export function MountainPicture({ heights, week, className, fill, id, whole = false }: PictureProps) {
  const view = whole ? WHOLE : CLOSE;
  const terrain = buildTerrain(heights, { step: view.sheet, cols: 230, tolerance: 0.03 });
  const stand = terrain.trailAt(week);
  const standY = terrain.surfaceAt(stand.x, stand.z);
  const up = week / Math.max(1, terrain.weeks - 1);
  const dawn = Math.max(0, (up - 0.8) / 0.2);
  const low = tone(SKY_LOW, up);
  const project = (p: Point, y: number) => ({
    x: view.x + (p.x - stand.x) * view.across,
    y: view.y + (p.z - stand.z) * view.away - (y - standY) * view.up,
  });

  const sheets = terrain.sheets.map((sheet) => {
    const rings = sheet.pieces.flatMap((piece) => [piece.outline, ...piece.holes]);
    const draw = (y: number) =>
      rings
        .map((ring) => ring.map((p) => project(p, y)))
        .filter((ring) => ring.some((p) => p.x > -60 && p.x < W + 60 && p.y > -60 && p.y < H + 60))
        .map((ring) => ringPath(ring.map((p) => ({ x: p.x, z: p.y })), (p) => ({ x: p.x, y: p.z })))
        .join("");
    return { ...sheet, d: draw(sheet.top) };
  });

  /** False when land nearer to the viewer stands in front. */
  const seen = (p: Point, y: number) => {
    for (let near = 0.4; near < 12; near += 0.4) {
      if ((terrain.surfaceAt(p.x, p.z + near) - y) * view.up > near * view.away + 6) return false;
    }
    return true;
  };

  // The stitched trail, broken where the land in front hides it.
  const steps = Math.round((terrain.weeks - 1) * 5);
  const trail = Array.from({ length: steps + 1 }, (_, i) => {
    const at = i / 5;
    const p = terrain.trailAt(at);
    const y = terrain.surfaceAt(p.x, p.z);
    return { at, seen: seen(p, y), ...project(p, y) };
  });
  const line = (points: typeof trail) =>
    points
      .map((p, i) => (p.seen ? `${i && points[i - 1].seen ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}` : ""))
      .join("");

  const trees = plantTrees(terrain, whole ? 420 : 520)
    .map((tree) => ({ ...tree, at: project(tree, tree.y) }))
    .filter(({ at, x, y, z }) => at.x > -40 && at.x < W + 40 && at.y > 0 && at.y < H + 60 && seen({ x, z }, y))
    .sort((a, b) => a.z - b.z);
  const pine = (side: number) =>
    trees
      .map(({ at, size, tall }) => {
        const w = size * view.across * 0.23;
        const h = tall * view.up * 0.27;
        const x = at.x.toFixed(1);
        return [0, 1, 2]
          .map((k) => {
            const wide = (w * (1 - k * 0.24) * side).toFixed(1);
            const foot = at.y - 4 - k * h * 0.72;
            return `M${x} ${(foot - h * 1.25).toFixed(1)}l${wide} ${(h * 1.25).toFixed(1)}L${x} ${(foot + 2.5).toFixed(1)}Z`;
          })
          .join("");
      })
      .join("");

  const random = randomFrom(31);
  const stars = Array.from({ length: 60 }, () => ({ x: random() * W, y: random() * 330, r: 0.6 + random() ** 4 * 1.3 }));

  const thickness = view.sheet * view.up;
  const sun = { x: whole ? 1010 : 1130, y: whole ? 330 : 170 + 60 * (1 - dawn), r: whole ? 120 : 88 };
  return (
    <svg className={className} style={fill ? { width: "100%", height: "100%", display: "block" } : undefined} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tone(SKY_HIGH, up)} />
          <stop offset=".6" stopColor={low} />
        </linearGradient>
        <radialGradient id={`${id}glow`} gradientUnits="userSpaceOnUse" cx={view.x} cy={view.y - 20} r="330">
          <stop offset="0" stopColor="#ffc070" stopOpacity=".95" />
          <stop offset=".12" stopColor="#ffb055" stopOpacity=".62" />
          <stop offset=".35" stopColor="#dd873a" stopOpacity=".3" />
          <stop offset=".68" stopColor="#b8662a" stopOpacity=".09" />
          <stop offset="1" stopColor="#c8742f" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}grain`} x="0" y="0" width="1" height="1">
          <feTurbulence type="fractalNoise" baseFrequency=".55 .7" numOctaves="3" seed="4" />
          <feColorMatrix values="0 0 0 0 .8  0 0 0 0 .8  0 0 0 0 .8  .9 .9 0 0 -.62" />
        </filter>
        <linearGradient id={`${id}fog`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={low} stopOpacity="0" />
          <stop offset="1" stopColor={low} stopOpacity=".9" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      {stars.map((star, i) => (
        <circle key={i} cx={star.x.toFixed(0)} cy={star.y.toFixed(0)} r={star.r.toFixed(1)} fill="#e9e1d0" opacity={0.6 * (1 - dawn)} />
      ))}
      {/* The moon, or in the last weeks the sun, on its stack of paper discs. */}
      {[4.6, 3.4, 2.2].map((k, i) => (
        <circle key={k} cx={sun.x} cy={sun.y} r={sun.r * k} fill={dawn > 0 ? "#ffd9a0" : "#a9b8e0"} opacity={0.06 + i * 0.035 + dawn * 0.07} />
      ))}
      <circle cx={sun.x} cy={sun.y} r={sun.r} fill={dawn > 0 ? "#ffe9ae" : "#dcd8cc"} />
      <path d={ridge(3, whole ? 560 : 380, 120, week * 6)} fill={tone(SKY_LOW, up, "#3a2f66", 0.28)} />
      <path d={ridge(8, whole ? 650 : 450, 130, week * 12)} fill={tone(SKY_LOW, up, "#2c2556", 0.42)} />
      {sheets.map((sheet, i) => {
        const shape = `${id}s${i}`;
        return (
          <g key={sheet.index} fillRule="evenodd">
            <defs>
              <path id={shape} d={sheet.d} />
            </defs>
            <use href={`#${shape}`} transform={`translate(-9 ${thickness + 9})`} fill="#050b14" opacity=".34" />
            <use href={`#${shape}`} transform={`translate(0 ${thickness})`} fill={tone(LAND_COLORS, sheet.top, "#1a1f42", 0.48)} />
            <use href={`#${shape}`} transform="translate(0 2.5)" fill={tone(LAND_COLORS, sheet.top, "#fff3d6", 0.45)} />
            <use href={`#${shape}`} fill={tone(LAND_COLORS, sheet.top, "#ffb98a", dawn * 0.22)} />
          </g>
        );
      })}
      <path d={pine(-1)} fill="#1d4440" />
      <path d={pine(1)} fill="#3f7d70" />
      <path d={line(trail)} fill="none" stroke="#e9e1d0" strokeOpacity=".3" strokeWidth="2.5" strokeDasharray={whole ? undefined : "9 8"} />
      <circle cx={view.x} cy={view.y - 20} r="330" fill={`url(#${id}glow)`} style={{ mixBlendMode: "screen" }} />
      <path d={line(trail.filter((p) => p.at <= week))} fill="none" stroke={whole ? "#fff0b8" : "#ffb454"} strokeWidth={whole ? 6 : 3} strokeLinejoin="round" strokeDasharray={whole ? undefined : "9 8"} />
      {/* The climber with the lantern, and on the summit the flag. */}
      <g transform={`translate(${view.x} ${view.y + 3}) scale(${view.person})`}>
        {up > 0.99 && (
          <>
            <path d="M22 0V-62" stroke="#7a4a35" strokeWidth="2.6" />
            <path d="M22-62h34l-7 9 7 9H22z" fill="#ff8f73" />
          </>
        )}
        <path d="M-6-9v8M5-9v8" stroke="#38507a" strokeWidth="5" />
        <path d="M-8.500 0h7M2.500 0h7" stroke="#7a4a35" strokeWidth="4" strokeLinecap="round" />
        <path d="M-18-27h9v17h-9z" fill="#4e8f7c" />
        <path d="M-6-28H6L10-8H-10z" fill="#ff7f5f" />
        <path d="M-10.500-9h21v3h-21z" fill="#fff3d6" />
        <path d="M5-24l9 7" stroke="#ff7f5f" strokeWidth="5" strokeLinecap="round" />
        <circle cx="0" cy="-36" r="9.500" fill="#f6c79c" />
        <path d="M-10-37a10 10 0 0 1 20 0z" fill="#ffc24b" />
        <path d="M-10.500-39h21v3.200h-21z" fill="#fff3d6" />
        <circle cx="0" cy="-48" r="3.200" fill="#fff3d6" />
        <path d="M2-33.500v2M7-33.500v2" stroke="#17202e" strokeWidth="1.800" strokeLinecap="round" />
        <path d="M2.500-29.500q2 2 4 0" fill="none" stroke="#7a2f2a" strokeWidth="1.200" strokeLinecap="round" />
        <path d="M11-15h7l1.500 3v6l-1.500 3h-7l-1.500-3v-6z" fill="#ffe2ac" />
        <path d="M11-17h7v2h-7zM11-3h7v2h-7z" fill="#2a1c12" />
      </g>
      <rect y={whole ? 640 : 560} width={W} height={whole ? 360 : 440} fill={`url(#${id}fog)`} />
      {/* Too heavy for a picture that is drawn on the server. */}
      {!whole && <rect width={W} height={H} filter={`url(#${id}grain)`} opacity=".1" />}
    </svg>
  );
}
