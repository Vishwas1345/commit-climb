// The person who lifts the trophy on the last card. Made of the same soft shapes as the room.
import * as THREE from "three";

type Kit = {
  add: (geometry: THREE.BufferGeometry, material: THREE.Material | string, parent: THREE.Object3D, x?: number, y?: number, z?: number) => THREE.Mesh;
  box: (w: number, h: number, d: number, round?: number) => THREE.BufferGeometry;
  ball: (r: number) => THREE.BufferGeometry;
};

const SKIN = "#c98a5e";
const HAIR = "#2b2130";
const TOP = "#ff8168";
const TROUSERS = "#2f4a6d";
const INK = "#0e1a2b";
const UP = new THREE.Vector3(0, 1, 0);

/** Shoulder, elbow and hand on the right side; the left is its mirror. First with the trophy at the chest, then above the head. */
const LOW = [[0.33, 1.27, 0], [0.56, 0.98, 0.2], [0.23, 1.0, 0.56]].map((p) => new THREE.Vector3(...p));
const HIGH = [[0.33, 1.32, 0], [0.7, 1.72, 0.05], [0.25, 2.42, 0.1]].map((p) => new THREE.Vector3(...p));

/** Stands on the floor at 0 and looks towards +z. */
export function createChampion(parent: THREE.Object3D, trophy: THREE.Object3D, { add, box, ball }: Kit) {
  const body = new THREE.Group();
  parent.add(body);

  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0.66, 0);
    body.add(leg);
    add(new THREE.CapsuleGeometry(0.135, 0.36, 8, 20), TROUSERS, leg, 0, -0.24, 0);
    add(box(0.26, 0.15, 0.42, 0.07), "#ffffff", leg, side * 0.01, -0.58, 0.07);
    add(box(0.27, 0.05, 0.43, 0.02), "#7cc0f0", leg, side * 0.01, -0.635, 0.07);
    return leg;
  });
  const chest = add(new THREE.CapsuleGeometry(0.32, 0.4, 12, 32), TOP, body, 0, 1.03, 0);
  chest.scale.set(1.08, 1, 0.82);
  add(new THREE.TorusGeometry(0.29, 0.05, 12, 36), "#e96a52", body, 0, 0.7, 0).rotation.x = Math.PI / 2;
  body.children[body.children.length - 1].scale.set(1.08, 0.82, 1);
  // Hood, resting on the shoulders
  const hood = add(new THREE.TorusGeometry(0.21, 0.09, 14, 32), "#e96a52", body, 0, 1.43, -0.03);
  hood.rotation.x = Math.PI / 2 - 0.2;

  const head = new THREE.Group();
  head.position.set(0, 1.5, 0);
  body.add(head);
  add(ball(0.36), SKIN, head, 0, 0.33, 0).scale.set(1, 0.98, 0.94);
  for (const side of [-1, 1]) {
    add(ball(0.075), SKIN, head, side * 0.35, 0.29, 0);
    // Big headphones, because of course
    add(new THREE.CylinderGeometry(0.115, 0.115, 0.09, 28).rotateZ(Math.PI / 2), "#74d3aa", head, side * 0.39, 0.31, 0);
    add(ball(0.07), "#f0a07a", head, side * 0.2, 0.2, 0.265).scale.set(1, 0.6, 0.35);
    const brow = add(box(0.1, 0.025, 0.03, 0.012), HAIR, head, side * 0.13, 0.475, 0.318);
    brow.rotation.z = side * -0.15;
  }
  const eyes = [-1, 1].map((side) => add(ball(0.038), INK, head, side * 0.13, 0.36, 0.322));
  add(ball(0.034), "#b87850", head, 0, 0.285, 0.345);
  const smile = add(new THREE.CircleGeometry(0.095, 24, Math.PI, Math.PI), "#7a2632", head, 0, 0.225, 0.337);
  smile.rotation.x = 0.16;
  smile.castShadow = false;
  // Hair: a cap over the back and top, and a few tufts in front
  const cap = add(new THREE.SphereGeometry(0.385, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), HAIR, head, 0, 0.36, -0.035);
  cap.rotation.x = -0.42;
  [[-0.2, 0.6, 0.2, 0.12], [-0.06, 0.65, 0.24, 0.13], [0.1, 0.64, 0.23, 0.13], [0.23, 0.57, 0.18, 0.11], [0.02, 0.73, 0.06, 0.14]].forEach(([x, y, z, r]) =>
    add(ball(r), HAIR, head, x, y, z).scale.set(1.15, 0.75, 1),
  );
  const band = add(new THREE.TorusGeometry(0.41, 0.032, 12, 36, Math.PI), "#ffffff", head, 0, 0.33, 0);
  band.scale.y = 1.04;

  const arms = [-1, 1].map((side) => ({
    side,
    parts: [0, 1].map((i) => add(new THREE.CylinderGeometry(i ? 0.09 : 0.115, i ? 0.105 : 0.13, 1, 20), TOP, body)),
    elbow: add(ball(0.112), TOP, body),
    shoulder: add(ball(0.13), TOP, body),
    hand: add(ball(0.1), SKIN, body),
  }));
  trophy.scale.setScalar(0.86);
  body.add(trophy);

  const points = LOW.map(() => new THREE.Vector3());
  const along = new THREE.Vector3();
  /** A round bar from one point to the next. */
  const reach = (bar: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
    along.subVectors(to, from);
    bar.position.addVectors(from, to).multiplyScalar(0.5);
    bar.scale.y = along.length();
    bar.quaternion.setFromUnitVectors(UP, along.normalize());
  };

  /** `since` is the time in seconds since they appeared. */
  return function move(since: number, time: number, still: boolean) {
    const lift = still ? 1 : THREE.MathUtils.smootherstep(since, 0.55, 1.25);
    // Three happy jumps, then an easy bounce.
    const joy = still ? 0 : THREE.MathUtils.smoothstep(since, 1.0, 1.3) * (1 - THREE.MathUtils.smoothstep(since, 3.0, 3.6));
    const jump = Math.abs(Math.sin((since - 1.05) * 5)) * joy;
    const sway = still ? 0 : Math.sin(time * 2.1) * lift;
    body.position.y = jump * 0.3;
    body.scale.y = 1 - (1 - jump) * joy * 0.05 + sway * 0.006;
    body.rotation.z = sway * 0.022;
    head.rotation.set(-0.12 * lift + 0.1 * (1 - lift), sway * 0.09, sway * 0.03);
    legs.forEach((leg, i) => {
      leg.rotation.x = jump * (i ? 0.45 : -0.3);
      leg.rotation.z = (i ? 1 : -1) * (0.04 + jump * 0.12);
    });
    const blink = !still && time % 3.7 < 0.13 ? 0.12 : 1;
    for (const eye of eyes) eye.scale.set(1, 1.25 * blink, 0.6);

    for (const { side, parts, elbow, shoulder, hand } of arms) {
      points.forEach((point, i) => {
        point.lerpVectors(LOW[i], HIGH[i], lift);
        // The trophy passes in front of the face, not through it.
        if (i) point.z += Math.sin(lift * Math.PI) * 0.34 * i * 0.6;
        point.x *= side;
      });
      reach(parts[0], points[0], points[1]);
      reach(parts[1], points[1], points[2]);
      shoulder.position.copy(points[0]);
      elbow.position.copy(points[1]);
      hand.position.copy(points[2]);
    }
    trophy.position.set(0, points[2].y - 0.07, points[2].z);
    trophy.rotation.y = sway * 0.12;
  };
}
