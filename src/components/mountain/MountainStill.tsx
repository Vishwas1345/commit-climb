import { useId } from "react";
import { buildTerrain, noise, ringPath, type Point } from "@/lib/terrain";
import { plantTrees, randomFrom } from "./groves";

type Props = { heights: number[]; week: number; className?: string; /** Fill the parent box. */ fill?: boolean };

const W = 1600;
const H = 1000;
/** Drawing units per world unit: across, away from the viewer, and up. */
const ACROSS = 62;
const AWAY = 33;
const UP = 56;
/** The lantern always stands here, so it stays in view when a phone crops the sides. */
const LANTERN = { x: 900, y: 430 };

const mix = (a: number[], b: number[], t: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(" ")})`;
const LOW = [44, 63, 90];
const HIGH = [178, 183, 186];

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
export function MountainStill({ heights, week, className, fill }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const terrain = buildTerrain(heights, { step: 0.36, cols: 200, tolerance: 0.03 });
  const stand = terrain.trailAt(week);
  const standY = terrain.surfaceAt(stand.x, stand.z);
  const project = (p: Point, y: number) => ({
    x: LANTERN.x + (p.x - stand.x) * ACROSS,
    y: LANTERN.y + (p.z - stand.z) * AWAY - (y - standY) * UP,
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
      if ((terrain.surfaceAt(p.x, p.z + near) - y) * UP > near * AWAY + 6) return false;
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

  const trees = plantTrees(terrain, 260)
    .map((tree) => ({ ...tree, at: project(tree, tree.y) }))
    .filter(({ at, x, y, z }) => at.x > -40 && at.x < W + 40 && at.y > 0 && at.y < H + 60 && seen({ x, z }, y))
    .sort((a, b) => a.z - b.z);
  const pine = (side: number) =>
    trees
      .map(({ at, size, tall }) => {
        const w = size * 14;
        const h = tall * 15;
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

  const thickness = 0.36 * UP;
  return (
    <svg className={className} style={fill ? { width: "100%", height: "100%", display: "block" } : undefined} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#08111d" />
          <stop offset=".55" stopColor="#16263b" />
        </linearGradient>
        <radialGradient id={`${id}glow`} gradientUnits="userSpaceOnUse" cx={LANTERN.x} cy={LANTERN.y - 20} r="330">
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
          <stop offset="0" stopColor="#0e1a2b" stopOpacity="0" />
          <stop offset="1" stopColor="#0a1422" stopOpacity=".85" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${id}sky)`} />
      {stars.map((star, i) => (
        <circle key={i} cx={star.x.toFixed(0)} cy={star.y.toFixed(0)} r={star.r.toFixed(1)} fill="#e9e1d0" opacity=".6" />
      ))}
      {[430, 320, 212].map((r, i) => (
        <g key={r}>
          <circle cx="1121" cy="176" r={r + 5} fill="#050b14" opacity=".22" />
          <circle cx="1130" cy="170" r={r} fill={["#17273e", "#1c2e48", "#233753"][i]} />
        </g>
      ))}
      <circle cx="1130" cy="170" r="62" fill="#dcd8cc" />
      <path d={ridge(3, 380, 120, week * 6)} fill="#28405d" stroke="#3a5472" />
      <path d={ridge(8, 450, 130, week * 12)} fill="#1c3049" stroke="#2c4561" />
      {sheets.map((sheet, i) => {
        const t = i / Math.max(1, sheets.length - 1);
        const shape = `${id}s${i}`;
        return (
          <g key={sheet.index} fillRule="evenodd">
            <defs>
              <path id={shape} d={sheet.d} />
            </defs>
            <use href={`#${shape}`} transform={`translate(-9 ${thickness + 9})`} fill="#050b14" opacity=".34" />
            <use href={`#${shape}`} transform={`translate(0 ${thickness})`} fill={mix([20, 32, 49], [84, 96, 110], t)} />
            <use href={`#${shape}`} transform="translate(0 2.5)" fill={mix([92, 110, 131], [233, 225, 208], t)} />
            <use href={`#${shape}`} fill={mix(LOW, HIGH, t)} />
          </g>
        );
      })}
      <path d={pine(-1)} fill="#2c4059" />
      <path d={pine(1)} fill="#52688a" />
      <path d={line(trail)} fill="none" stroke="#e9e1d0" strokeOpacity=".3" strokeWidth="2.5" strokeDasharray="9 8" />
      <circle cx={LANTERN.x} cy={LANTERN.y - 20} r="330" fill={`url(#${id}glow)`} style={{ mixBlendMode: "screen" }} />
      <path d={line(trail.filter((p) => p.at <= week))} fill="none" stroke="#ffb454" strokeWidth="3" strokeDasharray="9 8" />
      {/* The climber and the lantern on its staff. */}
      <g transform={`translate(${LANTERN.x - 16} ${LANTERN.y + 2})`}>
        <path d="M-9 0L1-27L11 0Z" fill="#22334a" />
        <path d="M1-27L11 0H3Z" fill="#c98f55" />
        <path d="M-6-22L1-37L8-22Z" fill="#33475f" />
        <path d="M-9-22h7v11h-7z" fill="#1a2940" />
        <path d="M7 0L20-43" stroke="#140f0c" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M15-40h10l3 5v13l-3 5h-10l-3-5v-13z" fill="#ffe2ac" />
        <path d="M12.5-34.500h15M12.5-23h15" stroke="#d98b3a" />
        <path d="M14-42.500h12v3h-12zM15-17.500h10v2.500h-10z" fill="#2a1c12" />
      </g>
      <rect y="560" width={W} height="440" fill={`url(#${id}fog)`} />
      <rect width={W} height={H} filter={`url(#${id}grain)`} opacity=".1" />
    </svg>
  );
}
