// Builds the model once and moves it. No React in here, so nothing re-renders per frame.
import * as THREE from "three";
import { noise, type Terrain } from "@/lib/terrain";
import { plantTrees, randomFrom } from "./groves";
import { paperMaterial, paperUniforms } from "./paper";
import { climberGeometry, cloudGeometry, join, stackGeometry, tentGeometry, treeGeometry } from "./props";
import type { Journey } from "./shots";

type View = { width: number; height: number; tall: boolean };

/** Where moonlight comes from, and where the moon is drawn: lower, so it stays in the picture. */
const MOONLIGHT = new THREE.Vector3(0.66, 0.52, -0.55).normalize();
const MOON = new THREE.Vector3(0.743, 0.125, -0.669).normalize();
const PAPER = "#e9e1d0";
const LAMP_HEIGHT = 0.5;

export function createWorld(terrain: Terrain, stormWeek: number | null, small: boolean) {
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
  Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 17, bottom: -17, near: 20, far: 100 });
  const sky = new THREE.HemisphereLight("#6a89b0", "#243248", 1.6);
  root.add(moon, moon.target, sky);

  /* ---------- the model ---------- */
  const stack = mesh(stackGeometry(terrain), paperMaterial(uniforms, "sheets", { vertexColors: true }));
  stack.castShadow = stack.receiveShadow = true;
  const table = mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), paperMaterial(uniforms, "ground", { color: "#33475f" }));
  table.receiveShadow = true;

  const loose = (color: string, more: THREE.MeshLambertMaterialParameters = {}) =>
    paperMaterial(uniforms, "loose", { color, side: THREE.DoubleSide, flatShading: true, ...more });

  const places = plantTrees(terrain, small ? 220 : 330);
  const trees = new THREE.InstancedMesh(keep(treeGeometry()), keep(loose("#8296a6")), Math.max(1, places.length));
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
  const camp = new THREE.Vector3(start.x - 0.9, 0, start.z - 0.75);
  camp.y = terrain.surfaceAt(camp.x, camp.z);
  const tent = mesh(tentGeometry(), loose(PAPER));
  tent.position.copy(camp);
  tent.rotation.y = -2.3;
  tent.castShadow = tent.receiveShadow = true;

  // A small pennant marks the highest point of the busiest week.
  const top = { x: 0, z: 0, h: -1 };
  const { data, cols, cell, x0, z0 } = terrain.grid;
  data.forEach((h, i) => {
    if (h > top.h) Object.assign(top, { x: x0 + (i % cols) * cell, z: z0 + Math.floor(i / cols) * cell, h });
  });
  const flag = mesh(
    join([
      new THREE.CylinderGeometry(0.012, 0.012, 0.72, 5).translate(0, 0.36, 0),
      new THREE.BufferGeometry()
        .setFromPoints([[0, 0.7, 0], [0, 0.46, 0], [0.4, 0.57, 0.05]].map(([x, y, z]) => new THREE.Vector3(x, y, z)))
        .setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)),
    ]),
    loose(PAPER),
  );
  flag.position.set(top.x, terrain.surfaceAt(top.x, top.z), top.z);
  flag.castShadow = true;
  // A year without a high point gets no pennant.
  flag.visible = Array.from({ length: terrain.weeks }, (_, w) => terrain.trailAt(w).y).some((y) => y > 2);

  /* ---------- lantern ---------- */
  const lantern = new THREE.Group();
  const dark = keep(new THREE.MeshBasicMaterial({ color: "#1a130e" }));
  const staff = new THREE.CylinderGeometry(0.009, 0.013, 0.72, 5).rotateZ(-0.42).translate(0.17, 0.34, 0.03);
  lantern.add(new THREE.Mesh(keep(staff), dark));
  mesh(climberGeometry(), loose("#4a5b72"), lantern);
  const hanging = new THREE.Group();
  hanging.position.set(0.32, 0.67, 0.03);
  hanging.scale.setScalar(0.72);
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
  lantern.add(hanging);
  root.add(lantern);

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

  /* ---------- sky ---------- */
  const heaven = new THREE.Group();
  root.add(heaven);
  const dome = mesh(
    new THREE.SphereGeometry(330, 40, 24),
    new THREE.ShaderMaterial({
      uniforms: { uMoon: { value: MOON }, uStorm: uniforms.uStorm, uGrain: uniforms.uGrain, uFog: uniforms.uFog },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uMoon; uniform float uStorm; uniform sampler2D uGrain; uniform vec3 uFog; varying vec3 v;
      void main() {
        vec3 d = normalize(v);
        float up = max(0.0, d.y);
        vec3 c = mix(uFog * 1.25, vec3(0.0030, 0.0068, 0.0135), smoothstep(0.0, 0.62, up));
        float a = acos(clamp(dot(d, uMoon), -1.0, 1.0));
        float paper = texture2D(uGrain, d.xy * 5.0).r;
        // The moon and its light are a stack of cut discs, like the land.
        float clear = 1.0 - 0.75 * uStorm;
        for (int i = 0; i < 4; i++) {
          float r = 0.43 - float(i) * 0.098;
          float w = r + 0.006 * sin(atan(d.y - uMoon.y, d.x - uMoon.x) * 5.0 + float(i) * 2.0);
          float disc = 1.0 - smoothstep(w - 0.0008, w + 0.0008, a);
          float shadow = smoothstep(w + 0.022, w, a) * (1.0 - disc);
          c *= 1.0 - 0.28 * shadow;
          c += disc * vec3(0.0062, 0.0098, 0.0155) * clear * (0.8 + 0.4 * paper);
        }
        float body = 1.0 - smoothstep(0.0545, 0.0553, a);
        c = mix(c, vec3(0.72, 0.71, 0.66) * (0.78 + 0.32 * paper) * (1.0 - 0.8 * uStorm), body);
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
      uniforms: { uStorm: uniforms.uStorm, uScale: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float size; uniform float uScale; varying float s; void main() { s = size; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale; }`,
      fragmentShader: `uniform float uStorm; varying float s; void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.86, 0.87, 0.84, (1.0 - smoothstep(0.3, 0.5, r)) * min(0.95, 0.35 + s * 0.22) * (1.0 - uStorm)); }`,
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
        uniforms: { uColor: { value: new THREE.Color(color) }, uFog: uniforms.uFog, uGrain: uniforms.uGrain, uStorm: uniforms.uStorm },
        side: THREE.DoubleSide,
        vertexShader: `attribute float rim; varying float d; varying vec3 v; void main() { d = rim; v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uColor; uniform vec3 uFog; uniform sampler2D uGrain; uniform float uStorm; varying float d; varying vec3 v; void main() {
          float w = fwidth(d);
          float grain = texture2D(uGrain, vec2(atan(v.z, v.x) * 7.0, v.y * 0.05)).r;
          vec3 c = uColor * (0.8 + 0.35 * grain);
          c += (1.0 - smoothstep(w, w * 2.2, d)) * vec3(0.03, 0.044, 0.062);
          c = mix(c, uFog, exp(-max(0.0, v.y) * 0.16));
          gl_FragColor = vec4(c * (1.0 - 0.45 * uStorm), 1.0);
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

  /* ---------- moving it ---------- */
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const spot = new THREE.Vector3();
  const step = new THREE.Vector3();
  let time = 0;
  let rise = reduced ? 1 : 0;
  let started = false;
  let swing = 0;
  let lastX = 0;

  function update(shot: ReturnType<Journey>, camera: THREE.PerspectiveCamera, view: View, delta: number) {
    time += delta;
    rise = Math.min(1, rise + delta / 2.8);
    uniforms.uRise.value = rise;
    uniforms.uTime.value = time;

    // The lantern steps up onto each sheet, softened so it climbs instead of jumping.
    const p = terrain.trailAt(shot.week);
    step.set(p.x, terrain.surfaceAt(p.x, p.z), p.z);
    if (!started) {
      spot.copy(step);
      lastX = p.x;
      started = true;
    }
    spot.set(step.x, THREE.MathUtils.damp(spot.y, step.y, 14, delta), step.z);
    const pace = (p.x - lastX) / Math.max(delta, 0.001);
    lastX = p.x;
    swing = THREE.MathUtils.damp(swing, THREE.MathUtils.clamp(-pace * 0.12, -0.45, 0.45), 6, delta);
    const appear = THREE.MathUtils.smoothstep(rise, 0.72, 1);
    lantern.position.copy(spot);
    lantern.position.y += Math.abs(Math.sin(p.x * 9)) * Math.min(0.05, Math.abs(pace) * 0.02);
    // Seen from far away the lantern is drawn a little larger, so it never disappears.
    lantern.scale.setScalar(appear * (1 + shot.wide * 1.3) + 0.0001);
    const ahead = terrain.trailAt(shot.week + 0.3);
    const behind = terrain.trailAt(shot.week - 0.3);
    lantern.rotation.y = -Math.atan2(ahead.z - behind.z, ahead.x - behind.x || 0.001);
    hanging.rotation.z = swing + Math.sin(time * 1.7) * 0.03 * (1 + shot.storm * 5);
    lantern.updateMatrixWorld();
    uniforms.uLamp.value.set(0.32, LAMP_HEIGHT, 0.03).applyMatrix4(lantern.matrixWorld);
    glow.position.copy(uniforms.uLamp.value);
    const flicker = 1 + Math.sin(time * 9.1) * 0.012 + Math.sin(time * 23.7) * 0.01 * (1 + shot.storm * 4);
    uniforms.uLampPower.value = 2.3 * appear * flicker;
    uniforms.uLampReach.value = 1 + shot.wide * 0.9;
    glowMaterial.uniforms.uSize.value = 7 + shot.wide * 8;
    uniforms.uWalked.value = shot.walked;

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
    uniforms.uFogStart.value = shot.far * 1.02;
    uniforms.uFogDepth.value = 24 + shot.wide * 8;
    starMaterial.uniforms.uScale.value = Math.min(2, window.devicePixelRatio) * 1.15;

    // Slide the picture inside the frame: right on wide screens and up on phones, leaving room for words.
    const { width, height, tall } = view;
    camera.setViewOffset(width, height, tall ? 0 : -width * (0.15 - 0.09 * shot.wide), tall ? height * (0.17 - 0.05 * shot.wide) : -height * 0.17 * shot.wide, width, height);
  }

  return { root, update, dispose: () => trash.forEach((thing) => thing.dispose()) };
}
