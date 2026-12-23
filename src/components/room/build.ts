// Builds the room once and moves it. No React in here, so nothing re-renders per frame.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { SceneId } from "@/lib/types";
import { createChampion } from "./champion";
import { daylight, MOST_STARS, skyAt, step, type RoomContent } from "./content";
import { fit, font, neon, picture, wrapText } from "./labels";
import { place, poseAt } from "./shots";

type Options = { stops: SceneId[]; small: boolean; /** Everything is there from the start. */ full: boolean };
type Item = { id: SceneId; group: THREE.Group; size: number; speed: number; shown: boolean };

const C = {
  wall: "#3f777a", side: "#356a70", floor: "#c08152", board: "#a86c42", wood: "#d99a62", dark: "#22303f", cream: "#fff1d2",
  coral: "#ff8168", mint: "#74d3aa", sky: "#7cc0f0", lilac: "#bd9df0", sun: "#ffc24b", gold: "#f7b32b", leaf: "#4fa36d", cat: "#f0a050",
};
const INK = "#0e1a2b";

export function createRoom(content: RoomContent, { stops, small, full }: Options) {
  const root = new THREE.Group();
  const trash = new Set<{ dispose: () => void }>();
  const keep = <T extends { dispose: () => void }>(thing: T) => (trash.add(thing), thing);
  const paints = new Map<string, THREE.MeshStandardMaterial>();
  const paint = (color: string, more: THREE.MeshStandardMaterialParameters = {}) => {
    const key = color + JSON.stringify(more);
    if (!paints.has(key)) paints.set(key, keep(new THREE.MeshStandardMaterial({ color, roughness: 0.78, ...more })));
    return paints.get(key)!;
  };
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material | string, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(keep(geometry), typeof material === "string" ? paint(material) : material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, round = 0.05) =>
    new RoundedBoxGeometry(w, h, d, small ? 2 : 3, Math.min(round, w / 2.01, h / 2.01, d / 2.01));
  const ball = (r: number) => new THREE.SphereGeometry(r, small ? 20 : 32, small ? 14 : 22);
  const tube = (top: number, bottom: number, h: number, sides = 28) => new THREE.CylinderGeometry(top, bottom, h, sides);
  /** A flat picture that shines by itself. */
  const sheet = (texture: THREE.Texture, w: number, h: number, parent: THREE.Object3D, x = 0, y = 0, z = 0, lit = false, round = false) => {
    // Clear parts must not hide what hangs behind them.
    const more = { map: keep(texture), transparent: true, depthWrite: false };
    const material = keep(lit ? new THREE.MeshBasicMaterial({ ...more, toneMapped: false }) : new THREE.MeshStandardMaterial({ ...more, roughness: 0.9 }));
    const mesh = new THREE.Mesh(keep(round ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h)), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  /** Swaps in a GitHub profile picture once it has arrived. */
  const loadAvatar = (url: string | undefined, onto: THREE.Mesh) => {
    if (!url?.startsWith("https://avatars.githubusercontent.com/")) return;
    new THREE.TextureLoader().setCrossOrigin("anonymous").load(url, (texture) => {
      if (gone) return texture.dispose();
      texture.colorSpace = THREE.SRGBColorSpace;
      (onto.material as THREE.MeshStandardMaterial).map = keep(texture);
    });
  };

  let gone = false;
  const items: Item[] = [];
  /** A thing that jumps into the room when its card comes up. */
  const item = (id: SceneId, x: number, y: number, z: number, turn = 0) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = turn;
    root.add(group);
    items.push({ id, group, size: 0, speed: 0, shown: false });
    return group;
  };

  /* ---------- light ---------- */
  const key = new THREE.DirectionalLight("#ffe3c0", 1.9);
  key.position.set(5, 8, 7);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(small ? 1024 : 2048);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -6, near: 1, far: 24 });
  const soft = new THREE.HemisphereLight("#a9c4e8", "#7a5038", 1.15);
  const lampLight = new THREE.PointLight("#ffb765", 7, 7, 1.7);
  lampLight.position.set(-1.05, 2.35, -2.1);
  const signLight = new THREE.PointLight("#ff9d5c", 0, 5, 1.6);
  signLight.position.set(1.3, 3.4, -2.2);
  const windowLight = new THREE.PointLight("#ffffff", 0, 7, 1.5);
  windowLight.position.set(-2.3, 2.6, -2.1);
  root.add(key, key.target, soft, lampLight, signLight, windowLight);

  /* ---------- the room itself ---------- */
  add(box(8.4, 0.3, 6.4, 0.08), C.board, root, -0.1, -0.16, 0);
  for (let i = 0; i < 10; i++) add(box(7.96, 0.06, 0.57, 0.02), i % 2 ? C.floor : "#b97a4c", root, 0.02, 0.0, -2.7 + i * 0.6);
  // The back wall is four pieces around the window.
  const WIN = { x: -2.3, y: 2.6, w: 1.9, h: 1.8 };
  const HIGH = 4.5;
  const left = WIN.x - WIN.w / 2;
  const right = WIN.x + WIN.w / 2;
  const wall = (x0: number, x1: number, y0: number, y1: number) =>
    add(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.2), C.wall, root, (x0 + x1) / 2, (y0 + y1) / 2, -3.1);
  wall(-4.2, left, 0, HIGH);
  wall(right, 4.1, 0, HIGH);
  wall(left, right, 0, WIN.y - WIN.h / 2);
  wall(left, right, WIN.y + WIN.h / 2, HIGH);
  add(new THREE.BoxGeometry(0.2, HIGH, 6.2), C.side, root, -4.1, HIGH / 2, 0);
  add(box(8.0, 0.2, 0.06, 0.02), C.cream, root, 0.05, 0.13, -2.97);
  add(box(0.06, 0.2, 6.0, 0.02), C.cream, root, -3.97, 0.13, 0);

  /* ---------- window ---------- */
  const [skyTop, skyLow] = skyAt(content.hour);
  const [nightTop, nightLow] = skyAt(23);
  const day = daylight(content.hour ?? 23);
  const outside = {
    uTop: { value: new THREE.Color(nightTop) }, uLow: { value: new THREE.Color(nightLow) }, uDay: { value: 0 },
    uStorm: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 },
  };
  const view = add(
    new THREE.PlaneGeometry(WIN.w + 0.6, WIN.h + 0.6),
    keep(new THREE.ShaderMaterial({
      uniforms: outside,
      vertexShader: `varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uTop, uLow; uniform float uDay, uStorm, uFlash, uTime; varying vec2 v;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 c = mix(uLow, uTop, smoothstep(0.15, 0.95, v.y));
        vec2 cell = floor(v * 26.0);
        float star = step(0.93, hash(cell)) * smoothstep(0.16, 0.02, length(fract(v * 26.0) - 0.5));
        c += star * (1.0 - uDay) * (1.0 - uStorm);
        float disc = 1.0 - smoothstep(0.075, 0.08, length(v - vec2(0.68, 0.72)));
        c = mix(c, mix(vec3(0.95, 0.93, 0.8), vec3(1.0, 0.86, 0.4), uDay), disc * (1.0 - uStorm));
        c = mix(c, vec3(0.10, 0.13, 0.19) + 0.08 * v.y, uStorm * 0.9);
        // Houses across the street, some with the light on.
        float x = v.x * 9.0; float house = floor(x);
        float roof = 0.2 + 0.17 * hash(vec2(house, 3.0));
        if (v.y < roof) {
          vec2 w = vec2(fract(x) * 3.0, v.y * 24.0);
          vec2 f = fract(w);
          float pane = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.75);
          float on = step(0.6, hash(floor(w) + house * 7.0));
          c = mix(vec3(0.05, 0.08, 0.15), uLow * 0.45, uDay) + pane * on * vec3(0.95, 0.62, 0.22) * (1.0 - 0.8 * uDay);
        }
        vec2 r = vec2(v.x * 46.0 + v.y * 5.0, v.y * 5.0 + uTime * 5.5 + hash(vec2(floor(v.x * 46.0 + v.y * 5.0), 1.0)) * 9.0);
        float drop = step(0.62, hash(floor(r))) * step(abs(fract(r.x) - 0.5), 0.09) * step(fract(r.y), 0.55);
        c += drop * uStorm * 0.32;
        c += uFlash * vec3(0.75, 0.8, 1.0);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    })),
    root, WIN.x, WIN.y, -3.24,
  );
  view.castShadow = view.receiveShadow = false;
  for (const x of [left, right]) add(box(0.13, WIN.h + 0.26, 0.3, 0.04), C.cream, root, x, WIN.y, -3.02);
  for (const y of [WIN.y - WIN.h / 2, WIN.y + WIN.h / 2]) add(box(WIN.w + 0.26, 0.13, 0.3, 0.04), C.cream, root, WIN.x, y, -3.02);
  add(box(0.06, WIN.h, 0.08, 0.02), C.cream, root, WIN.x, WIN.y, -3.08);
  add(box(WIN.w, 0.06, 0.08, 0.02), C.cream, root, WIN.x, WIN.y + 0.1, -3.08);
  add(box(WIN.w + 0.4, 0.09, 0.42, 0.04), C.cream, root, WIN.x, WIN.y - WIN.h / 2 - 0.08, -2.92);

  /* ---------- furniture that is always there ---------- */
  const TOP = 1.38;
  add(box(4.1, 0.13, 1.4, 0.05), C.wood, root, 1.35, TOP - 0.065, -2.22);
  for (const x of [-0.55, 3.25]) for (const z of [-2.75, -1.68]) add(box(0.13, TOP - 0.1, 0.13, 0.03), C.cream, root, x, TOP / 2 - 0.05, z);
  add(box(0.95, 0.72, 1.15, 0.05), C.cream, root, 2.65, 0.92, -2.2);
  for (const y of [1.08, 0.74]) {
    add(box(0.86, 0.29, 0.05, 0.03), C.sun, root, 2.65, y, -1.62);
    add(ball(0.04), C.dark, root, 2.65, y, -1.57);
  }
  // Monitor
  add(box(2.02, 1.2, 0.12, 0.07), C.dark, root, 1.3, 2.28, -2.52);
  add(tube(0.07, 0.09, 0.4), C.dark, root, 1.3, 1.6, -2.56);
  add(box(0.75, 0.05, 0.42, 0.02), C.dark, root, 1.3, TOP + 0.025, -2.5);
  add(box(1.2, 0.07, 0.4, 0.03), C.cream, root, 1.22, TOP + 0.04, -1.83);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 9; k++) {
    add(box(0.095, 0.05, 0.085, 0.015), r === 1 && k === 8 ? C.coral : k % 5 === 2 ? C.sky : "#ffffff", root, 0.74 + k * 0.12, TOP + 0.09, -1.94 + r * 0.115);
  }
  add(box(0.17, 0.08, 0.25, 0.04), C.coral, root, 2.0, TOP + 0.04, -1.72);
  // Chair
  const chair = new THREE.Group();
  chair.position.set(1.75, 0.03, -0.55);
  chair.rotation.y = 0.5;
  root.add(chair);
  add(box(0.86, 0.17, 0.82, 0.08), C.coral, chair, 0, 0.76, 0);
  add(box(0.82, 0.62, 0.15, 0.07), C.coral, chair, 0, 1.2, 0.42);
  add(tube(0.05, 0.05, 0.6), C.dark, chair, 0, 0.42, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = add(box(0.42, 0.06, 0.09, 0.03), C.dark, chair, Math.cos(a) * 0.21, 0.13, Math.sin(a) * 0.21);
    leg.rotation.y = -a;
    add(ball(0.06), C.dark, chair, Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42);
  }
  // Rug
  [[1.75, C.cream], [1.5, C.coral], [1.12, C.cream], [0.76, C.sun]].forEach(([r, color], i) => {
    add(tube(r as number, r as number, 0.03, 56), color as string, root, 0.05, 0.045 + i * 0.006, 1.05).castShadow = false;
  });
  // Lamp
  add(tube(0.3, 0.33, 0.07), C.dark, root, -1.05, 0.06, -2.5);
  add(tube(0.03, 0.03, 2.1), C.dark, root, -1.05, 1.1, -2.5);
  const shade = keep(new THREE.MeshStandardMaterial({ color: "#ffd9a0", emissive: "#ff9d3c", emissiveIntensity: 0.95, side: THREE.DoubleSide }));
  add(new THREE.CylinderGeometry(0.22, 0.38, 0.46, 32, 1, true), shade, root, -1.05, 2.25, -2.5).castShadow = false;
  // Plant
  add(tube(0.3, 0.22, 0.46), C.cream, root, 3.5, 0.26, -0.75);
  for (let i = 0; i < 9; i++) {
    const leaf = add(ball(0.2), i % 2 ? C.leaf : "#3d8a5c", root, 3.5, 0.5, -0.75);
    leaf.geometry.translate(0, 0.2, 0);
    leaf.scale.set(0.55, 2.2 + (i % 3) * 0.5, 0.25);
    leaf.rotation.set(0, i * 2.4, 0.25 + (i % 4) * 0.17, "YXZ");
  }
  // Shelf on the side wall
  add(box(0.62, 0.09, 2.2, 0.03), C.wood, root, -3.68, 2.06, -1.55);
  for (const z of [-2.35, -0.75]) add(box(0.4, 0.3, 0.07, 0.03), C.cream, root, -3.8, 1.88, z);
  // Beanbag with a cat on it
  const bag = add(ball(0.78), C.lilac, root, -2.75, 0.4, -1.65);
  bag.scale.set(1.05, 0.62, 1);
  const cat = new THREE.Group();
  cat.position.set(-2.72, 0.83, -1.55);
  cat.rotation.y = 0.75;
  root.add(cat);
  const belly = add(ball(0.33), C.cat, cat, 0, 0.13, 0);
  belly.scale.set(1.3, 0.72, 0.95);
  add(ball(0.21), C.cat, cat, 0.36, 0.27, 0.1).scale.set(1, 0.9, 0.95);
  for (const z of [-0.02, 0.21]) {
    add(new THREE.ConeGeometry(0.075, 0.15, 4), C.cat, cat, 0.36, 0.47, z);
    add(box(0.012, 0.012, 0.07, 0.005), INK, cat, 0.558, 0.28, z + (z > 0 ? -0.04 : 0.04));
  }
  add(ball(0.025), C.coral, cat, 0.565, 0.23, 0.1);
  for (let i = 0; i < 3; i++) {
    const stripe = add(new THREE.TorusGeometry(0.245, 0.022, 8, 20, Math.PI * 0.8), "#cc7430", cat, -0.22 + i * 0.15, 0.13, 0);
    stripe.rotation.set(0, Math.PI / 2, 0);
    stripe.rotation.x = 0.3;
  }
  const tail = new THREE.Group();
  tail.position.set(-0.36, 0.08, 0.12);
  cat.add(tail);
  const curl = add(new THREE.TorusGeometry(0.22, 0.052, 10, 22, Math.PI * 1.1), C.cat, tail, 0, 0, 0.16);
  curl.rotation.set(Math.PI / 2, 0, Math.PI * 0.6);

  /* ---------- the year board, there from the first card ---------- */
  const board = item("hello", -3.95, 3.05, 1.15, Math.PI / 2);
  add(box(2.5, 1.35, 0.1, 0.06), C.dark, board);
  sheet(
    picture(1000, 540, (pen, w) => {
      pen.fillStyle = "#fff1d2";
      pen.font = font(76);
      pen.fillText(String(content.year), 40, 90);
      const cols = 13;
      const gap = 14;
      const cell = (w - 80 - gap * (cols - 1)) / cols;
      content.heights.slice(0, 52).forEach((height, i) => {
        pen.fillStyle = height <= 0 ? "#33465a" : ["#2f6d58", "#3f9a75", "#58c795", "#9df5c4"][Math.min(3, Math.floor(height * 4))];
        pen.beginPath();
        pen.roundRect(40 + (i % cols) * (cell + gap), 140 + Math.floor(i / cols) * (cell + gap + 22), cell, cell + 20, 12);
        pen.fill();
      });
    }),
    2.4, 1.28, board, 0, 0, 0.06, true,
  );

  /* ---------- one thing per card ---------- */
  let sign: THREE.Mesh | null = null;
  if (content.repo) {
    const group = item("repo", 1.3, 3.55, -2.93);
    sign = sheet(neon(content.repo, "#ff8a3c"), 3.75, 0.781, group, 0, 0, 0.09, true);
    for (const x of [-1.2, 1.2]) add(tube(0.012, 0.012, 0.6, 6), C.dark, group, x, 0.5, 0.03);
  }

  if (content.language) {
    const group = item("language", 1.3, 2.28, -2.45);
    const name = content.language;
    sheet(
      picture(1100, 640, (pen, w, h) => {
        pen.fillStyle = "#13263a";
        pen.fillRect(0, 0, w, h);
        ["#ff8168", "#ffc24b", "#74d3aa"].forEach((color, i) => {
          pen.fillStyle = color;
          pen.beginPath();
          pen.arc(48 + i * 44, 46, 14, 0, 7);
          pen.fill();
        });
        const colours = ["#bd9df0", "#7cc0f0", "#fff1d2", "#74d3aa", "#ff8168"];
        for (let row = 0; row < 9; row++) {
          let x = 48 + [0, 44, 88, 88, 44, 44, 88, 44, 0][row];
          for (let k = 0; k < 2 + ((row * 7) % 3); k++) {
            const long = 70 + ((row * 53 + k * 97) % 150);
            pen.globalAlpha = 0.5;
            pen.fillStyle = colours[(row * 3 + k * 2) % 5];
            pen.beginPath();
            pen.roundRect(x, 110 + row * 56, long, 20, 10);
            pen.fill();
            x += long + 22;
          }
        }
        pen.globalAlpha = 1;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        const size = fit(pen, name, w * 0.6, 135);
        const wide = pen.measureText(name).width + 90;
        pen.fillStyle = "#ffc24b";
        pen.beginPath();
        pen.roundRect(w / 2 - wide / 2, h / 2 - size * 0.8, wide, size * 1.6, 44);
        pen.fill();
        pen.fillStyle = INK;
        pen.fillText(name, w / 2, h / 2 + size * 0.05);
      }),
      1.86, 1.06, group, 0, 0, 0.0, true,
    );
  }

  if (content.mix) {
    const most = Math.max(content.mix.commits, content.mix.pulls, 1);
    ([["commits", content.mix.commits, C.coral, -0.42], ["PRs", content.mix.pulls, C.sky, 0.42]] as const).forEach(([name, value, color, side]) => {
      if (!value) return;
      const group = item("mix", -2.6 + side * 0.8, 0.03, 1.3 - side * 0.65, 0.65);
      const count = Math.max(1, Math.round((value / most) * 7));
      for (let i = 0; i < count; i++) {
        const block = add(box(0.52, 0.25, 0.52, 0.05), i % 2 ? C.cream : color, group, Math.sin(i * 2.3 + side) * 0.025, 0.125 + i * 0.25, 0);
        block.rotation.y = Math.sin(i * 4.1 + side) * 0.12;
      }
      const flag = picture(420, 150, (pen, w, h) => {
        pen.fillStyle = "#ffffff";
        pen.beginPath();
        pen.roundRect(4, 4, w - 8, h - 8, 60);
        pen.fill();
        pen.fillStyle = INK;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        const text = `${value.toLocaleString("en-US")} ${name}`;
        fit(pen, text, w - 70, 66);
        pen.fillText(text, w / 2, h / 2 + 4);
      });
      sheet(flag, 0.82, 0.293, group, 0, count * 0.25 + 0.24, 0.1, true);
    });
  }

  let hands: { hour: THREE.Group; minute: THREE.Group } | null = null;
  if (content.hour !== undefined) {
    const group = item("clock", -0.86, 3.4, -2.96);
    add(tube(0.4, 0.4, 0.12, 48).rotateX(Math.PI / 2), C.sun, group, 0, 0, 0.03);
    add(tube(0.33, 0.33, 0.02, 48).rotateX(Math.PI / 2), "#ffffff", group, 0, 0, 0.095);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(box(0.022, i % 3 ? 0.03 : 0.06, 0.01, 0.004), INK, group, Math.sin(a) * 0.28, Math.cos(a) * 0.28, 0.11).rotation.z = -a;
    }
    const hand = (long: number, wide: number, color: string, z: number) => {
      const pivot = new THREE.Group();
      pivot.position.z = z;
      add(box(wide, long, 0.012, 0.005), color, pivot, 0, long / 2 - 0.03, 0);
      group.add(pivot);
      return pivot;
    };
    hands = { hour: hand(0.18, 0.038, INK, 0.12), minute: hand(0.27, 0.024, C.coral, 0.135) };
  }

  if (content.note) {
    const group = item("words", 2.42, 2.36, -2.38);
    group.rotation.z = -0.09;
    const text = content.note;
    const paper = sheet(
      picture(512, 512, (pen, w, h) => {
        pen.fillStyle = "#ffe27a";
        pen.fillRect(0, 0, w, h);
        pen.fillStyle = "#f3cf58";
        pen.fillRect(0, 0, w, 60);
        pen.fillStyle = INK;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        const longest = text.split(/\s+/).reduce((a, b) => (a.length > b.length ? a : b), "");
        const size = Math.min(fit(pen, longest, w * 0.8, 170), text.length > 24 ? 66 : text.length > 10 ? 92 : 170);
        wrapText(pen, text, w / 2, h / 2 + 30, w * 0.84, size, size > 70 ? 3 : 5);
      }),
      0.62, 0.62, group, 0, 0, 0.02,
    );
    paper.castShadow = true;
  }

  let watch: THREE.Group | null = null;
  if (content.merge) {
    watch = item("merge", -0.2, TOP, -2.05, 0.12);
    const time = content.merge;
    add(tube(0.3, 0.3, 0.12, 48).rotateX(Math.PI / 2), C.coral, watch, 0, 0.33, 0);
    add(tube(0.055, 0.055, 0.12), C.dark, watch, 0, 0.69, 0);
    add(tube(0.09, 0.09, 0.05), C.dark, watch, 0, 0.76, 0);
    add(tube(0.045, 0.045, 0.09), C.dark, watch, 0.24, 0.59, 0).rotation.z = -0.75;
    sheet(
      picture(400, 400, (pen, w, h) => {
        pen.fillStyle = "#ffffff";
        pen.beginPath();
        pen.arc(w / 2, h / 2, w / 2 - 2, 0, 7);
        pen.fill();
        pen.strokeStyle = INK;
        pen.lineWidth = 8;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          pen.beginPath();
          pen.moveTo(w / 2 + Math.sin(a) * 160, h / 2 + Math.cos(a) * 160);
          pen.lineTo(w / 2 + Math.sin(a) * 180, h / 2 + Math.cos(a) * 180);
          pen.stroke();
        }
        pen.fillStyle = INK;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        fit(pen, time, w * 0.62, 170);
        pen.fillText(time, w / 2, h / 2 + 8);
      }),
      0.51, 0.51, watch, 0, 0.33, 0.066,
    );
  }

  if (content.lines) {
    const tall = step(content.lines, 200_000);
    const piles = 1 + Math.round(tall * 4);
    [[0, 0], [0.62, 0.35], [-0.6, 0.42], [0.1, 0.78], [0.7, -0.35]].slice(0, piles).forEach(([x, z], pile) => {
      const group = item("lines", 2.85 + x, 0.03, 0.85 + z, pile * 1.3);
      const sheets = Math.max(3, Math.round((5 + tall * 22) * (1 - pile * 0.17)));
      for (let i = 0; i < sheets; i++) {
        const page = add(new THREE.BoxGeometry(0.46, 0.036, 0.6), i % 6 === 5 ? C.sky : i % 2 ? "#ffffff" : "#e9e2d2", group, Math.sin(i * 1.9 + pile) * 0.02, 0.02 + i * 0.046, 0);
        page.rotation.y = Math.sin(i * 2.7 + pile) * 0.12;
      }
    });
  }

  if (content.bestie) {
    const group = item("bestie", 3.0, TOP, -2.25, 0.18);
    const { name, avatarUrl } = content.bestie;
    const frame = new THREE.Group();
    frame.position.y = 0.4;
    frame.rotation.x = -0.12;
    group.add(frame);
    add(box(0.74, 0.8, 0.08, 0.05), C.sun, frame);
    sheet(
      picture(300, 60, (pen, w, h) => {
        pen.fillStyle = INK;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        fit(pen, name, w - 10, 46);
        pen.fillText(name, w / 2, h / 2);
      }),
      0.6, 0.12, frame, 0, -0.31, 0.045,
    );
    const photo = sheet(
      picture(128, 128, (pen, w, h) => {
        pen.fillStyle = C.mint;
        pen.fillRect(0, 0, w, h);
        pen.fillStyle = INK;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        pen.font = font(80);
        pen.fillText(name.slice(0, 1).toUpperCase(), w / 2, h / 2 + 6);
      }),
      0.58, 0.58, frame, 0, 0.06, 0.045,
    );
    // Until the picture arrives, or if it never does, the frame shows the first letter.
    loadAvatar(avatarUrl, photo);
  }

  let duck: THREE.Group | null = null;
  if (content.reviews) {
    duck = item("reviews", 2.3, TOP, -1.85, -0.95);
    add(ball(0.21), C.sun, duck, 0, 0.17, 0).scale.set(1.25, 0.8, 0.95);
    add(ball(0.155), C.sun, duck, 0.13, 0.43, 0);
    add(new THREE.ConeGeometry(0.09, 0.2, 4), C.sun, duck, -0.27, 0.26, 0).rotation.z = 0.8;
    add(ball(0.07), C.coral, duck, 0.29, 0.4, 0).scale.set(1.1, 0.4, 0.95);
    for (const z of [-0.075, 0.075]) {
      add(ball(0.022), INK, duck, 0.262, 0.47, z);
      add(new THREE.TorusGeometry(0.06, 0.012, 8, 24), INK, duck, 0.285, 0.47, z).rotation.y = Math.PI / 2;
    }
    // A checked list to stand on
    const list = add(box(0.75, 0.03, 0.55, 0.015), "#ffffff", duck, 0, 0.015, 0);
    list.rotation.y = 0.2;
  }

  let globe: THREE.Group | null = null;
  if (content.opensource) {
    const group = item("opensource", -3.62, 2.1, -2.05, 0.9);
    add(tube(0.2, 0.24, 0.06), C.dark, group, 0, 0.03, 0);
    add(tube(0.03, 0.03, 0.2), C.dark, group, 0, 0.14, 0);
    const arm = add(new THREE.TorusGeometry(0.4, 0.022, 10, 40, Math.PI), C.gold, group, 0, 0.6, 0);
    arm.rotation.z = Math.PI * 0.62;
    globe = new THREE.Group();
    globe.position.y = 0.6;
    globe.rotation.z = -0.38;
    group.add(globe);
    const world = picture(1024, 512, (pen, w, h) => {
      pen.fillStyle = "#4d9fe0";
      pen.fillRect(0, 0, w, h);
      pen.fillStyle = "#74d3aa";
      for (const [x, y, rx, ry, turn] of [[210, 170, 100, 66, 0.5], [285, 330, 52, 100, -0.2], [540, 150, 80, 42, 0], [560, 285, 72, 98, 0.1], [740, 165, 150, 74, 0.1], [860, 350, 60, 38, 0], [130, 120, 60, 32, 0]]) {
        pen.beginPath();
        pen.ellipse(x, y, rx, ry, turn, 0, 7);
        pen.fill();
      }
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, w, 26);
      pen.fillRect(0, h - 32, w, 32);
    });
    add(ball(0.34), keep(new THREE.MeshStandardMaterial({ map: keep(world), roughness: 0.6 })), globe);
  }

  const hanging: THREE.Group[] = [];
  if (content.stars) {
    const outline = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.055 : 0.125;
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      outline[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
    const solid = keep(new THREE.ExtrudeGeometry(outline, { depth: 0.03, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2 }));
    const glow = keep(new THREE.MeshStandardMaterial({ color: C.sun, emissive: "#ffae2b", emissiveIntensity: 0.85 }));
    const string = keep(new THREE.LineBasicMaterial({ color: "#d8d0be", transparent: true, opacity: 0.35 }));
    for (let i = 0; i < Math.min(MOST_STARS, content.stars); i++) {
      const at = (i * 0.618) % 1;
      const depth = (i * 0.382 + 0.15) % 1;
      const group = item("stars", -3.3 + at * 3.1, 3.3 + ((i * 0.27) % 1) * 0.85, -2.1 + depth * 2.4, 0.35 + Math.sin(i) * 0.4);
      add(solid, glow, group).castShadow = false;
      const line = new THREE.Line(keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0, 7, 0)])), string);
      group.add(line);
      hanging.push(group);
    }
  }

  if (content.fame) {
    const group = item("fame", 3.45, 2.95, -2.96);
    add(box(0.9, 1.05, 0.1, 0.05), C.dark, group);
    const stars = content.fame;
    sheet(
      picture(480, 560, (pen, w, h) => {
        const gold = pen.createLinearGradient(0, 0, w, h);
        gold.addColorStop(0, "#ffe08a");
        gold.addColorStop(1, "#f0a020");
        pen.fillStyle = gold;
        pen.fillRect(0, 0, w, h);
        pen.fillStyle = INK;
        pen.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 62 : 146;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          pen.lineTo(w / 2 + Math.cos(a) * r, 205 + Math.sin(a) * r);
        }
        pen.fill();
        pen.textAlign = "center";
        const text = stars >= 10_000 ? `${Math.round(stars / 1000)}k` : stars.toLocaleString("en-US");
        fit(pen, text, w * 0.8, 130);
        pen.fillText(text, w / 2, 480);
      }),
      0.78, 0.91, group, 0, 0, 0.055, true,
    );
  }

  if (content.busiest) {
    const pizza = item("busiest", 0.25, 0.08, 1.25, 0.35);
    for (let i = 0; i < 3; i++) {
      const lid = add(box(0.78, 0.1, 0.78, 0.02), i % 2 ? "#e3b07c" : "#f0c493", pizza, i * 0.03, 0.05 + i * 0.105, i * -0.02);
      lid.rotation.y = i * 0.22;
    }
    add(tube(0.33, 0.33, 0.03, 32), C.sun, pizza, 0.06, 0.345, -0.04);
    for (let i = 0; i < 6; i++) add(tube(0.05, 0.05, 0.015, 12), C.coral, pizza, 0.06 + Math.cos(i * 1.05) * 0.2, 0.365, -0.04 + Math.sin(i * 1.05) * 0.2);
    const mugs: [number, number, number, string][] = [[1.05, 0.08, 1.5, C.mint], [-0.75, 0.08, 1.05, C.coral], [-0.35, 0.08, 1.75, C.sky], [0.32, TOP, -1.72, C.lilac], [0.52, TOP, -2.0, C.mint]];
    mugs.forEach(([x, y, z, color], i) => {
      const mug = item("busiest", x, y, z, i * 1.4);
      add(tube(0.12, 0.105, 0.23), color, mug, 0, 0.115, 0);
      add(tube(0.1, 0.1, 0.012), "#5a3522", mug, 0, 0.228, 0);
      add(new THREE.TorusGeometry(0.07, 0.02, 8, 20), color, mug, 0.13, 0.12, 0);
    });
    for (let i = 0; i < 7; i++) {
      const crumple = item("busiest", -1.3 + ((i * 0.618) % 1) * 3.4, 0.14, 0.2 + ((i * 0.37) % 1) * 2.2);
      add(new THREE.IcosahedronGeometry(0.1, 0), paint("#ffffff", { flatShading: true }), crumple);
    }
  }

  let champion: { group: THREE.Group; move: ReturnType<typeof createChampion>; since: number } | null = null;
  const beam = new THREE.PointLight("#ffd27a", 0, 4, 1.6);
  beam.position.set(0.1, 3.3, 1.2);
  root.add(beam);
  if (content.title) {
    const group = item("title", -0.95, 0.04, -0.15, 0.6);
    const trophy = new THREE.Group();
    const gold = keep(new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.32, metalness: 0.25, emissive: "#a35c00", emissiveIntensity: 0.35 }));
    add(box(0.42, 0.18, 0.42, 0.04), C.dark, trophy, 0, 0.09, 0);
    const cup = [[0.13, 0.18], [0.12, 0.22], [0.045, 0.28], [0.045, 0.4], [0.16, 0.48], [0.25, 0.62], [0.28, 0.88], [0.25, 0.88], [0.21, 0.64], [0.02, 0.52]];
    add(new THREE.LatheGeometry(cup.map(([x, y]) => new THREE.Vector2(x, y)), 40), gold, trophy);
    for (const side of [-1, 1]) add(new THREE.TorusGeometry(0.12, 0.026, 10, 28), gold, trophy, side * 0.3, 0.7, 0);
    champion = { group, move: createChampion(group, trophy, { add, box, ball }), since: 0 };
    // Their own profile picture as a round patch on the hoodie, or a star
    const patch = sheet(
      picture(128, 128, (pen, w, h) => {
        pen.fillStyle = C.sun;
        pen.fillRect(0, 0, w, h);
        pen.fillStyle = INK;
        pen.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          pen.lineTo(w / 2 + Math.cos(a) * (i % 2 ? 20 : 46), h / 2 + 4 + Math.sin(a) * (i % 2 ? 20 : 46));
        }
        pen.fill();
      }),
      0.33, 0.33, group.children[0], 0, 1.08, 0.285, false, true,
    );
    add(new THREE.TorusGeometry(0.17, 0.018, 10, 44), "#ffffff", group.children[0], 0, 1.08, 0.28);
    loadAvatar(content.avatarUrl, patch);
  }

  /* ---------- moving it ---------- */
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const night = [new THREE.Color(nightTop), new THREE.Color(nightLow)];
  const own = [new THREE.Color(skyTop), new THREE.Color(skyLow)];
  const at = (id: SceneId) => stops.indexOf(id);
  const last = stops.length - 1;
  let time = 0;
  let clock = 0;
  let storm = 0;
  let restful = 0;
  let out = 0;
  let signOn = 0;

  function update(progress: number, secret: boolean, camera: THREE.PerspectiveCamera, size: { width: number; height: number }, delta: number) {
    time += delta;
    const here = progress * Math.max(1, last);
    const damp = THREE.MathUtils.damp;

    items.forEach((thing, i) => {
      const stop = at(thing.id);
      // Comes in just before the camera arrives, one after the other, and then stays.
      const waits = thing.id === "repo" && secret && here < stop + 0.5;
      if (full || (stop >= 0 && here >= stop - 0.3 && !waits)) thing.shown = true;
      const wanted = thing.shown ? 1 : 0;
      if (reduced) thing.size = wanted;
      else {
        thing.speed += ((wanted - thing.size) * (150 - (i % 5) * 22) - thing.speed * 13) * delta;
        thing.size = Math.max(0, thing.size + thing.speed * delta);
      }
      thing.group.visible = thing.size > 0.01;
      thing.group.scale.setScalar(Math.max(0.001, thing.size));
    });
    const isOn = (group: THREE.Object3D | null) => group !== null && group.visible;

    // The sign stutters before it stays on.
    if (sign) {
      signOn = isOn(sign.parent) ? signOn + delta : 0;
      const lit = signOn > 0.9 || Math.sin(signOn * 47) > 0.1 ? 1 : 0.15;
      (sign.material as THREE.MeshBasicMaterial).opacity = lit;
      signLight.intensity = lit * (signOn > 0 ? 6 : 0);
    }
    const past = full || (at("clock") >= 0 && here >= at("clock") - 0.4);
    clock = damp(clock, past && content.hour !== undefined ? 1 : 0, 3.2, delta);
    if (hands) {
      const hour = (content.hour ?? 0) - (1 - clock) * 14;
      hands.hour.rotation.z = -(hour / 12) * Math.PI * 2;
      hands.minute.rotation.z = -hour * Math.PI * 2;
    }
    const wild = at("busiest") >= 0 ? 1 - Math.min(1, Math.max(0, Math.abs(here - at("busiest")) - 0.35) * 2.5) : 0;
    storm = damp(storm, wild, 4, delta);
    outside.uTop.value.lerpColors(night[0], own[0], clock);
    outside.uLow.value.lerpColors(night[1], own[1], clock);
    outside.uDay.value = clock * day;
    outside.uStorm.value = storm;
    outside.uTime.value = time;
    // A slow, soft glow of lightning about every six seconds. Never a fast flash.
    const thunder = Math.max(0, Math.sin((time % 6) * 2.2)) * (time % 6 < 1.43 ? 1 : 0);
    outside.uFlash.value = reduced ? 0 : storm * thunder * 0.35;
    const bright = clock * day * (1 - storm);
    windowLight.color.copy(outside.uLow.value);
    windowLight.intensity = 2 + bright * 12 + outside.uFlash.value * 14;
    soft.intensity = 1.7 + bright * 0.6 - storm * 0.6;
    key.intensity = 2.5 + bright * 0.5 - storm * 0.9;

    belly.scale.y = 0.72 + Math.sin(time * 1.8) * 0.025;
    tail.rotation.y = Math.sin(time * 0.9) * 0.25;
    if (globe) globe.rotation.y = time * 0.5;
    if (duck) duck.rotation.z = Math.sin(time * 2) * 0.04;
    if (watch) watch.rotation.z = isOn(watch) ? Math.sin(time * 26) * 0.05 * Math.max(0, Math.sin(time * 1.1) - 0.75) * 4 : 0;
    hanging.forEach((group, i) => (group.rotation.z = Math.sin(time * 0.8 + i) * 0.09));

    // The last card starts at the champion, then steps back until the whole room is in view.
    const arrived = !full && last > 0 && stops[last] === "title" && here > last - 0.12;
    restful = arrived ? restful + delta : 0;
    out = damp(out, restful > 4 ? 1 : 0, restful > 4 ? 1.5 : 5, delta);
    if (champion) {
      champion.since = isOn(champion.group) ? champion.since + delta : 0;
      champion.move(champion.since, time, reduced);
    }
    beam.intensity = champion && isOn(champion.group) ? 6 : 0;

    const pose = poseAt(stops, here, out);
    pose.turn += Math.sin(time * 0.24) * 1.6;
    pose.tilt += Math.sin(time * 0.19) * 0.6;
    place(camera, pose, size);
  }

  return {
    root,
    update,
    dispose() {
      gone = true;
      trash.forEach((thing) => thing.dispose());
      key.dispose();
    },
  };
}
