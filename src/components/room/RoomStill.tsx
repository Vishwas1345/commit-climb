import type { SceneId } from "@/lib/types";
import { MOST_STARS, skyAt, step, type RoomContent } from "./content";

type Props = {
  content: RoomContent;
  /** Only these things are in the room. Leave out for all of them. */
  shown?: SceneId[];
  /** Looks closer at one thing. */
  focus?: SceneId;
  className?: string;
  /** For next/og: a fixed size, a part of the drawing, and no words, which it cannot draw. */
  sheet?: { width: number; height: number; box: [number, number, number, number] };
};

const C = {
  wall: "#3f777a", floor: "#c08152", plank: "#b0724a", wood: "#d99a62", woodDark: "#b97a4c", dark: "#22303f", cream: "#fff1d2",
  coral: "#ff8168", mint: "#74d3aa", sky: "#7cc0f0", lilac: "#bd9df0", sun: "#ffc24b", ink: "#0e1a2b", leaf: "#3d8a5c",
};

/** Middle of each thing in the drawing. */
const PLACE: Record<SceneId, [number, number]> = {
  hello: [240, 270], repo: [1030, 170], language: [1010, 420], mix: [250, 720], clock: [720, 220], words: [1190, 400], merge: [840, 520],
  lines: [1420, 780], bestie: [1250, 505], reviews: [1160, 520], opensource: [1395, 350], stars: [640, 90], fame: [1450, 170], busiest: [620, 480], title: [694, 660],
};

const star = (x: number, y: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const long = i % 2 ? r * 0.45 : r;
    return `${i ? "L" : "M"}${(x + Math.cos(a) * long).toFixed(1)} ${(y + Math.sin(a) * long).toFixed(1)}`;
  }).join("") + "Z";

/** The sign, for places that draw their own words on top. */
export const SIGN = { x: 1030, y: 170, width: 420, height: 100 };

