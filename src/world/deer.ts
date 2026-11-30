import * as THREE from 'three';
import { Kit } from '../items/kit';

// Late-autumn white-tailed deer: grey-brown coat, pale belly, throat, muzzle band and tail underside.
const COAT = 0x86684b;
const PALE = 0xebe3d6;
const DARK = 0x1c1917;
const ANTLER = 0xcdb68f;

type V3 = [number, number, number];

/**
 * A white-tailed buck standing with its head turned toward the house, low-poly like the trees outside.
 * Inches, vertex-coloured. Origin on the ground under the middle of the body; it faces +x, y is up, and its
 * head turns toward -z.
 */
export function deerGeometry(): THREE.BufferGeometry {
  const k = new Kit();

  // Neck, head and antlers turn about the base of the neck.
  const pivot = new THREE.Vector3(13, 36, 0);
  const head = new THREE.Matrix4()
    .makeTranslation(pivot.x, pivot.y, pivot.z)
    .multiply(new THREE.Matrix4().makeRotationY(0.75))
    .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));

  /** Ellipsoid with radii `r` at `c`, optionally tilted, then moved with the head. */
  const blob = (c: V3, r: V3, color: number, m?: THREE.Matrix4, tilt?: THREE.Euler, seg = 10) => {
    const g = new THREE.SphereGeometry(1, seg, Math.max(6, seg - 3));
    g.scale(...r);
    if (tilt) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(tilt));
    g.translate(...c);
    if (m) g.applyMatrix4(m);
    k.add(g, color);
  };
  /** Tapered cylinder from a (radius ra) to b (radius rb). */
  const limb = (a: V3, b: V3, ra: number, rb: number, color: number, m?: THREE.Matrix4, seg = 7) => {
    const A = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(A);
    const len = d.length();
    const g = new THREE.CylinderGeometry(rb, ra, len, seg);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(A.x, A.y, A.z);
    if (m) g.applyMatrix4(m);
    k.add(g, color);
  };

  // Body: barrel, deeper chest, rounded haunch, pale belly and rump.
  blob([0, 32, 0], [20, 9, 6.6], COAT);
  blob([11, 32.5, 0], [9, 9.6, 6.8], COAT);
  blob([-12, 33, 0], [9.5, 9.5, 6.8], COAT);
  blob([1, 27.4, 0], [15, 4.8, 5.4], PALE);
  blob([-20.5, 31, 0], [2.5, 5, 4.2], PALE);
  // Tail: brown on top, white underneath.
  limb([-20.5, 37, 0], [-24, 32, 0], 2.1, 1.2, COAT);
  blob([-22.7, 33.4, 0], [1.4, 3, 1.6], PALE, undefined, new THREE.Euler(0, 0, 0.6));

  // Legs. Front: upper leg, knee, cannon, pastern, hoof; the right one a step ahead.
  for (const s of [1, -1]) {
    const f = s > 0 ? 3 : 0;
    limb([12, 28, 4.2 * s], [12.5 + f / 2, 13, 4 * s], 2.4, 1.35, COAT);
    blob([12.5 + f / 2, 13, 4 * s], [1.4, 1.6, 1.4], COAT);
    limb([12.5 + f / 2, 13, 4 * s], [12.8 + f, 3.2, 4 * s], 1.15, 0.85, COAT);
    limb([12.8 + f, 3.2, 4 * s], [13.8 + f, 1, 4 * s], 0.85, 0.8, COAT);
    blob([14.2 + f, 0.7, 4 * s], [1.3, 0.75, 0.9], DARK, undefined, undefined, 8);
  }
  // Hind: thigh angled back to the hock, then down.
  for (const s of [1, -1]) {
    limb([-13, 31, 4.6 * s], [-17.5, 15, 4.2 * s], 4, 1.6, COAT);
    blob([-17.5, 15, 4.2 * s], [1.6, 1.8, 1.5], COAT);
    limb([-17.5, 15, 4.2 * s], [-15.5, 3.2, 4.2 * s], 1.1, 0.85, COAT);
    limb([-15.5, 3.2, 4.2 * s], [-14.5, 1, 4.2 * s], 0.85, 0.8, COAT);
    blob([-14.1, 0.7, 4.2 * s], [1.3, 0.75, 0.9], DARK, undefined, undefined, 8);
  }

  // Neck and head, turned toward the house.
  limb([13, 37, 0], [21, 50, 0], 5, 3.4, COAT, head, 9);
  blob([23.2, 48.6, 0], [1.8, 2, 2.4], PALE, head);
  blob([24.5, 53, 0], [4.2, 3.6, 3.1], COAT, head);
  limb([26.5, 52.6, 0], [32.5, 50.2, 0], 2.5, 1.4, COAT, head, 9);
  blob([30.8, 50.3, 0], [1.4, 1.5, 1.6], PALE, head);
  blob([32.9, 50.3, 0], [1, 0.9, 1.05], DARK, head, undefined, 8);
  for (const s of [1, -1]) {
    blob([27.2, 54.2, 2.6 * s], [0.55, 0.55, 0.4], DARK, head, undefined, 6);
    // Ears: long, thin, cupped outward and back.
    blob([22.8, 56.6, 3.8 * s], [1.4, 3.2, 0.45], COAT, head, new THREE.Euler(0.6 * s, 0, -0.3));
    blob([23, 56.6, 3.9 * s], [1, 2.5, 0.3], PALE, head, new THREE.Euler(0.6 * s, 0, -0.3));
    // Antlers: a main beam sweeping back, out and forward, with three tines rising off it.
    const a = (p: V3, q: V3, ra: number, rb: number) => limb([p[0], p[1], p[2] * s], [q[0], q[1], q[2] * s], ra, rb, ANTLER, head, 5);
    a([24, 56.5, 1.4], [22.5, 61, 4], 0.55, 0.45);
    a([22.5, 61, 4], [24.5, 65, 6.2], 0.45, 0.4);
    a([24.5, 65, 6.2], [29, 66.5, 5.5], 0.4, 0.3);
    a([29, 66.5, 5.5], [32, 65.5, 3.8], 0.3, 0.18);
    a([23.4, 63, 5], [24, 68.5, 5.2], 0.35, 0.18);
    a([26.5, 65.8, 6], [27.5, 71, 6.2], 0.33, 0.16);
    a([29.5, 66.3, 5.2], [30.5, 70, 5], 0.3, 0.15);
  }
  return k.build();
}
