// What stands at each stop. Every fact is something you can see happen, not only read.
import * as THREE from "three";
import type { Terrain } from "@/lib/terrain";
import type { SceneId } from "@/lib/types";
import { createClimber, type Paint } from "./climber";
import { randomFrom } from "./groves";
import { join } from "./props";
import type { Stop, Values } from "./route";

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
type Keep = <T extends { dispose: () => void }>(thing: T) => T;

/** What a set is told every frame. */
export type Now = {
  time: number;
  delta: number;
  /** Trail position, in weeks. */
  week: number;
  /** 0 far away, 1 while its card is on screen. */
  here: number;
  /** Seconds since the climber got here. */
  since: number;
  /** The guess about the top repo has been made. */
  solved: boolean;
  climber: THREE.Vector3;
};
type Set = (now: Now) => void;

/** Quick start, small bounce, for things that pop in. */
const pop = (t: number) => {
  const x = clamp(t, 0, 1);
  return x === 0 ? 0 : 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
};

export function createSets(
  terrain: Terrain,
  stops: Stop[],
  { root, paint, keep, tall, turns, avatarUrl }: {
    root: THREE.Group;
    paint: Paint;
    keep: Keep;
    tall: boolean;
    /** Camera turn at each stop, so signs face the reader. */
    turns: number[];
    avatarUrl?: string;
  },
) {
  const random = randomFrom(71);
  const glowing = (color: string) => keep(new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material | string, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(
      keep(geometry),
      typeof material === "string" ? keep(paint(material, { emissive: new THREE.Color(material).multiplyScalar(0.1) })) : material,
    );
    parent.add(m);
    return m;
  };

  /** A line of type as a flat sign. Drawn again once the site's font has arrived. */
  const sign = (text: string, parent: THREE.Object3D, o: { ink?: string; back?: string; height: number; most?: number }) => {
    const canvas = document.createElement("canvas");
    const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    const font = '600 88px "Fredoka", system-ui, sans-serif';
    const texture = keep(new THREE.CanvasTexture(canvas));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide, depthWrite: !!o.back })));
    const draw = (words: string) => {
      pen.font = font;
      canvas.width = Math.ceil(pen.measureText(words).width) + 72;
      canvas.height = 132;
      if (o.back) {
        pen.fillStyle = o.back;
        pen.beginPath();
        pen.roundRect(0, 0, canvas.width, canvas.height, 26);
        pen.fill();
      }
      pen.font = font;
      pen.fillStyle = o.ink ?? "#0e1a2b";
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(words, canvas.width / 2, canvas.height / 2 + 6);
      // The size of a texture is fixed once used, so a new drawing needs a new upload.
      texture.dispose();
      texture.needsUpdate = true;
      const wide = (o.height * canvas.width) / canvas.height;
      const fit = Math.min(1, (o.most ?? 9) / wide);
      m.scale.set(wide * fit, o.height * fit, 1);
    };
    let words = text;
    draw(words);
    document.fonts.load(font).then(() => draw(words), () => {});
    parent.add(m);
    return Object.assign(m, { write: (next: string) => next !== words && draw((words = next)) });
  };

  /** A round picture of a person. Stays plain when the picture cannot be loaded. */
  const portrait = (url: string | undefined, size: number, parent: THREE.Object3D) => {
    const material = keep(new THREE.MeshBasicMaterial({ color: "#ffc24b", side: THREE.DoubleSide }));
    const m = mesh(new THREE.CircleGeometry(size, 32), material, parent);
    if (url) {
      new THREE.TextureLoader().setCrossOrigin("anonymous").load(
        url,
        (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace;
          material.map = keep(texture);
          material.color.set("#ffffff");
          material.needsUpdate = true;
        },
        undefined,
        () => {},
      );
    }
    return m;
  };

  /** A pennant with a face on it, on a pole. `wind` waves it. */
  const banner = (url: string | undefined, parent: THREE.Object3D, height: number, color: string) => {
    mesh(new THREE.CylinderGeometry(0.018, 0.022, height, 6).translate(0, height / 2, 0), "#7a4a35", parent);
    const cloth = new THREE.Group();
    cloth.position.y = height - 0.24;
    parent.add(cloth);
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.22);
    for (const [x, y] of [[0.72, -0.22], [0.58, 0], [0.72, 0.22], [0, 0.22]]) shape.lineTo(x, y);
    mesh(new THREE.ShapeGeometry(shape), color, cloth);
    for (const side of [1, -1]) {
      const face = portrait(url, 0.165, cloth);
      face.position.set(0.27, 0, side * 0.012);
      if (side < 0) face.rotation.y = Math.PI;
    }
    return (time: number) => cloth.rotation.set(0, Math.sin(time * 2.4) * 0.28, Math.sin(time * 3.1) * 0.05);
  };

  /** A place beside a stop, turned to the camera: x to the right, z to the viewer. */
  const place = (i: number, x: number, z: number) => {
    const group = new THREE.Group();
    const turn = (turns[i] * Math.PI) / 180;
    const at = terrain.trailAt(stops[i].week);
    const right = x * (tall ? 0.72 : 1);
    group.position.set(at.x + Math.cos(turn) * right + Math.sin(turn) * z, 0, at.z - Math.sin(turn) * right + Math.cos(turn) * z);
    group.position.y = terrain.surfaceAt(group.position.x, group.position.z);
    // Never sunk into a slope or floating over one.
    group.position.y = clamp(group.position.y, at.y - 0.2, at.y + 0.35);
    group.rotation.y = turn;
    root.add(group);
    return group;
  };
  const count = (n: string | number) => Number(n).toLocaleString("en-US");

  const makers: Partial<Record<SceneId, (v: Values, i: number) => Set>> = {
    hello: (_, i) => {
      const group = place(i, 1, 0.45);
      mesh(join([0, 1, 2].map((k) => new THREE.CylinderGeometry(0.035, 0.035, 0.42, 6).rotateZ(1.25).rotateY((k * Math.PI) / 1.5).translate(0, 0.07, 0))), "#7a4a35", group);
      const flames = ["#ff8f3a", "#ffc24b", "#fff3d6"].map((color, k) => mesh(new THREE.ConeGeometry(0.15 - k * 0.042, 0.46 - k * 0.12, 6).translate(0, 0.27 - k * 0.05, k * 0.03), glowing(color), group));
      return ({ time }) => flames.forEach((flame, k) => flame.scale.set(1 + 0.08 * Math.sin(time * 9 + k), 1 + 0.2 * Math.sin(time * 11 + k * 2), 1));
    },

    repo: (v, i) => {
      const name = String(v.repo).split("/").pop() ?? "";
      const group = place(i, 1.45, -0.55);
      group.scale.setScalar(1.12);
      mesh(join(Array.from({ length: 6 }, (_, k) => new THREE.BoxGeometry(1.5 + (k % 2) * 0.09, 0.15, 0.95 + ((k + 1) % 2) * 0.09).translate(0, 0.09 + k * 0.155, 0))), "#a8694a", group);
      const gable = new THREE.Shape([new THREE.Vector2(-0.76, 0), new THREE.Vector2(0.76, 0), new THREE.Vector2(0, 0.58)]);
      mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.92, bevelEnabled: false }).translate(0, 0.98, -0.46), "#8a5239", group);
      mesh(join([-1, 1].map((s) => new THREE.BoxGeometry(1.12, 0.11, 1.28).rotateZ(-s * 0.652).translate(s * 0.44, 1.34, 0))), "#fdf6e8", group);
      mesh(new THREE.BoxGeometry(0.19, 0.5, 0.19).translate(0.42, 1.68, -0.2), "#8d5a5a", group);
      mesh(new THREE.PlaneGeometry(0.34, 0.3).translate(0.46, 0.55, 0.54), glowing("#ffd98a"), group);
      mesh(join([new THREE.BoxGeometry(0.38, 0.03, 0.03).translate(0.46, 0.55, 0.55), new THREE.BoxGeometry(0.03, 0.34, 0.03).translate(0.46, 0.55, 0.55)]), "#6b3f2c", group);
      mesh(new THREE.PlaneGeometry(0.4, 0.68).translate(-0.2, 0.36, 0.54), glowing("#ffb454"), group);
      const door = new THREE.Group();
      door.position.set(-0.4, 0.36, 0.55);
      group.add(door);
      mesh(new THREE.BoxGeometry(0.4, 0.68, 0.035).translate(0.2, 0, 0), "#4e8f7c", door);
      const board = sign("?", group, { back: "#ffc24b", height: 0.3, most: 1.75 });
      board.position.set(0, 0.98, 0.62);
      const smoke = [0, 1, 2, 3].map(() => mesh(new THREE.IcosahedronGeometry(0.11, 1), "#e9e1d0", group));
      let open = 0;
      return ({ time, delta, solved, week }) => {
        const told = solved || week > stops[i].week + 0.9;
        board.write(told ? name : "?");
        open = damp(open, told ? 1 : 0, 4, delta);
        door.rotation.y = -open * 1.9;
        board.rotation.z = Math.sin(time * 5) * 0.09 * open * (1 - open) * 4;
        smoke.forEach((puff, k) => {
          const t = (time * 0.28 + k / 4) % 1;
          puff.position.set(0.42 + t * 0.4 + Math.sin(time + k) * 0.05, 1.95 + t * 1.3, -0.2);
          puff.scale.setScalar(open * Math.sin(t * Math.PI) * (0.6 + t) + 0.0001);
        });
      };
    },

    language: (v, i) => {
      const group = place(i, 1.05, -0.35);
      mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 7).translate(0, 0.95, 0), "#8a5239", group);
      const boards = [
        { text: String(v.language), back: "#7fd6b0", y: 1.62, tilt: 0.05, height: 0.42 },
        { text: `${v.percent}%`, back: "#ffc24b", y: 1.08, tilt: -0.07, height: 0.36 },
      ].map((b, k) => {
        const m = sign(b.text, group, { back: b.back, height: b.height, most: 1.9 });
        m.position.set(k ? -0.12 : 0.12, b.y, 0.08);
        return { m, ...b };
      });
      return ({ since, time }) => boards.forEach(({ m, tilt }, k) => {
        // Knocked round by the wind, then it settles.
        const swing = Math.exp(-Math.max(0, since - k * 0.25) * 1.6);
        m.rotation.z = tilt + swing * Math.sin(since * 9 + k) * 0.5 + Math.sin(time * 1.4 + k) * 0.015;
      });
    },

    mix: (v, i) => {
      const most = Math.max(Number(v.commits), Number(v.pullRequests), 1);
      const piles = [
        { n: Number(v.commits), color: "#ffc24b", x: 0.85, name: "commits" },
        { n: Number(v.pullRequests), color: "#8cc8f2", x: 1.95, name: "PRs" },
      ].map(({ n, color, x, name }) => {
        const group = place(i, x, -0.4);
        const sheets = Math.max(1, Math.round((n / most) * 18));
        const papers = Array.from({ length: sheets }, (_, k) => {
          const m = mesh(new THREE.BoxGeometry(0.62, 0.082, 0.48), k % 2 ? color : "#fff3d6", group);
          m.rotation.y = (random() - 0.5) * 0.5;
          return m;
        });
        const label = sign(`${count(n)} ${name}`, group, { back: "#fff3d6", height: 0.27, most: 1.15 });
        return { papers, label };
      });
      return ({ since, here }) => piles.forEach(({ papers, label }) => {
        papers.forEach((paper, k) => {
          const t = clamp((since - k * 0.055) * 2.6, 0, 1) * Math.min(1, here * 3);
          paper.position.y = 0.05 + k * 0.088 + (1 - t) * (1 - t) * 2.4;
          paper.scale.setScalar(t + 0.0001);
        });
        label.position.set(0, papers.length * 0.088 + 0.3, 0.1);
        label.scale.z = pop((since - papers.length * 0.055 - 0.3) * 2.5) + 0.0001;
        label.visible = label.scale.z > 0.01;
      });
    },

    clock: (v, i) => {
      const group = place(i, 1.2, -0.45);
      mesh(join([-1, 1].map((s) => new THREE.CylinderGeometry(0.05, 0.05, 0.55, 6).rotateZ(-s * 0.4).translate(s * 0.42, 0.2, 0))), "#8a5239", group);
      const face = new THREE.Group();
      face.position.set(0, 1.12, 0);
      group.add(face);
      mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.16, 28).rotateX(Math.PI / 2), "#ff8f73", face);
      mesh(new THREE.CircleGeometry(0.7, 28).translate(0, 0, 0.09), "#fff3d6", face);
      mesh(join(Array.from({ length: 12 }, (_, k) => new THREE.BoxGeometry(0.045, k % 3 ? 0.08 : 0.15, 0.02).translate(0, 0.58, 0.1).rotateZ((k * Math.PI) / 6))), "#0e1a2b", face);
      mesh(join([-1, 1].map((s) => new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-s * 0.65).translate(s * 0.52, 0.72, 0))), "#ffc24b", face);
      const hands = [[0.36, 0.075], [0.54, 0.045]].map(([long, wide], k) => mesh(new THREE.BoxGeometry(wide, long, 0.02).translate(0, long / 2 - 0.05, 0.12 + k * 0.025), "#0e1a2b", face));
      const hour = Number(v.at);
      return ({ since }) => {
        // Spins through the day, stops at your hour, then rings.
        const done = 1 - Math.pow(1 - clamp(since / 1.8, 0, 1), 3);
        const at = lerp(hour - 24, hour, done);
        hands[0].rotation.z = -(at / 12) * Math.PI * 2;
        hands[1].rotation.z = -at * Math.PI * 2;
        const ring = since > 1.7 && since < 3.6 ? 1 : 0;
        face.rotation.z = ring * Math.sin(since * 50) * 0.06;
        face.position.y = 1.12 + ring * Math.abs(Math.sin(since * 14)) * 0.07;
      };
    },

    words: (v, i) => {
      const text = String(v.message ?? v.word);
      const group = place(i, 0, 0);
      const echoes = [0, 1, 2, 3].map(() => sign(text, group, { ink: "#fff3d6", height: 1, most: 3.4 }));
      const size = echoes.map((echo) => echo.scale.clone());
      document.fonts.ready.then(() => echoes.forEach((echo, k) => size[k].copy(echo.scale)));
      return ({ since, here }) => echoes.forEach((echo, k) => {
        // Out to the far hills and fainter each time.
        const t = ((since * 0.3 + 1 - k * 0.25) % 1 + 1) % 1;
        const shown = since * 0.3 > k * 0.25 ? here : 0;
        echo.position.set(0.55 + t * (tall ? 1.2 : 2.9), 1.05 + t * 1.9, -t * 3.5);
        echo.scale.copy(size[k]).multiplyScalar(0.42 + t * 0.85);
        (echo.material as THREE.MeshBasicMaterial).opacity = shown * Math.min(1, t * 9) * Math.pow(1 - t, 0.8);
      });
    },

    merge: (v, i) => {
      const gap = terrain.route.gaps.find(({ id }) => id === "merge");
      if (gap) {
        const [a, b] = [terrain.trailAt(gap.from - 0.15), terrain.trailAt(gap.to + 0.35)];
        const ends = [new THREE.Vector3(a.x, a.y + ZIP.from, a.z), new THREE.Vector3(b.x, b.y + ZIP.to, b.z)];
        ends.forEach((end, k) => {
          const post = new THREE.Group();
          post.position.set(end.x, k ? b.y : a.y, end.z);
          root.add(post);
          const high = k ? ZIP.to : ZIP.from;
          mesh(join([-1, 1].map((s) => new THREE.CylinderGeometry(0.045, 0.06, high + 0.12, 6).rotateX(s * 0.16).translate(0, high / 2, -s * high * 0.08))), "#8a5239", post);
          mesh(new THREE.IcosahedronGeometry(0.1, 1).translate(0, high + 0.05, 0), "#ff8f73", post);
        });
        const line = new THREE.LineCurve3(ends[0], ends[1]);
        mesh(new THREE.TubeGeometry(line, 1, 0.016, 5), "#fff3d6", root);
      }
      const group = place(i, 1.25, -0.4);
      mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.3, 7).translate(0, 0.65, 0), "#8a5239", group);
      const board = sign("0", group, { back: "#ffc24b", height: 0.52, most: 1.9 });
      board.position.set(0, 1.42, 0.08);
      const value = Number(v.value);
      const unit = `${v.unit}${value === 1 ? "" : "s"}`;
      return ({ since }) => {
        board.write(`${Math.round(value * clamp(since / 0.9, 0, 1))} ${unit}`);
        board.rotation.z = Math.exp(-Math.max(0, since - 0.9) * 3) * Math.sin(since * 22) * 0.12 * (since > 0.9 ? 1 : 0);
      };
    },

    lines: (v) => {
      const gap = terrain.route.gaps.find(({ id }) => id === "lines");
      if (!gap) return () => {};
      const planks = 17;
      const cut = Math.round((Number(v.deleted) / Math.max(1, Number(v.added) + Number(v.deleted))) * planks);
      // Deleted lines are the red planks, spread evenly between the green ones.
      const boards = Array.from({ length: planks }, (_, k) => {
        const red = Math.floor(((k + 1) * cut) / planks) > Math.floor((k * cut) / planks);
        const m = mesh(new THREE.BoxGeometry(0.17, 0.05, 0.86), red ? "#ff7a66" : "#7fd6b0", root);
        const s = (k + 0.5) / planks;
        const week = lerp(gap.from - 0.1, gap.to + 0.1, s);
        const at = terrain.pathAt(week);
        const next = terrain.pathAt(week + 0.05);
        const turn = -Math.atan2(next.z - at.z, next.x - at.x);
        return { m, s, week, turn, spin: random() * 6 - 3, at: new THREE.Vector3(at.x, at.y + sag(s), at.z) };
      });
      for (const side of [0.42, -0.42]) {
        for (const lift of [0.02, 0.5]) {
          const points = boards.map(({ at, turn }) => new THREE.Vector3(at.x + Math.sin(turn) * side, at.y + lift, at.z + Math.cos(turn) * side));
          mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.016, 5), "#e9d3a8", root);
        }
      }
      const posts = [boards[0], boards[planks - 1]].flatMap(({ at, turn }) =>
        [0.42, -0.42].map((side) => new THREE.CylinderGeometry(0.04, 0.05, 0.9, 6).translate(at.x + Math.sin(turn) * side, at.y + 0.2, at.z + Math.cos(turn) * side)));
      mesh(join(posts), "#8a5239", root);
      // Each plank drops in just before you step on it.
      return ({ week }) => boards.forEach(({ m, week: own, at, turn, spin }) => {
        const t = clamp((week + 1.5 - own) / 0.9, 0, 1);
        const fall = Math.pow(1 - t, 2);
        m.position.set(at.x, at.y + fall * 4, at.z);
        m.rotation.set(fall * spin, turn, fall * spin * 0.6);
        m.scale.setScalar(smoothstep(t, 0, 0.35) + 0.0001);
      });
    },

    bestie: (v, i) => {
      const friend = createClimber(paint, keep, { coat: "#7fd6b0", hat: "#c9adf0", pack: false });
      const at = terrain.trailAt(stops[i].week - 0.8);
      friend.root.position.set(at.x, at.y, at.z - 0.35);
      root.add(friend.root);
      const pole = place(i, 1.35, -0.35);
      const wave = banner(String(v.avatarUrl), pole, 1.75, "#7fd6b0");
      const name = sign(String(v.buddy), pole, { back: "#fff3d6", height: 0.27, most: 1.5 });
      name.position.set(0, 0.62, 0.12);
      // The rope runs over the edge, so it has two straight parts.
      const ropes = [0, 1].map(() => mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 5).translate(0, 0.5, 0), "#ffc24b", root));
      const hand = new THREE.Vector3(at.x - 0.24, at.y + 0.5, at.z - 0.1);
      const lip = terrain.trailAt(stops[i].week - 1.2);
      const edge = new THREE.Vector3(lip.x - 0.1, at.y + 0.12, lip.z + 0.32);
      const tied = new THREE.Vector3();
      const up = new THREE.Vector3(0, 1, 0);
      const line = new THREE.Vector3();
      const stretch = (rope: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
        line.subVectors(b, a);
        rope.position.copy(a);
        rope.scale.set(1, Math.max(0.01, line.length()), 1);
        rope.quaternion.setFromUnitVectors(up, line.normalize());
      };
      const cliff = stops[i].week - 1.25;
      return ({ week, time, delta, here, climber }) => {
        const pulling = smoothstep(week, cliff - 1.4, cliff - 0.9) * (1 - smoothstep(week, cliff + 0.15, cliff + 0.4));
        friend.pose({ pace: 0, pull: pulling, cheer: week > cliff + 0.4 ? here : 0 }, time, delta);
        // Looks down at you while pulling, then turns to the viewer.
        const toYou = Math.PI;
        const toReader = -Math.PI / 2 + (turns[i] * Math.PI) / 180 + 0.2;
        friend.root.rotation.y = damp(friend.root.rotation.y, week > cliff + 0.4 ? toReader + Math.PI * 2 : toYou, 5, delta);
        ropes.forEach((rope) => (rope.visible = pulling > 0.05));
        tied.set(climber.x + 0.1, climber.y + 0.5, climber.z + 0.26);
        stretch(ropes[0], hand, edge);
        stretch(ropes[1], edge, tied);
        wave(time);
      };
    },

    reviews: (v, i) => {
      const group = place(i, 1.2, -0.4);
      mesh(join([-1, 1].map((s) => new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6).rotateZ(-s * 0.16).translate(s * 0.4, 0.7, -0.1))), "#8a5239", group);
      mesh(new THREE.BoxGeometry(1.15, 1.2, 0.05).translate(0, 1.2, 0), "#fff3d6", group);
      mesh(join([0, 1, 2, 3].map((k) => new THREE.BoxGeometry(0.8 - (k % 2) * 0.25, 0.055, 0.02).translate(-(k % 2) * 0.125, 1.6 - k * 0.15, 0.035))), "#9fb0c0", group);
      const tick = new THREE.Group();
      tick.position.set(0.2, 0.98, 0.08);
      group.add(tick);
      mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 22).rotateX(Math.PI / 2), "#3fae7d", tick);
      mesh(join([new THREE.BoxGeometry(0.09, 0.2, 0.03).rotateZ(0.8).translate(-0.12, -0.04, 0.04), new THREE.BoxGeometry(0.09, 0.38, 0.03).rotateZ(-0.65).translate(0.06, 0.03, 0.04)]), "#fff3d6", tick);
      const label = sign(`${count(v.total)} ${Number(v.total) === 1 ? "review" : "reviews"}`, group, { back: "#ffc24b", height: 0.28, most: 1.3 });
      label.position.set(0, 0.36, 0.12);
      return ({ since }) => {
        // Comes down like a stamp.
        const t = clamp((since - 0.35) * 4, 0, 1);
        tick.visible = t > 0;
        tick.scale.setScalar(lerp(3, 1, t * t));
        tick.rotation.z = lerp(0.9, 0.12, t);
      };
    },

    busiest: (v, i) => {
      const balls = 46;
      const snow = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(0.34, 1)), keep(paint("#fdf6e8", { emissive: "#2a3448" })), balls);
      snow.frustumCulled = false;
      keep(snow);
      root.add(snow);
      const seeds = Array.from({ length: balls }, () => ({ lag: random(), side: random() * 2 - 1, size: 0.35 + random() * random() * 1.5, beat: random() * 6 }));
      const dummy = new THREE.Object3D();
      const from = stops[i - 1]?.week ?? stops[i].week - 3;
      const to = stops[i].week;
      const board = place(i, 1.35, -0.35);
      mesh(new THREE.CylinderGeometry(0.045, 0.055, 1, 7).translate(0, 0.5, 0), "#8a5239", board);
      sign(`${count(v.total)} in a week!`, board, { back: "#8cc8f2", height: 0.36, most: 1.9 }).position.set(0, 1.1, 0.08);
      return ({ week, time, here }) => {
        const chase = smoothstep(week, from + 0.5, from + 1.1);
        // Once you are safe on the ledge, the snow tips over the edge below you.
        const spill = smoothstep(week, to - 0.9, to + 0.3);
        snow.visible = chase > 0 && week < to + 2;
        if (!snow.visible) return;
        seeds.forEach(({ lag, side, size, beat }, k) => {
          const loop = here > 0.2 ? (time * 0.42 + lag) % 1 : lag;
          const back = 0.75 + loop * 2.2;
          const p = terrain.pathAt(Math.max(0, Math.min(week, to - 0.55) - back));
          const z = p.z - 0.5 + side * (0.6 + loop * 1.2) + spill * (0.8 + (1 - loop) * 4.2);
          const y = terrain.surfaceAt(p.x, z);
          const r = size * 0.34 * chase * (spill > 0.1 ? Math.sin(Math.PI * loop) : 1);
          dummy.position.set(p.x, y + r * 0.8 + Math.abs(Math.sin(time * 5 + beat)) * 0.32 * (1 - lag), z);
          dummy.rotation.set(time * 3 + beat, beat, -time * 5);
          dummy.scale.setScalar(size * chase * (spill > 0.1 ? Math.sin(Math.PI * loop) : 1) + 0.0001);
          dummy.updateMatrix();
          snow.setMatrixAt(k, dummy.matrix);
        });
        snow.instanceMatrix.needsUpdate = true;
      };
    },

    opensource: (v, i) => {
      const flags = clamp(Number(v.projects), 1, 12);
      const group = place(i, tall ? 0.3 : 0.75, -0.75);
      const wide = tall ? 1.35 : 1.7;
      mesh(join([-1, 1].map((s) => new THREE.CylinderGeometry(0.045, 0.06, 2.2, 7).translate(s * wide, 1.1, 0))), "#8a5239", group);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-wide, 2.15, 0), new THREE.Vector3(0, 1.45, 0), new THREE.Vector3(wide, 2.15, 0));
      mesh(new THREE.TubeGeometry(curve, 16, 0.014, 5), "#fff3d6", group);
      const colors = ["#ff8f73", "#ffc24b", "#7fd6b0", "#8cc8f2", "#c9adf0"];
      const size = Math.min(0.36, (wide * 1.7) / flags);
      const cloths = Array.from({ length: flags }, (_, k) => {
        const m = mesh(new THREE.PlaneGeometry(size * 0.84, 0.44).translate(0, -0.23, 0), colors[k % colors.length], group);
        m.position.copy(curve.getPoint((k + 1) / (flags + 1)));
        return m;
      });
      return ({ since, time }) => cloths.forEach((cloth, k) => {
        cloth.scale.setScalar(pop((since - k * 0.11) * 2.4) + 0.0001);
        cloth.rotation.set(Math.sin(time * 3 + k * 0.8) * 0.4, 0, Math.sin(time * 2 + k) * 0.06);
      });
    },

    stars: (v, i) => {
      const total = clamp(Number(v.total), 1, 24);
      const shape = new THREE.Shape(Array.from({ length: 10 }, (_, k) => {
        const r = k % 2 ? 0.46 : 1;
        return new THREE.Vector2(Math.sin((k * Math.PI) / 5) * r, Math.cos((k * Math.PI) / 5) * r);
      }));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: false }).translate(0, 0, -0.12);
      const group = place(i, 0, -1.2);
      const off = new THREE.Color("#4a5a86");
      const on = new THREE.Color("#ffd05e");
      const stars = Array.from({ length: total }, (_, k) => {
        const material = keep(new THREE.MeshBasicMaterial({ color: off }));
        const m = mesh(geometry, material, group);
        // A loose arc over the climber.
        const t = total === 1 ? 0.5 : k / (total - 1);
        const row = total > 12 ? (k % 2) * 0.6 : 0;
        const reach = tall ? 1.25 : 2.1;
        m.position.set((t - 0.5) * 2 * reach + (tall ? 0 : 0.6), 1.55 + Math.sin(t * Math.PI) * 0.95 + row + (k % 3) * 0.13, 0);
        return { m, material };
      });
      const size = clamp(0.24 - total * 0.004, 0.13, 0.2) * (tall ? 0.8 : 1);
      return ({ since, time }) => stars.forEach(({ m, material }, k) => {
        // The lantern lights them one after the other.
        const t = clamp((since - 0.4 - k * (2.2 / total)) * 4, 0, 1);
        material.color.lerpColors(off, on, t);
        m.scale.setScalar(size * (1 + Math.sin(t * Math.PI) * 0.9 + t * 0.08 * Math.sin(time * 3 + k)));
        m.rotation.set(0, (1 - t) * 0.6 + t * Math.PI * 2, Math.sin(time * 0.9 + k) * 0.12);
      });
    },

    fame: (v, i) => {
      const group = place(i, 1.2, -0.35);
      mesh(new THREE.CylinderGeometry(0.42, 0.52, 0.5, 8).translate(0, 0.25, 0), "#8ea3c0", group);
      const cup = new THREE.Group();
      cup.position.y = 0.5;
      group.add(cup);
      mesh(new THREE.LatheGeometry([[0.2, 0], [0.2, 0.06], [0.05, 0.12], [0.05, 0.3], [0.24, 0.46], [0.32, 0.82], [0.28, 0.82]].map(([x, y]) => new THREE.Vector2(x, y)), 14), "#ffc24b", cup);
      mesh(join([-1, 1].map((s) => new THREE.TorusGeometry(0.13, 0.03, 6, 12).translate(s * 0.36, 0.64, 0))), "#ffc24b", cup);
      sign(`${count(v.stars)} stars`, group, { back: "#fff3d6", height: 0.28, most: 1.2 }).position.set(0, 0.26, 0.55);
      return ({ since }) => {
        cup.position.y = 0.5 + Math.abs(Math.sin(since * 7)) * Math.exp(-since * 1.4) * 0.8;
        cup.rotation.y = Math.sin(since * 0.9) * 0.5;
      };
    },
  };

  const live = stops.flatMap(({ id, values }, i) => {
    const make = values && makers[id];
    return make ? [{ set: make(values, i), i }] : [];
  });
  return { live, banner: (parent: THREE.Object3D) => banner(avatarUrl, parent, 1.25, "#ff8f73") };
}

/** Height of the cable above the ground, where it starts and where it ends. */
export const ZIP = { from: 2.5, to: 1.25 };
/** How far the bridge hangs down, 0 to 1 along it. */
export const sag = (s: number) => -0.34 * Math.sin(clamp(s, 0, 1) * Math.PI);
