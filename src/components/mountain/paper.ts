// The paper itself: grain, cut edges, contact shadows, lantern light and fog,
// added to three's Lambert material so moonlight and its shadows keep working.
import * as THREE from "three";
import { TRAIL_LENGTH, type Terrain } from "@/lib/terrain";

export type PaperUniforms = ReturnType<typeof paperUniforms>;

/** Tiling paper: soft blotches, fine tooth and a few long fibres. */
function grainTexture() {
  const size = 256;
  let seed = 11;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  const values = new Float32Array(size * size);
  for (const [cells, amount] of [[8, 0.2], [32, 0.2], [128, 0.32]]) {
    const lattice = Float32Array.from({ length: cells * cells }, random);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells;
        const gy = (y / size) * cells;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);
        const at = (a: number, b: number) => lattice[((iy + b) % cells) * cells + ((ix + a) % cells)];
        const u = gx - ix;
        const v = gy - iy;
        values[y * size + x] +=
          amount * (at(0, 0) * (1 - u) * (1 - v) + at(1, 0) * u * (1 - v) + at(0, 1) * (1 - u) * v + at(1, 1) * u * v);
      }
    }
  }
  for (let i = 0; i < 420; i++) {
    let x = random() * size;
    let y = random() * size;
    let angle = random() * Math.PI * 2;
    const shade = (random() - 0.4) * 0.3;
    for (let s = 0; s < 10 + random() * 26; s++) {
      values[(Math.floor(y + size) % size) * size + (Math.floor(x + size) % size)] += shade;
      angle += (random() - 0.5) * 0.35;
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
  }
  const pixels = new Uint8Array(size * size * 4);
  values.forEach((v, i) => pixels.fill(Math.min(255, Math.max(0, v * 340)), i * 4, i * 4 + 4));
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * What the shader needs to know about the land.
 * First texture: height, distance to the trail, openness, slope. Second: how far along the trail, by length.
 */
function landTextures(terrain: Terrain) {
  const { cols, rows, cell, x0, z0, data } = terrain.grid;
  const out = new Uint16Array(cols * rows * 4);
  const lengths = new Uint16Array(cols * rows * 4);
  const half = THREE.DataUtils.toHalfFloat;
  const samples = 900;
  const path = Array.from({ length: samples + 1 }, (_, i) => {
    const p = terrain.trailAt((i / samples) * Math.max(1, terrain.weeks - 1));
    return p;
  });
  const walked = [0];
  for (let i = 1; i <= samples; i++) {
    walked.push(walked[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  }
  const at = (c: number, r: number) =>
    Math.max(0, data[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))]);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + c * cell;
      const z = z0 + r * cell;
      let near = 9;
      // No trail down into a gap: that part is crossed in the air.
      const week = (x / TRAIL_LENGTH + 0.5) * (terrain.weeks - 1);
      const missing = terrain.route.gaps.some(({ from, to }) => week > from && week < to);
      let along = 0;
      const middle = Math.round((x / TRAIL_LENGTH + 0.5) * samples);
      const abreast = path[Math.min(samples, Math.max(0, middle))];
      // The shader only looks within 1.4 of the trail, so far cells need no search.
      const close = Math.abs(abreast.z - z) < 5;
      for (let k = Math.max(0, middle - 55); !missing && close && k <= Math.min(samples, middle + 55); k++) {
        const d = Math.hypot(path[k].x - x, path[k].z - z);
        if (d < near) {
          near = d;
          along = walked[k];
        }
      }
      const h = at(c, r);
      let shut = 0;
      for (let d = 0; h > 0 && d < 8; d++) {
        const angle = (d / 8) * Math.PI * 2;
        let rise = 0;
        for (const reach of [4, 9, 16]) {
          const dh = at(c + Math.round(Math.cos(angle) * reach), r + Math.round(Math.sin(angle) * reach)) - h;
          rise = Math.max(rise, dh / (reach * cell));
        }
        shut += rise / Math.sqrt(1 + rise * rise);
      }
      const slope = Math.hypot(at(c + 1, r) - at(c - 1, r), at(c, r + 1) - at(c, r - 1)) / (2 * cell);
      const i = (r * cols + c) * 4;
      out[i] = half(data[r * cols + c]);
      out[i + 1] = half(near);
      out[i + 2] = half(1 - shut / 8);
      out[i + 3] = half(slope);
      lengths.fill(half(along), i, i + 4);
    }
  }
  return [out, lengths].map((data) => {
    const texture = new THREE.DataTexture(data, cols, rows, THREE.RGBAFormat, THREE.HalfFloatType);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  });
}

