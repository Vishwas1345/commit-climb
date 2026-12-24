// Builds the model once and moves it. No React in here, so nothing re-renders per frame.
import * as THREE from "three";
import { noise, type Terrain } from "@/lib/terrain";
import { plantTrees, randomFrom } from "./groves";
import { paperMaterial, paperUniforms } from "./paper";
import { createClimber } from "./climber";
import { cloudGeometry, join, stackGeometry, tentGeometry, treeGeometry } from "./props";
import type { Stop } from "./route";
import { createSets, sag, ZIP } from "./sets";
import { turnAt, type Journey } from "./shots";

type View = { width: number; height: number; tall: boolean };

/** Where moonlight comes from, and where the moon is drawn: lower, so it stays in the picture. */
const MOONLIGHT = new THREE.Vector3(0.66, 0.52, -0.55).normalize();
const MOON = new THREE.Vector3(0.6, 0.17, -0.78).normalize();
/** The sky by how far you have climbed: forest night, blue rock, violet snow, then sunrise. */
const SKY = ([
  [0, "#103338", "#040b16"],
  [0.3, "#1a2b55", "#060b1e"],
  [0.55, "#2f2a63", "#0b0c2a"],
  [0.78, "#6a4380", "#191a4a"],
  [0.92, "#d97a74", "#343174"],
  [1, "#ffb27c", "#4a58a6"],
] as const).map(([at, low, high]) => ({ at, low: new THREE.Color(low), high: new THREE.Color(high) }));

const STORM = new THREE.Color("#33425c");

type Setup = { terrain: Terrain; stops: Stop[]; small: boolean; tall: boolean; avatarUrl?: string };

