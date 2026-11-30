import * as THREE from 'three';
import { Kit } from '../items/kit';

const BARK = 0x5e4632;
const LEAVES = [0x55803a, 0x5f8c3f, 0x4d7634, 0x6a9646];
const APPLES = [0xb3262a, 0xc23a2c, 0xa41f26];

type V3 = [number, number, number];

/** Deterministic PRNG so each tree is the same on every load. */
function rng(seed: number) {
  let s = seed * 2654435761;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * A mature apple tree in summer fruit, low-poly like the deer: a short, thick trunk forking into four limbs,
 * a broad rounded crown of faceted leaf clusters, and red apples scattered over it (a little oversized so
 * they read from indoors). About 13' tall and 12' across. Inches, vertex-coloured; origin at the base of the
 * trunk, y up. `seed` varies the crown and the fruit.
 */
export function appleTreeGeometry(seed: number): THREE.BufferGeometry {
  const k = new Kit();
  const r = rng(seed);
  const jit = (v: number) => (r() - 0.5) * 2 * v;

  const limb = (a: V3, b: V3, ra: number, rb: number, seg = 7) => {
    const A = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(A);
    const len = d.length();
    const g = new THREE.CylinderGeometry(rb, ra, len, seg);
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(A.x, A.y, A.z);
    k.add(g, BARK);
  };

  // Trunk, then four limbs forking from its top into the crown.
  const fork: V3 = [2 + jit(2), 54, -1 + jit(2)];
  limb([0, 0, 0], fork, 5, 3.6, 9);
  const limbEnds: V3[] = [[34, 96, 10], [-30, 100, -14], [6, 108, 32], [-8, 104, -34]];
  for (const [x, y, z] of limbEnds) limb(fork, [x + jit(6), y + jit(6), z + jit(6)], 2.8, 1.4);

  // Crown: overlapping faceted leaf clusters in a broad dome.
  const blobs: [number, number, number, number][] = [
    [0, 118, 0, 40], [34, 104, 10, 30], [-32, 106, -12, 32], [8, 110, 34, 28], [-10, 108, -34, 28],
    [18, 134, -8, 28], [-16, 132, 14, 26], [28, 92, -26, 22], [-26, 94, 26, 22],
  ].map(([x, y, z, rad]) => [x + jit(5), y + jit(5), z + jit(5), rad * (0.9 + r() * 0.2)]);
  for (const [i, [x, y, z, rad]] of blobs.entries()) {
    const g = new THREE.IcosahedronGeometry(rad, 1);
    g.scale(1, 0.85, 1);
    g.translate(x, y, z);
    k.add(g, LEAVES[(i + seed) % LEAVES.length]);
  }

  // Apples, sitting on the outside of the clusters, mostly around their middles and undersides.
  const dir = new THREE.Vector3();
  for (let n = 0; n < 40; n++) {
    const [x, y, z, rad] = blobs[Math.floor(r() * blobs.length)];
    dir.set(r() - 0.5, -0.15 + (r() - 0.6) * 0.9, r() - 0.5).normalize();
    const p = dir.multiplyScalar(rad * 0.93);
    if (y + p.y * 0.85 < 70) continue;
    k.sphere(2.2, x + p.x, y + p.y * 0.85, z + p.z, APPLES[n % APPLES.length], 0.92, 8);
  }
  return k.build();
}