export function paperUniforms(terrain: Terrain) {
  const { grid, step, peak } = terrain;
  const [land, along] = landTextures(terrain);
  return {
    uLand: { value: land },
    uAlong: { value: along },
    uGrain: { value: grainTexture() },
    uBox: { value: new THREE.Vector4(grid.x0, grid.z0, (grid.cols - 1) * grid.cell, (grid.rows - 1) * grid.cell) },
    uCell: { value: new THREE.Vector2(grid.cols, grid.rows) },
    uStep: { value: step },
    uPeak: { value: peak },
    uTrailLength: { value: TRAIL_LENGTH },
    uLamp: { value: new THREE.Vector3() },
    uLampPower: { value: 1 },
    uLampReach: { value: 1 },
    uWalked: { value: 0 },
    uStorm: { value: 0 },
    uRise: { value: 1 },
    uTime: { value: 0 },
    uFog: { value: new THREE.Color("#12213a") },
    /** Height of the sea of clouds, and how thick it is. */
    uMist: { value: 0 },
    uMistDepth: { value: 0.5 },
    uDawn: { value: 0 },
    /** 1 at the end, when the whole route lights up. */
    uGlory: { value: 0 },
    uFogStart: { value: 14 },
    uFogDepth: { value: 60 },
  };
}

/** Lets the sheets settle into place from the bottom up when the model first appears. */
const RISE = /* glsl */ `
  float settle = clamp(uRise * 1.7 - 0.7 * clamp(world.y / uPeak, 0.0, 1.0), 0.0, 1.0);
  world.y *= 1.0 - pow(1.0 - settle, 3.0);
`;

/** The table is paper too: wide shallow sheets stepping down and away from the land. */
const SEA = /* glsl */ `
        vec2 q = (vWorld.xz - uBox.xy - uBox.zw * 0.5) / (uBox.zw * 0.5);
        q += 0.1 * vec2(sin(vWorld.z * 0.21 + 1.0) + 0.5 * sin(vWorld.z * 0.53), sin(vWorld.x * 0.19) + 0.6 * sin(vWorld.x * 0.47 + 2.0) + 0.2 * sin(vWorld.x * 1.1));
        float rings = max(0.0, pow(pow(abs(q.x), 2.6) + pow(abs(q.y), 2.6), 0.3846) - 0.98) * 3.4;
        float ring = min(floor(rings), 6.0);
        float past = rings < 7.0 ? fract(rings) : 1.0;
        float line = fwidth(rings);
        diffuseColor.rgb *= pow(0.8, ring) * (1.0 - (ring > 0.0 ? 0.5 * exp(-past / 0.07) : 0.0));
        diffuseColor.rgb *= 1.0 + 0.55 * smoothstep(1.0 - 2.5 * line, 1.0 - line, past) * step(rings, 6.99);
`;

export type PaperKind = "sheets" | "ground" | "loose";

/**
 * `sheets` are the cut stack, `ground` is the table paper below it, and `loose` is everything
 * standing on the model: trees, the tent, clouds.
 */