export function createWorld({ terrain, stops, small, tall: phone, avatarUrl }: Setup) {
  const stormWeek = stops.find((stop) => stop.id === "busiest")?.week ?? null;
  const root = new THREE.Group();
  const uniforms = paperUniforms(terrain);
  const trash: { dispose: () => void }[] = [uniforms.uLand.value, uniforms.uAlong.value, uniforms.uGrain.value];
  const keep = <T extends { dispose: () => void }>(thing: T) => (trash.push(thing), thing);
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D = root) => {
    const m = new THREE.Mesh(keep(geometry), keep(material));
    parent.add(m);
    return m;
  };

  /* ---------- light ---------- */
  const moon = new THREE.DirectionalLight("#c6d5ea", 3.7);
  moon.position.copy(MOONLIGHT).multiplyScalar(60);
  moon.castShadow = true;
  // The land never moves, so its moon shadows are drawn once and reused.
  moon.shadow.autoUpdate = false;
  moon.shadow.needsUpdate = true;
  moon.shadow.mapSize.setScalar(small ? 2048 : 4096);
  moon.shadow.radius = small ? 1.6 : 2.2;
  moon.shadow.normalBias = 0.03;
  moon.shadow.bias = -0.0004;
  Object.assign(moon.shadow.camera, { left: -42, right: 42, top: 28, bottom: -22, near: 5, far: 120 });
  const sky = new THREE.HemisphereLight("#6a89b0", "#243248", 1.6);
  root.add(moon, moon.target, sky);

  /* ---------- the model ---------- */
  const stack = mesh(stackGeometry(terrain), paperMaterial(uniforms, "sheets", { vertexColors: true }));
  stack.castShadow = stack.receiveShadow = true;
  const table = mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), paperMaterial(uniforms, "ground", { color: "#33475f" }));
  table.receiveShadow = true;

  const loose = (color: string, more: THREE.MeshLambertMaterialParameters = {}) =>
    paperMaterial(uniforms, "loose", { color, side: THREE.DoubleSide, flatShading: true, ...more });

  const places = plantTrees(terrain, small ? 420 : 800);
  const trees = new THREE.InstancedMesh(keep(treeGeometry()), keep(loose("#4f8f7e")), Math.max(1, places.length));
  trees.count = places.length;
  const stand = new THREE.Object3D();
  places.forEach(({ x, y, z, size, tall, turn }, i) => {
    stand.position.set(x, y, z);
    stand.scale.set(size, tall, size);
    stand.rotation.y = turn;
    stand.updateMatrix();
    trees.setMatrixAt(i, stand.matrix);
  });
  trees.castShadow = trees.receiveShadow = true;
  trees.frustumCulled = false;
  root.add(trees);
  trash.push(trees);

  const start = terrain.trailAt(0);
  const camp = new THREE.Vector3(start.x - 0.75, 0, start.z - 0.95);
  camp.y = terrain.surfaceAt(camp.x, camp.z);
  const tent = mesh(tentGeometry(), loose("#ff8f73", { emissive: "#5a2414" }));
  tent.position.copy(camp);
  tent.rotation.y = -0.5;
  tent.scale.setScalar(1.75);
  tent.castShadow = tent.receiveShadow = true;

  /* ---------- lantern ---------- */
  const paint = (color: string, more?: THREE.MeshLambertMaterialParameters) => loose(color, { flatShading: false, ...more });
  const climber = createClimber(paint, keep, { coat: "#ff7f5f", hat: "#ffc24b", pack: true });
  root.add(climber.root);
  const dark = keep(new THREE.MeshBasicMaterial({ color: "#1a130e" }));
  const hanging = new THREE.Group();
  hanging.scale.setScalar(0.62);
  const shade = mesh(
    new THREE.LatheGeometry([[0.075, -0.4], [0.125, -0.35], [0.135, -0.24], [0.125, -0.13], [0.075, -0.08]].map(([x, y]) => new THREE.Vector2(x, y)), 10),
    new THREE.ShaderMaterial({
      uniforms: { uPower: uniforms.uLampPower },
      vertexShader: `varying vec3 v; varying vec3 n; void main() { v = position; n = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uPower; varying vec3 v; varying vec3 n; void main() {
        float core = exp(-pow((v.y + 0.25) * 8.0, 2.0)) * pow(abs(normalize(n).z), 1.5);
        float rib = smoothstep(0.35, 0.5, abs(fract(v.y * 22.0) - 0.5));
        vec3 c = mix(vec3(0.98, 0.52, 0.18), vec3(1.0, 0.92, 0.72), core) * (1.0 - 0.22 * rib) * (0.75 + 0.25 * min(uPower, 1.2));
        gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>
      }`.replace("; #include", ";\n#include"),
      side: THREE.DoubleSide,
    }),
    hanging,
  );
  shade.renderOrder = 2;
  hanging.add(
    new THREE.Mesh(
      keep(join([
        new THREE.CylinderGeometry(0.07, 0.085, 0.035, 10).translate(0, -0.065, 0),
        new THREE.CylinderGeometry(0.08, 0.07, 0.03, 10).translate(0, -0.41, 0),
        new THREE.CylinderGeometry(0.004, 0.004, 0.07, 4).translate(0, -0.02, 0),
      ])),
      dark,
    ),
  );
  climber.hand.add(hanging);

  const { live, banner } = createSets(terrain, stops, { root, paint, keep, tall: phone, turns: stops.map(turnAt), avatarUrl });
  // Your own flag: on your back all the way up, then planted on the summit.
  const carried = new THREE.Group();
  carried.position.set(-0.3, 0.42, -0.1);
  carried.scale.setScalar(0.72);
  climber.body.add(carried);
  const summit = terrain.trailAt(terrain.weeks - 1);
  const planted = new THREE.Group();
  planted.position.set(summit.x + 0.55, summit.y, summit.z - 0.1);
  root.add(planted);
  const waving = [banner(carried), banner(planted)];
  const finishes = stops.some((stop) => stop.id === "title");

  // A small light stays on at every stop you have passed.
  const camps = stops.slice(0, -1).map((stop) => {
    const p = terrain.trailAt(stop.week);
    const light = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(0.1, 1)), keep(new THREE.MeshBasicMaterial({ color: "#ffd98a", fog: false })));
    light.position.set(p.x, p.y + 0.16, p.z + 0.75);
    root.add(light);
    return { light, week: stop.week };
  });

  const glowMaterial = keep(
    new THREE.ShaderMaterial({
      uniforms: { uPower: uniforms.uLampPower, uSize: { value: 7 } },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uSize; varying vec2 v; void main() { v = position.xy * 2.0; vec4 p = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); p.xy += position.xy * uSize; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uPower; varying vec2 v; void main() {
        float r = length(v); float edge = 1.0 - smoothstep(0.6, 1.0, r);
        float a = (0.05 / (0.05 + r * r * 3.0) - 0.012) * edge;
        gl_FragColor = vec4(vec3(1.0, 0.56, 0.22) * max(0.0, a) * 0.2 * uPower, 1.0);
      }`,
    }),
  );
  const glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), glowMaterial);
  glow.frustumCulled = false;
  glow.renderOrder = 10;
  root.add(glow);

  // The whole route, drawn in light at the very end.
  const ROUTE_STEPS = 400;
  const routeLine = mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(Array.from({ length: 261 }, (_, i) => {
        const p = terrain.pathAt((i / 260) * (terrain.weeks - 1));
        return new THREE.Vector3(p.x, Math.max(p.y, terrain.surfaceAt(p.x, p.z)) + 0.16, p.z);
      })),
      ROUTE_STEPS, 0.075, 5,
    ),
    new THREE.MeshBasicMaterial({ color: "#fff0b8" }),
  );

  /* ---------- sky ---------- */
  const heaven = new THREE.Group();
  root.add(heaven);
  const high = { value: new THREE.Color("#040b16") };
  const sun = { value: new THREE.Vector3(0.6, -0.2, -0.8) };
  /** 1 while the moon is up. */
  const night = { value: 1 };
  const dome = mesh(
    new THREE.SphereGeometry(330, 40, 24),
    new THREE.ShaderMaterial({
      uniforms: { uMoon: { value: MOON }, uStorm: uniforms.uStorm, uGrain: uniforms.uGrain, uFog: uniforms.uFog, uHigh: high, uSun: sun, uDawn: uniforms.uDawn, uNight: night },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uMoon; uniform float uStorm; uniform sampler2D uGrain; uniform vec3 uFog; uniform vec3 uHigh; uniform vec3 uSun; uniform float uDawn; uniform float uNight; varying vec3 v;
      void main() {
        vec3 d = normalize(v);
        float up = max(0.0, d.y);
        vec3 c = mix(uFog * mix(1.25, 1.0, uDawn), uHigh, smoothstep(0.0, mix(0.62, 0.46, uDawn), up)) * (1.0 - 0.72 * uStorm);
        float a = acos(clamp(dot(d, uMoon), -1.0, 1.0));
        float paper = texture2D(uGrain, d.xy * 5.0).r;
        // The moon and its light are a stack of cut discs, like the land.
        float clear = (1.0 - 0.75 * uStorm) * uNight;
        for (int i = 0; i < 4; i++) {
          float r = 0.43 - float(i) * 0.098;
          float w = r + 0.006 * sin(atan(d.y - uMoon.y, d.x - uMoon.x) * 5.0 + float(i) * 2.0);
          float disc = 1.0 - smoothstep(w - 0.0008, w + 0.0008, a);
          float shadow = smoothstep(w + 0.022, w, a) * (1.0 - disc);
          c *= 1.0 - 0.28 * shadow * uNight;
          c += disc * vec3(0.0062, 0.0098, 0.0155) * clear * (0.8 + 0.4 * paper);
        }
        float body = 1.0 - smoothstep(0.0545, 0.0553, a);
        c = mix(c, vec3(0.72, 0.71, 0.66) * (0.78 + 0.32 * paper) * (1.0 - 0.8 * uStorm), body * uNight);
          // The sun is a stack of cut discs too.
          float s = acos(clamp(dot(d, normalize(uSun)), -1.0, 1.0));
          for (int i = 0; i < 4; i++) {
            float r = 0.5 - float(i) * 0.115;
            float w = r + 0.008 * sin(atan(d.y - uSun.y, d.x - uSun.x) * 7.0 + float(i) * 2.0);
            c += (1.0 - smoothstep(w - 0.0008, w + 0.0008, s)) * vec3(0.17, 0.075, 0.03) * uDawn * (0.8 + 0.4 * paper);
          }
          c = mix(c, vec3(1.0, 0.86, 0.52) * (0.9 + 0.15 * paper), (1.0 - smoothstep(0.094, 0.0955, s)) * smoothstep(0.0, 0.25, uDawn));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    }),
    heaven,
  );
  dome.renderOrder = -10;

  const random = randomFrom(31);
  const count = small ? 600 : 1000;
  const starAt = new Float32Array(count * 3);
  const starSize = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = random() * Math.PI * 2;
    const up = 0.07 + Math.pow(random(), 1.8) * 0.85;
    const flat = Math.sqrt(1 - up * up);
    const p = new THREE.Vector3(Math.cos(angle) * flat, up, Math.sin(angle) * flat);
    // No stars on the moon's paper discs.
    if (p.angleTo(MOON) < 0.45) p.y = -1;
    p.multiplyScalar(320).toArray(starAt, i * 3);
    starSize[i] = 1 + Math.pow(random(), 5) * 2.4;
  }
  const starGeometry = keep(new THREE.BufferGeometry());
  starGeometry.setAttribute("position", new THREE.BufferAttribute(starAt, 3));
  starGeometry.setAttribute("size", new THREE.BufferAttribute(starSize, 1));
  const starMaterial = keep(
    new THREE.ShaderMaterial({
      uniforms: { uStorm: uniforms.uStorm, uDawn: uniforms.uDawn, uScale: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float size; uniform float uScale; varying float s; void main() { s = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale; }`,
      fragmentShader: `uniform float uStorm; uniform float uDawn; varying float s; void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.86, 0.87, 0.84, (1.0 - smoothstep(0.3, 0.5, r)) * min(0.95, 0.35 + s * 0.22) * (1.0 - uStorm) * (1.0 - uDawn)); }`,
    }),
  );
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.renderOrder = -9;
  heaven.add(stars);

  /* Distant ranges: flat cut-outs standing one behind the other, like a stage set. */
  [
    { r: 82, base: 1, tall: 6.5, color: "#182b45", seed: 3 },
    { r: 112, base: 4, tall: 11, color: "#1f3654", seed: 8 },
    { r: 160, base: 6, tall: 18, color: "#294361", seed: 13 },
  ].forEach(({ r, base, tall, color, seed }, i) => {
    const steps = 420;
    const at: number[] = [];
    const rim: number[] = [];
    const point = (k: number) => {
      const angle = (k / steps) * Math.PI * 2;
      const nx = Math.cos(angle) * (4 + i) + 20;
      const nz = Math.sin(angle) * (4 + i) + 20;
      const crest = Math.pow(1 - Math.abs(noise(nx, nz, seed)), 1.6) + 0.28 * noise(nx * 3.3, nz * 3.3, seed + 1);
      return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, y: Math.max(1, base + tall * crest * (0.62 + 0.5 * noise(nx * 0.4, nz * 0.4, seed + 2))) };
    };
    for (let k = 0; k < steps; k++) {
      const a = point(k);
      const b = point((k + 1) % steps);
      at.push(a.x, -2, a.z, b.x, b.y, b.z, a.x, a.y, a.z, a.x, -2, a.z, b.x, -2, b.z, b.x, b.y, b.z);
      rim.push(a.y + 2, 0, 0, a.y + 2, b.y + 2, 0);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    geometry.setAttribute("rim", new THREE.Float32BufferAttribute(rim, 1));
    mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uFog: uniforms.uFog, uGrain: uniforms.uGrain, uStorm: uniforms.uStorm, uHigh: high, uDawn: uniforms.uDawn },
        side: THREE.DoubleSide,
        vertexShader: `attribute float rim; varying float d; varying vec3 v; void main() { d = rim; v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uColor; uniform vec3 uFog; uniform sampler2D uGrain; uniform float uStorm; uniform vec3 uHigh; uniform float uDawn; varying float d; varying vec3 v; void main() {
          float w = fwidth(d);
          float grain = texture2D(uGrain, vec2(atan(v.z, v.x) * 7.0, v.y * 0.05)).r;
          vec3 c = mix(uColor, mix(uFog, uHigh, 0.45), 0.35 + 0.5 * uDawn) * (0.8 + 0.35 * grain);
          c += (1.0 - smoothstep(w, w * 2.2, d)) * vec3(0.03, 0.044, 0.062);
          c = mix(c, uFog, exp(-max(0.0, v.y) * 0.16));
          gl_FragColor = vec4(c * (1.0 - 0.68 * uStorm), 1.0);
          #include <colorspace_fragment>
        }`,
      }),
      heaven,
    );
  });

  /* ---------- storm ---------- */
  const storm = new THREE.Group();
  const clouds: { group: THREE.Group; x: number; side: number; sway: number }[] = [];
  let rain: THREE.Mesh | null = null;
  const rainTime = { value: 0 };
  if (stormWeek !== null) {
    const p = terrain.trailAt(stormWeek);
    storm.position.set(p.x, p.y, p.z);
    root.add(storm);
    const cloudPaper = [keep(loose("#5b6d84", { emissive: "#0d1826" })), keep(loose("#74869b", { emissive: "#142133" })), keep(loose("#93a3b3", { emissive: "#1d2c40" }))];
    const thread = keep(new THREE.LineBasicMaterial({ color: "#9fb0c0", transparent: true, opacity: 0.16 }));
    // Kept to the right and above, so the words on the left stay calm.
    [
      { x: 4.6, y: 2.9, z: -3.4, w: 7.5, side: 1 },
      { x: -3.6, y: 5, z: -5.5, w: 8.5, side: -1 },
      { x: 0.6, y: 3.3, z: -1.4, w: 4.2, side: 1 },
      { x: 6.6, y: 0.9, z: 1.2, w: 4.4, side: 1 },
    ].forEach(({ x, y, z, w, side }, i) => {
      const group = new THREE.Group();
      cloudPaper.forEach((material, k) => {
        const sheet = new THREE.Mesh(keep(cloudGeometry(w * (1 - k * 0.2), i * 7 + k + 2)), material);
        sheet.position.set((k - 1) * w * 0.07 * side, -k * w * 0.035, k * 0.34);
        group.add(sheet);
      });
      const strings = keep(new THREE.BufferGeometry());
      strings.setFromPoints([-0.24, 0.2].flatMap((s) => [new THREE.Vector3(s * w, w * 0.2, 0), new THREE.Vector3(s * w, 40, 0)]));
      group.add(new THREE.LineSegments(strings, thread));
      group.position.set(x, y, z);
      storm.add(group);
      clouds.push({ group, x, side, sway: i * 1.7 });
    });

    const drops = small ? 260 : 620;
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = keep(new THREE.InstancedBufferGeometry());
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    const seeds = new Float32Array(drops * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = random();
    geometry.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));
    geometry.instanceCount = drops;
    rain = new THREE.Mesh(
      geometry,
      keep(new THREE.ShaderMaterial({
        uniforms: { uTime: rainTime, uStorm: uniforms.uStorm, uLampAt: uniforms.uLamp, uLampPower: uniforms.uLampPower },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: `attribute vec4 seed; uniform float uTime; uniform float uStorm; uniform vec3 uLampAt; varying float near; varying float a;
        void main() {
          // Thin slips of paper, falling on a slant.
          vec3 box = vec3(22.0, 13.0, 16.0);
          float speed = 7.0 + seed.w * 5.0;
          vec3 p = vec3(seed.x, fract(seed.y - uTime * speed / box.y), seed.z) * box - box * vec3(0.5, 0.35, 0.5);
          p.x -= (p.y + 4.0) * 0.28;
          vec4 world = modelMatrix * vec4(p, 1.0);
          near = 1.0 / (1.0 + 0.35 * dot(world.xyz - uLampAt, world.xyz - uLampAt));
          vec4 view = viewMatrix * world;
          vec2 lean = normalize(vec2(0.27, 1.0));
          float len = 0.2 + 0.26 * seed.w;
          view.xy += lean * position.y * len + vec2(lean.y, -lean.x) * position.x * 0.016;
          gl_Position = projectionMatrix * view;
          // Lighter rain on the left, where the words are.
          a = step(seed.x * 0.5 + seed.w * 0.5, uStorm) * uStorm * mix(0.3, 1.0, smoothstep(-0.5, 0.1, gl_Position.x / gl_Position.w));
        }`,
        fragmentShader: `varying float near; varying float a; void main() { gl_FragColor = vec4(mix(vec3(0.62, 0.7, 0.78), vec3(1.0, 0.72, 0.4), min(1.0, near * 1.8)), a * (0.3 + 0.55 * near)); }`,
      })),
    );
    quad.dispose();
    rain.frustumCulled = false;
    rain.renderOrder = 5;
    storm.add(rain);
  }

  /* ---------- the sea of clouds you climb out of ---------- */
  const sea = new THREE.Group();
  root.add(sea);
  const seaPaper = ["#c9c3dc", "#f3e6e6"].map((color) => keep(loose(color, { emissive: new THREE.Color(color).multiplyScalar(0.12) })));
  const drifting = Array.from({ length: small ? 14 : 24 }, (_, i) => {
    const group = new THREE.Group();
    const w = 4 + random() * 5;
    seaPaper.forEach((material, k) => {
      const sheet = new THREE.Mesh(keep(cloudGeometry(w * (1 - k * 0.24), i * 5 + k + 60)), material);
      sheet.position.set(k * w * 0.06, -k * w * 0.05, k * 0.4);
      group.add(sheet);
    });
    // In front of the upper half of the climb, and some behind it.
    const behind = i % 4 === 0;
    const x = -8 + random() * 48;
    const z = behind ? -13 - random() * 8 : 9 + random() * 7;
    group.position.set(x, -random() * 1.4 - (behind ? 0 : 0.5), z);
    sea.add(group);
    return { group, x, sway: random() * 6 };
  });

  /* ---------- moving it ---------- */
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const spot = new THREE.Vector3();
  const lamp = new THREE.Vector3();
  const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
  const lastWeek = terrain.weeks - 1;
  const zip = terrain.route.gaps.find(({ id }) => id === "merge");
  const bridge = terrain.route.gaps.find(({ id }) => id === "lines");
  const since = stops.map(() => 0);
  let time = 0;
  let rise = reduced ? 1 : 0;
  let started = false;
  let pace = 0;
  let lastX = 0;
  let facing = 0;
  let flagUp = 0;
  let joy = 0;
  let wasSolved = false;

  function update(shot: ReturnType<Journey>, camera: THREE.PerspectiveCamera, view: View, delta: number, solved: boolean) {
    time += delta;
    rise = Math.min(1, rise + delta / 2.8);
    uniforms.uRise.value = rise;
    uniforms.uTime.value = time;
    const { week } = shot;

    /* the light of this height */
    const up = shot.walked;
    const k = Math.max(1, SKY.findIndex(({ at }) => at >= up));
    const [from, to] = [SKY[k - 1], SKY[k]];
    const between = clamp((up - from.at) / (to.at - from.at), 0, 1);
    uniforms.uFog.value.lerpColors(from.low, to.low, between);
    high.value.lerpColors(from.high, to.high, between);
    uniforms.uFog.value.lerp(STORM, shot.storm * 0.85);
    high.value.lerp(STORM, shot.storm * 0.6);
    const dawn = smoothstep(up, 0.8, 1);
    uniforms.uDawn.value = dawn;
    night.value = 1 - smoothstep(up, 0.45, 0.72);
    sun.value.set(0.52, lerp(-0.16, 0.13, dawn), -0.84);
    moon.color.set("#c6d5ea").lerp(new THREE.Color("#ffd0a0"), dawn);
    moon.intensity = lerp(3.7, 4.6, dawn);
    sky.intensity = lerp(1.9, 3, dawn);
    sky.color.set("#7d97c4").lerp(new THREE.Color("#ffd9c4"), dawn);

    /* where the climber is */
    const p = terrain.pathAt(week);
    const ground = terrain.surfaceAt(p.x, p.z);
    let y = ground;
    let hang = 0;
    let firm = false;
    if (zip && week > zip.from - 0.7 && week < zip.to + 0.6) {
      const a = zip.from - 0.15;
      const b = zip.to + 0.35;
      const s = clamp((week - a) / (b - a), 0, 1);
      const cable = lerp(terrain.trailAt(a).y + ZIP.from, terrain.trailAt(b).y + ZIP.to, s) - 1.02;
      hang = smoothstep(week, zip.from - 0.6, zip.from - 0.15) * (1 - smoothstep(week, zip.to + 0.1, zip.to + 0.5));
      y = lerp(p.y, cable, hang);
      firm = true;
    } else if (bridge && week > bridge.from - 0.1 && week < bridge.to + 0.1) {
      y = p.y + sag((week - bridge.from) / (bridge.to - bridge.from)) + 0.03;
      firm = true;
    }
    if (!started) {
      spot.set(p.x, y, p.z);
      lastX = p.x;
    }
    // Steps up onto each sheet, softened so it climbs instead of jumping.
    spot.set(p.x, firm ? y : damp(spot.y, y, 14, delta), p.z);
    pace = damp(pace, Math.abs(p.x - lastX) / Math.max(delta, 0.001), 9, delta);
    const back = p.x < lastX - 0.0005;
    lastX = p.x;

    /* what the climber does */
    let nearest = 0;
    stops.forEach((stop, i) => {
      if (Math.abs(stop.week - week) < Math.abs(stops[nearest].week - week)) nearest = i;
    });
    const here = 1 - smoothstep(Math.abs(stops[nearest].week - week), 0.35, 0.8);
    stops.forEach((stop, i) => {
      // What you have passed stays finished; what is ahead has not started.
      if (week > stop.week + 1.2) since[i] = 99;
      else if (week < stop.week - 1.2) since[i] = 0;
      else if (i === nearest && here > 0.35) since[i] += delta;
    });
    if (solved && !wasSolved) joy = 1.8;
    wasSolved = solved;
    joy = Math.max(0, joy - delta);
    const id = stops[nearest].id;
    const top = finishes && week > lastWeek - 0.05;
    flagUp = damp(flagUp, top ? 1 : 0, 7, delta);
    const fresh = since[nearest];
    const storming = shot.storm > 0.3 && here < 0.5;
    climber.pose(
      {
        pace: pace * 0.55,
        hang,
        cheer: top ? 1 : joy > 0 || (["merge", "fame", "bestie", "mix"].includes(id) && fresh > 0.2 && fresh < 2.2) ? here : storming ? 0.7 : 0,
        wave: (id === "hello" && fresh < 5) || id === "opensource" ? here : 0,
        shout: id === "words" && fresh % 3.33 < 1.1 ? here : 0,
        raise: id === "stars" ? here : 0,
        shiver: shot.storm * (id === "busiest" ? here : 0),
      },
      time,
      delta,
    );
    const ahead = terrain.pathAt(week + 0.3);
    const behind = terrain.pathAt(week - 0.3);
    const along = -Math.atan2(ahead.z - behind.z, ahead.x - behind.x || 0.001);
    // Walks along the trail, and turns round to you when there is something to read.
    const reader = Math.atan2(shot.eye.x - spot.x, shot.eye.z - spot.z) - Math.PI / 2;
    const still = 1 - smoothstep(pace, 0.35, 1.1);
    const wanted = lerp(along + (back && pace > 0.8 ? Math.PI : 0), id === "words" ? 0.5 : reader + 0.42, still);
    facing = started ? damp(facing, wanted, 7, delta) : wanted;
    started = true;

    const appear = smoothstep(rise, 0.72, 1);
    // Seen from far away the climber is drawn larger, so you never lose them.
    const size = 1 + shot.wide * 1.7;
    climber.root.position.copy(spot);
    climber.root.scale.setScalar(appear * size + 0.0001);
    climber.root.rotation.y = facing;
    hanging.rotation.z = -climber.arm.rotation.z - climber.body.rotation.z + clamp(-pace * 0.1, -0.4, 0.4) + Math.sin(time * 1.7) * 0.05 * (1 + shot.storm * 4);
    const toCamera = Math.atan2(shot.eye.x - spot.x, shot.eye.z - spot.z);
    carried.rotation.y = toCamera - facing + Math.PI;
    carried.scale.setScalar(0.72 * (1 - flagUp) + 0.0001);
    planted.rotation.y = toCamera;
    planted.scale.set(size * 1.5, size * 1.5 * flagUp + 0.0001, size * 1.5);
    planted.visible = flagUp > 0.01;
    waving.forEach((wave) => wave(time));
    climber.root.updateMatrixWorld();
    uniforms.uLamp.value.copy(lamp.set(0, -0.24, 0).applyMatrix4(hanging.matrixWorld));
    glow.position.copy(uniforms.uLamp.value);
    // The land blocks light from below the sheet you stand on.
    uniforms.uLamp.value.y = Math.max(uniforms.uLamp.value.y, spot.y + 0.45);
    const flicker = 1 + Math.sin(time * 9.1) * 0.012 + Math.sin(time * 23.7) * 0.01 * (1 + shot.storm * 4);
    uniforms.uLampPower.value = 1.9 * appear * flicker * (1 - 0.55 * dawn);
    uniforms.uLampReach.value = 1.15 + shot.wide * 0.9;
    glowMaterial.uniforms.uSize.value = 6 + shot.wide * 8;
    uniforms.uWalked.value = shot.walked;
    uniforms.uGlory.value = shot.wide;
    routeLine.visible = shot.wide > 0.05;
    routeLine.geometry.setDrawRange(0, Math.floor(smoothstep(shot.wide, 0.05, 0.95) * ROUTE_STEPS) * 30);
    camps.forEach((camp) => camp.light.scale.setScalar(clamp((week - camp.week - 0.8) * 2, 0, 1) * (1 + shot.wide * 2.2) + 0.0001));

    for (const { set, i } of live) {
      set({ time, delta, week, here: i === nearest ? here : 0, since: since[i], solved, climber: spot });
    }

    /* clouds below you, once you are high enough */
    const above = smoothstep(up, 0.62, 0.84);
    uniforms.uMist.value = lerp(0, lerp(p.y - 3.6, 3.4, shot.wide), above);
    uniforms.uMistDepth.value = lerp(0.5, 0.96, above);
    sea.visible = above > 0.01;
    sea.position.y = uniforms.uMist.value - (1 - above) * 7 + 0.2;
    drifting.forEach(({ group, x, sway }) => (group.position.x = x + Math.sin(time * 0.09 + sway) * 1.6));

    uniforms.uStorm.value = shot.storm;
    storm.visible = shot.storm > 0.01;
    rainTime.value = time;
    for (const { group, x, side, sway } of clouds) {
      group.position.x = x + side * (1 - shot.storm) * 16 + Math.sin(time * 0.22 + sway) * 0.35;
      group.rotation.z = Math.sin(time * 0.5 + sway) * 0.018;
      group.rotation.y = shot.turn * (Math.PI / 180) * 0.7;
    }

    camera.position.set(shot.eye.x, shot.eye.y, shot.eye.z);
    camera.lookAt(shot.x, shot.y, shot.z);
    // The backdrop follows the camera a little, but always stays behind the land.
    const follow = Math.min(0.75, 40 / Math.hypot(shot.eye.x, shot.eye.z));
    heaven.position.set(shot.eye.x * follow, 0, shot.eye.z * follow);
    uniforms.uFogStart.value = Math.max(13, shot.far * 1.02);
    uniforms.uFogDepth.value = 30 + shot.wide * 50;
    starMaterial.uniforms.uScale.value = Math.min(2, window.devicePixelRatio) * 1.15;

    // Slide the picture inside the frame: right on wide screens and up on phones, leaving room for words.
    const { width, height, tall } = view;
    camera.setViewOffset(width, height, tall ? 0 : -width * (0.15 - 0.09 * shot.wide), tall ? height * (0.215 - 0.05 * shot.wide) : -height * 0.17 * shot.wide, width, height);
  }

  return { root, update, dispose: () => trash.forEach((thing) => thing.dispose()) };
}