/** The same room as the 3D one, seen flat from the front. */
export function RoomStill({ content, shown, focus, className, sheet }: Props) {
  const has = (id: SceneId) => !shown || shown.includes(id);
  const words = !sheet;
  const [top, low] = skyAt(has("clock") ? content.hour : 23);
  const messy = !!content.busiest && has("busiest");
  const storm = messy && focus === "busiest";
  const [x, y] = focus && focus !== "hello" && focus !== "title" ? PLACE[focus] : [860, 430];
  const wide = focus && focus !== "hello" && focus !== "title" ? 1000 : 1600;
  const box = sheet?.box ?? [x - wide * 0.58, y - wide * 0.625 * 0.32, wide, wide * 0.625];
  const text = (value: string, tx: number, ty: number, most: number, width: number, fill: string = C.ink) =>
    words && (
      <text x={tx} y={ty} fill={fill} textAnchor="middle" dominantBaseline="central" fontFamily="Fredoka, sans-serif" fontWeight={600} fontSize={Math.min(most, width / (0.58 * value.length))}>
        {value}
      </text>
    );
  const most = Math.max(content.mix?.commits ?? 0, content.mix?.pulls ?? 0, 1);
  const pile = content.lines ? step(content.lines, 200_000) : 0;

  return (
    <svg
      className={className}
      width={sheet?.width}
      height={sheet?.height}
      viewBox={box.map((n) => Math.round(n)).join(" ")}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect x={-1600} y={-1200} width={4800} height={1900} fill={C.wall} />
      <rect x={-1600} y={700} width={4800} height={1600} fill={C.floor} />
      {[760, 835, 930, 1050].map((line) => (
        <rect key={line} x={-1600} y={line} width={4800} height={5} fill={C.plank} />
      ))}
      <rect x={-1600} y={680} width={4800} height={22} fill={C.cream} />

      {/* Window */}
      <rect x={476} y={176} width={248} height={268} rx={16} fill={C.cream} />
      <rect x={492} y={192} width={216} height={118} fill={storm ? "#1c2633" : top} />
      <rect x={492} y={308} width={216} height={120} fill={storm ? "#2a3646" : low} />
      {!storm && <circle cx={650} cy={246} r={22} fill={C.cream} />}
      <path d="M492 428V376h36v-22h44v34h30v-46h48v30h26v-12h32v68Z" fill={C.ink} opacity={0.75} />
      {storm &&
        Array.from({ length: 26 }, (_, i) => {
          const rx = 500 + ((i * 71) % 200);
          const ry = 198 + ((i * 47) % 196);
          return <path key={i} d={`M${rx} ${ry}l-7 26`} stroke="#c9d8e8" strokeWidth={3} opacity={0.6} />;
        })}
      <rect x={596} y={192} width={8} height={236} fill={C.cream} />
      <rect x={492} y={300} width={216} height={8} fill={C.cream} />
      <rect x={460} y={440} width={280} height={18} rx={8} fill={C.cream} />

      {/* Year board */}
      <rect x={90} y={180} width={310} height={178} rx={14} fill={C.dark} />
      {text(String(content.year), 140, 212, 30, 90, C.cream)}
      {content.heights.slice(0, 52).map((height, i) => (
        <rect
          key={i}
          x={108 + (i % 13) * 21.4}
          y={236 + Math.floor(i / 13) * 27}
          width={16}
          height={21}
          rx={4}
          fill={height <= 0 ? "#33465a" : ["#2f6d58", "#3f9a75", "#58c795", "#9df5c4"][Math.min(3, Math.floor(height * 4))]}
        />
      ))}

      {/* Lamp */}
      <circle cx={760} cy={440} r={170} fill="#ffb765" opacity={0.12} />
      <circle cx={760} cy={440} r={95} fill="#ffb765" opacity={0.18} />
      <rect x={756} y={440} width={8} height={330} fill={C.dark} />
      <rect x={722} y={764} width={76} height={14} rx={7} fill={C.dark} />
      <path d="M736 400h48l24 66h-96Z" fill="#ffd79a" />

      {/* Shelf */}
      <rect x={1330} y={420} width={250} height={16} rx={6} fill={C.wood} />
      <rect x={1360} y={436} width={12} height={30} fill={C.woodDark} />
      <rect x={1538} y={436} width={12} height={30} fill={C.woodDark} />

      {/* Rug, beanbag and cat */}
      <ellipse cx={900} cy={885} rx={330} ry={62} fill={C.cream} />
      <ellipse cx={900} cy={885} rx={275} ry={48} fill={C.coral} />
      <ellipse cx={900} cy={885} rx={200} ry={33} fill={C.cream} />
      <path d="M430 800c-14-90 44-150 112-150s126 60 112 150c-20 22-204 22-224 0Z" fill={C.lilac} />
      <path d="M470 672c10-48 58-60 98-52 30 6 46 26 46 52Z" fill="#f0a050" />
      <path d="M560 612l4-26 16 14h20l16-14 4 26c8 28-8 46-30 46s-38-18-30-46Z" fill="#f0a050" />
      <path d="M578 624h10m12 0h10" stroke={C.ink} strokeWidth={4} />
      <path d="M474 668c-28 2-34-26-16-38" stroke="#f0a050" strokeWidth={14} strokeLinecap="round" fill="none" />

      {/* Desk */}
      <rect x={790} y={578} width={14} height={200} fill={C.cream} />
      <rect x={1296} y={578} width={14} height={200} fill={C.cream} />
      <rect x={1140} y={578} width={150} height={120} rx={8} fill={C.cream} />
      <rect x={1152} y={590} width={126} height={44} rx={6} fill={C.sun} />
      <rect x={1152} y={642} width={126} height={44} rx={6} fill={C.sun} />
      <rect x={770} y={560} width={560} height={22} rx={8} fill={C.wood} />
      <rect x={998} y={500} width={24} height={56} fill={C.dark} />
      <rect x={960} y={550} width={100} height={11} rx={5} fill={C.dark} />
      <rect x={890} y={332} width={240} height={176} rx={14} fill={C.dark} />
      <rect x={902} y={344} width={216} height={152} rx={6} fill="#13263a" />

      {content.language && has("language") && (
        <g>
          {[0, 1, 2, 3, 4, 5, 6].map((row) => (
            <g key={row}>
              <rect x={914 + [0, 12, 24, 24, 12, 12, 0][row]} y={358 + row * 19} width={36 + ((row * 31) % 44)} height={8} rx={4} fill={[C.lilac, C.sky, C.mint, C.coral][row % 4]} opacity={0.75} />
              <rect x={1006 + ((row * 17) % 24)} y={358 + row * 19} width={34 + ((row * 23) % 40)} height={8} rx={4} fill={[C.cream, C.mint, C.sky][row % 3]} opacity={0.75} />
            </g>
          ))}
          {words && <rect x={924} y={392} width={172} height={50} rx={16} fill={C.sun} />}
          {text(content.language, 1010, 418, 32, 155)}
        </g>
      )}

      {content.repo && has("repo") && (
        <g>
          <rect x={SIGN.x - 220} y={SIGN.y - 60} width={440} height={120} rx={60} fill="#ff8a3c" opacity={0.16} />
          <rect x={SIGN.x - 205} y={SIGN.y - 46} width={410} height={92} rx={46} fill={C.dark} stroke="#ff8a3c" strokeWidth={7} />
          {text(content.repo, SIGN.x, SIGN.y + 2, 52, 360, "#fff6dc")}
        </g>
      )}

      {content.hour !== undefined && has("clock") && (
        <g>
          <circle cx={768} cy={112} r={50} fill={C.sun} />
          <circle cx={768} cy={112} r={40} fill="#ffffff" />
          <path
            d={`M768 112L${768 + Math.sin((content.hour / 6) * Math.PI) * 22} ${112 - Math.cos((content.hour / 6) * Math.PI) * 22}M768 112V82`}
            stroke={C.ink}
            strokeWidth={6}
            strokeLinecap="round"
          />
        </g>
      )}

      {content.note && has("words") && (
        <g>
          <path d="M1108 372l92-10 9 92-92 10Z" fill="#ffe27a" />
          {!words && <path d="M1126 396l56-6M1128 414l60-7M1130 432l36-4" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />}
          {text(content.note.length > 14 ? `${content.note.slice(0, 12)}…` : content.note, 1158, 414, 26, 78)}
        </g>
      )}

      {content.merge && has("merge") && (
        <g>
          <rect x={842} y={472} width={12} height={16} fill={C.dark} />
          <circle cx={848} cy={522} r={39} fill={C.coral} />
          <circle cx={848} cy={522} r={30} fill="#ffffff" />
          {words ? text(content.merge, 848, 524, 26, 48) : <path d="M848 522V500M848 522l14 8" stroke={C.ink} strokeWidth={5} strokeLinecap="round" />}
        </g>
      )}

      {!!content.reviews && has("reviews") && (
        <g>
          <path d="M1078 556c-8-30 14-40 34-34 10 2 22-2 30-14 10 34-6 52-30 52Z" fill={C.sun} />
          <circle cx={1086} cy={512} r={19} fill={C.sun} />
          <path d="M1070 512l-16 5 16 6Z" fill={C.coral} />
          <circle cx={1080} cy={509} r={8} fill="none" stroke={C.ink} strokeWidth={3} />
          <circle cx={1080} cy={509} r={2.5} fill={C.ink} />
        </g>
      )}

      {content.bestie && has("bestie") && (
        <g>
          <rect x={1214} y={466} width={84} height={94} rx={8} fill={C.sun} />
          <rect x={1224} y={476} width={64} height={64} rx={4} fill={C.mint} />
          <circle cx={1256} cy={500} r={13} fill={C.ink} />
          <path d="M1232 540c0-34 48-34 48 0Z" fill={C.ink} />
        </g>
      )}

      {!!content.opensource && has("opensource") && (
        <g>
          <rect x={1370} y={410} width={50} height={10} rx={5} fill={C.dark} />
          <rect x={1391} y={394} width={8} height={18} fill={C.dark} />
          <circle cx={1395} cy={360} r={36} fill="#4d9fe0" />
          <path d="M1368 344c12-16 30-12 32 0s-18 8-20 20-14-6-12-20ZM1402 366c12-8 24 0 20 10s-14 14-20 6-6-12 0-16Z" fill={C.mint} />
        </g>
      )}

      {!!content.fame && has("fame") && (
        <g>
          <rect x={1382} y={108} width={136} height={156} rx={10} fill={C.dark} />
          <rect x={1394} y={120} width={112} height={132} rx={4} fill={C.sun} />
          <path d={star(1450, 166, 36)} fill={C.ink} />
          {text(content.fame >= 10_000 ? `${Math.round(content.fame / 1000)}k` : content.fame.toLocaleString("en-US"), 1450, 228, 32, 96)}
        </g>
      )}

      {!!content.stars && has("stars") && (
        <g>
          {Array.from({ length: Math.min(MOST_STARS, content.stars) }, (_, i) => {
            const sx = 90 + ((i * 0.618) % 1) * 640;
            const sy = 36 + ((i * 0.27) % 1) * 100;
            return (
              <g key={i}>
                <path d={`M${sx.toFixed(0)} -900V${sy.toFixed(0)}`} stroke={C.cream} strokeWidth={2} opacity={0.35} />
                <path d={star(sx, sy, 20)} fill={C.sun} />
              </g>
            );
          })}
        </g>
      )}

      {content.mix && has("mix") && (
        <g>
          {([[content.mix.commits, C.coral, "commits", 130], [content.mix.pulls, C.sky, "PRs", 280]] as const).map(([value, color, name, left]) => {
            const count = value ? Math.max(1, Math.round((value / most) * 7)) : 0;
            return (
              <g key={name}>
                {Array.from({ length: count }, (_, i) => (
                  <rect key={i} x={left + Math.sin(i * 2.3) * 4} y={800 - i * 36} width={86} height={34} rx={8} fill={i % 2 ? C.cream : color} />
                ))}
                {count > 0 && text(name, left + 43, 780 - count * 36 + 36, 28, 96, C.cream)}
              </g>
            );
          })}
        </g>
      )}

      {pile > 0 && has("lines") && (
        <g>
          {Array.from({ length: 1 + Math.round(pile * 4) }, (_, p) =>
            Array.from({ length: Math.max(3, Math.round((4 + pile * 12) * (1 - p * 0.17))) }, (_, i) => (
              <rect key={`${p}-${i}`} x={[1390, 1480, 1300, 1440, 1350][p] + Math.sin(i * 1.9 + p) * 4} y={[800, 830, 840, 866, 876][p] - i * 9} width={84} height={8} fill={i % 6 === 5 ? C.sky : i % 2 ? "#ffffff" : "#e2d9c6"} />
            )),
          )}
        </g>
      )}

      {messy && (
        <g>
          {[0, 1, 2].map((i) => (
            <rect key={i} x={828 + i * 5} y={858 - i * 17} width={140} height={16} rx={3} fill={i % 2 ? "#e3b07c" : "#f0c493"} />
          ))}
          <ellipse cx={904} cy={820} rx={54} ry={8} fill={C.sun} />
          {[[1010, 850, C.mint], [730, 866, C.coral], [1060, 880, C.sky]].map(([mx, my, color]) => (
            <g key={String(mx)}>
              <rect x={Number(mx)} y={Number(my)} width={32} height={34} rx={6} fill={String(color)} />
              <circle cx={Number(mx) + 36} cy={Number(my) + 16} r={9} fill="none" stroke={String(color)} strokeWidth={6} />
            </g>
          ))}
        </g>
      )}

      {/* Plant */}
      <path d="M1350 640c-40-30-46-80-34-110 26 20 38 56 38 84 0-50 14-86 44-104 10 44-6 96-36 126Z" fill={C.leaf} />
      <path d="M1322 640h70l-10 66h-50Z" fill={C.cream} />

      {content.title && has("title") && (
        <g transform="translate(0 -24)">
          {/* The champion */}
          <path d="M664 760h24v96h-24ZM700 760h24v96h-24Z" fill="#2f4a6d" />
          <path d="M650 852h38v18h-46c0-10 2-16 8-18ZM700 852h38c6 2 8 8 8 18h-46Z" fill="#ffffff" />
          <path d="M660 680C628 660 618 634 652 588M728 680C760 660 770 634 736 588" fill="none" stroke="#ff8168" strokeWidth={24} strokeLinecap="round" strokeLinejoin="round" />
          <rect x={650} y={664} width={88} height={106} rx={30} fill="#ff8168" />
          <circle cx={694} cy={712} r={21} fill="#ffffff" />
          <circle cx={694} cy={712} r={17} fill={C.sun} />
          <path d={star(694, 712, 12)} fill={C.ink} />
          <circle cx={694} cy={628} r={40} fill="#c98a5e" />
          <path d="M654 626c-6-52 86-52 80 0-10-20-24-24-40-22s-30 2-40 22Z" fill="#2b2130" />
          <path d="M652 622c0-58 84-58 84 0" fill="none" stroke="#ffffff" strokeWidth={6} />
          <rect x={644} y={614} width={15} height={28} rx={7} fill={C.mint} />
          <rect x={729} y={614} width={15} height={28} rx={7} fill={C.mint} />
          <circle cx={680} cy={630} r={4.5} fill={C.ink} />
          <circle cx={708} cy={630} r={4.5} fill={C.ink} />
          <path d="M682 642h24c-2 16-22 16-24 0Z" fill="#7a2632" />
          <circle cx={694} cy={520} r={80} fill={C.sun} opacity={0.2} />
          <path d="M666 478h56c0 44-8 62-24 66v18h16v22h-40v-22h16v-18c-16-4-24-22-24-66Z" fill={C.sun} />
          <path d="M666 488c-24-4-24 34 4 34M722 488c24-4 24 34-4 34" fill="none" stroke={C.sun} strokeWidth={7} />
          <path d={star(694, 506, 14)} fill={C.ink} />
          <circle cx={654} cy={582} r={13} fill="#c98a5e" />
          <circle cx={734} cy={582} r={13} fill="#c98a5e" />
        </g>
      )}
    </svg>
  );
}
