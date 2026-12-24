// The one you follow up the mountain: a small paper person with a face, a backpack and arms that do things.
import * as THREE from "three";
import { join } from "./props";

export type Pose = {
  /** Steps per second-ish; 0 stands still. */
  pace: number;
  /** Each from 0 to 1. */
  hang?: number;
  cheer?: number;
  wave?: number;
  shout?: number;
  raise?: number;
  pull?: number;
  shiver?: number;
};
export type Paint = (color: string, more?: THREE.MeshLambertMaterialParameters) => THREE.Material;

const damp = THREE.MathUtils.damp;

export function createClimber(paint: Paint, keep: <T extends { dispose: () => void }>(thing: T) => T, look: { coat: string; hat: string; pack: boolean }) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const add = (geometry: THREE.BufferGeometry, color: string, parent: THREE.Object3D = body, glow = 0.16) => {
    const m = new THREE.Mesh(keep(geometry), keep(paint(color, { emissive: new THREE.Color(color).multiplyScalar(glow) })));
    parent.add(m);
    return m;
  };
  const limb = (x: number, y: number, z: number, parts: [THREE.BufferGeometry, string][], parent: THREE.Object3D) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    parts.forEach(([geometry, color]) => add(geometry, color, pivot));
    parent.add(pivot);
    return pivot;
  };

  // Faces along +x, about one unit tall.
  const legs = [0.075, -0.075].map((z) =>
    limb(0, 0.27, z, [
      [new THREE.CylinderGeometry(0.052, 0.048, 0.2, 7).translate(0, -0.1, 0), "#38507a"],
      [new THREE.BoxGeometry(0.17, 0.08, 0.105).translate(0.028, -0.23, 0), "#7a4a35"],
    ], root),
  );
  add(new THREE.CylinderGeometry(0.115, 0.19, 0.34, 9).translate(0, 0.39, 0), look.coat);
  add(new THREE.CylinderGeometry(0.193, 0.2, 0.035, 9).translate(0, 0.235, 0), "#fff3d6");
  add(new THREE.TorusGeometry(0.105, 0.042, 6, 12).rotateX(Math.PI / 2).translate(0, 0.565, 0), look.hat);
  const arms = [0.155, -0.155].map((z) =>
    limb(0, 0.52, z, [
      [new THREE.CylinderGeometry(0.044, 0.052, 0.23, 7).translate(0, -0.115, 0), look.coat],
      [new THREE.IcosahedronGeometry(0.058, 1).translate(0, -0.255, 0), "#fff3d6"],
    ], body),
  );

  const hand = new THREE.Group();
  hand.position.set(0.01, -0.28, 0.03);
  arms[0].add(hand);

  const head = new THREE.Group();
  head.position.set(0, 0.73, 0);
  body.add(head);
  add(new THREE.IcosahedronGeometry(0.175, 3), "#f6c79c", head, 0.2);
  add(join([0.07, -0.07].map((z) => new THREE.IcosahedronGeometry(0.024, 1).scale(0.6, 1.25, 1).translate(0.167, 0.012, z))), "#17202e", head, 0);
  add(join([0.112, -0.112].map((z) => new THREE.IcosahedronGeometry(0.03, 1).scale(0.4, 0.7, 1).translate(0.138, -0.045, z))), "#ff8f73", head, 0.3);
  add(new THREE.IcosahedronGeometry(0.026, 1).translate(0.18, -0.025, 0), "#eea578", head, 0.2);
  const smile = add(new THREE.TorusGeometry(0.042, 0.0095, 5, 10, Math.PI).rotateZ(Math.PI).rotateY(Math.PI / 2).translate(0.158, -0.062, 0), "#7a2f2a", head, 0);
  add(new THREE.SphereGeometry(0.19, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(-0.012, 0.035, 0), look.hat, head);
  add(new THREE.CylinderGeometry(0.196, 0.196, 0.055, 12).translate(-0.012, 0.05, 0), "#fff3d6", head);
  add(new THREE.IcosahedronGeometry(0.058, 1).translate(-0.012, 0.25, 0), "#fff3d6", head);

  if (look.pack) {
    add(new THREE.BoxGeometry(0.17, 0.3, 0.27).translate(-0.215, 0.43, 0), "#4e8f7c");
    add(new THREE.BoxGeometry(0.05, 0.12, 0.18).translate(-0.315, 0.38, 0), "#3c7565");
    add(new THREE.CylinderGeometry(0.062, 0.062, 0.33, 9).rotateX(Math.PI / 2).translate(-0.215, 0.64, 0), "#c9adf0");
  }

  let stride = 0;
  const now = { near: 0, far: 0, near2: 0, far2: 0, lean: 0, hang: 0 };

  function pose(p: Pose, time: number, delta: number) {
    const { pace, hang = 0, cheer = 0, wave = 0, shout = 0, raise = 0, pull = 0, shiver = 0 } = p;
    const walking = Math.min(1, pace) * (1 - hang);
    stride += delta * (4 + Math.min(pace, 2.4) * 6) * (walking > 0.05 ? 1 : 0);
    const swing = Math.sin(stride) * 0.75 * walking;
    now.hang = damp(now.hang, hang, 12, delta);
    legs.forEach((leg, i) => {
      const side = i ? -1 : 1;
      leg.rotation.z = swing * side * (1 - now.hang) + now.hang * (0.55 + 0.35 * Math.sin(time * 7 + i * 2));
    });
    const bob = Math.sin(time * 9);
    // Arms: 0 hangs down, about 3 points straight up. The near hand usually holds the lantern.
    const near = Math.max(hang * 3.05, cheer * (2.75 + bob * 0.3), raise * 2.6, pull * (1.5 + 0.3 * Math.sin(time * 6)), shout * 2.35, look.pack ? 1.15 : 0);
    const far = Math.max(hang * 3.05, cheer * (2.75 - bob * 0.3), wave * 2.8, pull * (1.3 - 0.3 * Math.sin(time * 6)), shout * 2.35, -9);
    now.near = damp(now.near, near, 11, delta);
    now.far = damp(now.far, far > 0.05 ? far : -swing, 11, delta);
    now.near2 = damp(now.near2, shout * -0.45 + cheer * 0.8, 11, delta);
    now.far2 = damp(now.far2, shout * 0.45 - cheer * 0.6 + wave * (-0.35 + 0.45 * Math.sin(time * 8)), 14, delta);
    arms[0].rotation.set(now.near2, 0, now.near);
    arms[1].rotation.set(now.far2, 0, now.far);
    // Short arms, so they stretch a little to reach over the hat.
    arms.forEach((arm) => (arm.scale.y = 1 + now.hang * 0.75));
    now.lean = damp(now.lean, -0.1 * walking - 0.12 * Math.max(0, pace - 1) - shout * 0.14 + pull * 0.32, 8, delta);
    body.rotation.z = now.lean + now.hang * 0.18 * Math.sin(time * 3);
    body.position.y = Math.abs(Math.sin(stride)) * 0.045 * walking + cheer * Math.abs(Math.sin(time * 6)) * 0.13 + 0.006 * Math.sin(time * 2.2);
    legs.forEach((leg) => (leg.position.y = 0.27 + cheer * Math.abs(Math.sin(time * 6)) * 0.13));
    body.position.z = shiver * Math.sin(time * 46) * 0.011;
    head.rotation.y = 0.13 * Math.sin(time * 0.8) * (1 - walking);
    head.rotation.z = shout * 0.25 + raise * 0.22 + 0.03 * Math.sin(time * 1.6);
    smile.scale.setScalar(1 + 0.9 * Math.max(shout, cheer * 0.7, hang * 0.8));
  }

  return { root, body, hand, arm: arms[0], pose };
}