export function paperMaterial(uniforms: PaperUniforms, kind: PaperKind, options: THREE.MeshLambertMaterialParameters = {}) {
  const material = new THREE.MeshLambertMaterial(options);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uRise; uniform float uPeak;
        varying vec3 vWorld; varying vec3 vFace;`,
      )
      .replace(
        "#include <project_vertex>",
        `vec4 world = vec4(transformed, 1.0);
        vec3 face = objectNormal;
        #ifdef USE_INSTANCING
          world = instanceMatrix * world;
          face = mat3(instanceMatrix) * face;
        #endif
        world = modelMatrix * world;
        vFace = mat3(modelMatrix) * face;
        vWorld = world.xyz;
        ${kind === "loose" ? "" : RISE}
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform sampler2D uLand; uniform sampler2D uAlong; uniform sampler2D uGrain;
        uniform vec4 uBox; uniform vec2 uCell; uniform float uStep; uniform float uPeak; uniform float uTrailLength;
        uniform vec3 uLamp; uniform float uLampPower; uniform float uLampReach; uniform float uWalked;
        uniform float uStorm; uniform float uTime; uniform vec3 uFog; uniform float uMist; uniform float uMistDepth; uniform float uDawn; uniform float uGlory; uniform float uFogStart; uniform float uFogDepth;
        varying vec3 vWorld; varying vec3 vFace;
        vec4 land(vec2 p) {
          vec2 uv = ((p - uBox.xy) / uBox.zw * (uCell - 1.0) + 0.5) / uCell;
          return texture2D(uLand, uv);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 face = normalize(vFace);
        float flatness = step(0.7, abs(face.y));
        vec2 grainAt = flatness > 0.5 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y);
        float sheet = floor(vWorld.y / uStep + 0.02);
        ${kind === "ground" ? SEA : ""}
        // Every sheet is cut from another part of the roll.
        grainAt += vec2(sheet * 0.37, sheet * 0.71);
        float tooth = texture2D(uGrain, grainAt * 0.36).r;
        float blotch = texture2D(uGrain, grainAt * 0.045 + 0.3).r;
        diffuseColor.rgb *= 0.8 + 0.28 * tooth + 0.12 * blotch;`,
      )
      .replace(
        "vec3 outgoingLight =",
        `
        vec4 ground = land(vWorld.xz);
        float contact = 1.0;
        float open = 1.0;
        float cut = 0.0;
        ${
          kind === "loose"
            ? ""
            : `
        if (flatness > 0.5) {
          // How far away the next sheet up begins; paper darkens where another sheet rests on it.
          float away = (vWorld.y + 0.5 * uStep - ground.r) / max(ground.a, 0.12);
          contact = 1.0 - 0.52 * exp(-max(away, 0.0) / 0.09) - 0.16 * exp(-max(away, 0.0) / 0.4);
        } else {
          float up = fract(vWorld.y / uStep + 0.001);
          cut = smoothstep(0.78, 0.9, up);
          contact = 0.62 + 0.38 * up;
        }
        open = mix(0.4, 1.0, smoothstep(0.55, 1.0, ground.b));`
        }
        reflectedLight.directDiffuse *= (flatness > 0.5 ? mix(1.0, contact, 0.55) : contact * 0.7) * (1.0 - 0.6 * uStorm);
        reflectedLight.indirectDiffuse *= contact * open * (1.0 - 0.35 * uStorm);
        reflectedLight.indirectDiffuse += cut * diffuseColor.rgb * 0.05;

        // The lantern, with soft shadows found by walking over the land towards it.
        vec3 toLamp = uLamp - vWorld;
        float d2 = dot(toLamp, toLamp);
        float reach = uLampReach * uLampReach;
        float lamp = uLampPower * exp(-d2 / (26.0 * reach)) / (0.55 + d2 / reach);
        if (lamp > 0.004) {
          vec3 dir = toLamp / sqrt(d2);
          float facing = dot(face, dir);
          ${kind === "loose" ? "facing = abs(facing);" : ""}
          lamp = min(lamp, 1.7) * max(0.0, (facing + 0.22) / 1.22);
          float lit = 1.0;
          float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 from = vWorld + face * 0.1;
          for (int i = 0; i < 9; i++) {
            float s = (float(i) + 0.4 + 0.6 * jitter) / 10.0;
            vec3 q = mix(from, uLamp, s);
            lit = min(lit, 1.0 - clamp((land(q.xz).r - q.y - 0.04) * 3.2, 0.0, 1.0));
          }
          lamp *= mix(0.07, 1.0, lit);
          reflectedLight.directDiffuse += diffuseColor.rgb * mix(vec3(1.0, 0.47, 0.15), vec3(1.0, 0.66, 0.34), exp(-d2 / (3.0 * reach))) * lamp * mix(contact, 1.0, 0.35) * (1.0 + 0.5 * cut);
        }
        ${
          kind === "sheets"
            ? `
        // The trail is sewn into the paper: dull thread ahead, glowing thread behind the lantern.
        float along = vWorld.x / uTrailLength + 0.5;
        if (ground.g < 1.4 && along > -0.001 && along < 1.001) {
          float px = fwidth(ground.g) + 0.0005;
          float width = 0.034 + 0.35 * px;
          float thread = 1.0 - smoothstep(width - px, width + px, ground.g);
          float stitch = texture2D(uAlong, ((vWorld.xz - uBox.xy) / uBox.zw * (uCell - 1.0) + 0.5) / uCell).r * 3.1;
          float beat = fract(stitch);
          float gap = fwidth(stitch);
          thread *= mix(smoothstep(0.0, 0.08, beat) * (1.0 - smoothstep(0.62, 0.7, beat)), 0.62, clamp(gap * 1.5 - 0.3, 0.0, 1.0));
          float done = 1.0 - smoothstep(uWalked - 0.002, uWalked + 0.001, along);
          float fresh = mix(mix(0.45, 1.0, exp(-(uWalked - along) * 9.0)), 1.9, uGlory);
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, reflectedLight.directDiffuse * 1.2 + vec3(0.2, 0.21, 0.22), thread * (1.0 - done) * (0.25 + 0.75 * flatness));
          totalEmissiveRadiance += done * fresh * (vec3(1.5, 0.72, 0.24) * thread + diffuseColor.rgb * vec3(0.5, 0.2, 0.055) * exp(-ground.g * mix(5.0, 3.2, uGlory)));
        }`
            : ""
        }
        vec3 outgoingLight =`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
        // Morning sun on everything that looks towards it.
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.5, 0.26) * uDawn * (0.1 + 0.5 * max(0.0, dot(face, normalize(vec3(0.62, 0.42, 0.2)))));
        // Night mist: thicker far away and in the valleys.
        float seen = distance(cameraPosition, vWorld);
        float drift = texture2D(uGrain, vWorld.xz * 0.006 + uTime * 0.0012).r;
        float haze = 1.0 - exp(-max(0.0, seen - uFogStart) / uFogDepth * (1.0 + 1.6 * uStorm));
        float low = exp(-max(0.0, vWorld.y - uMist) * 0.75) * smoothstep(0.35, 1.2, seen / uFogStart) * (0.35 + 0.8 * drift);
        outgoingLight = mix(outgoingLight, uFog * (1.0 - 0.72 * uStorm), clamp(haze + low * uMistDepth * (1.0 - haze), 0.0, 1.0));
        // Roll bright paper off gently instead of clipping it.
        outgoingLight = outgoingLight / (1.0 + max(vec3(0.0), outgoingLight - 0.55) * 0.55);
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `paper-${kind}`;
  return material;
}
