import * as THREE from 'three';
import { Kit } from '../items/kit';

const BARK = [0x4a3a2c, 0x5a4634, 0x3f342a, 0x54402f];
const END_GRAIN = [0xc89f6e, 0xb88d5c, 0xd3ad7c, 0xbf9466];

/** Deterministic PRNG so the stack is the same on every load. */
function rng(seed: number) {
  let s = seed * 2654435761;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * One piece of firewood along z, centred on (x, y), its front end (+z) showing end grain. Few sides reads as
 * a split piece (3 = a quarter split, 4 = a half split), more as a round. Inches.
 */
function piece(k: Kit, x: number, y: number, z0: number, z1: number, r: number, sides: number, sx: number, sy: number, rot: number, bark: number, grain: number) {
  const len = z1 - z0;
  const body = new THREE.CylinderGeometry(r, r, len, sides);
  body.rotateX(Math.PI / 2); // axis along z
  // The cap matches the body's cross-section (CylinderGeometry's first vertex sits at -y after the rotation).
  const end = new THREE.CircleGeometry(r * 0.96, sides, -Math.PI / 2);
  end.translate(0, 0, len / 2 + 0.02);
  for (const g of [body, end]) {
    g.scale(sx, sy, 1);
    g.rotateZ(rot);
    g.translate(x, y, (z0 + z1) / 2);
  }
  k.add(body, bark);
  k.add(end, grain);
}

/**
 * Split firewood stacked end-out in a box `w` wide, `h` tall and `d` deep: logs run front to back, so their
 * cut ends face the room. Origin at the footprint centre, y up, +z the front. Pieces are `len` long and their
 * front ends sit `inset` behind the front.
 */
export function logStackGeometry(w: number, h: number, d: number, len: number, inset: number, seed = 7): THREE.BufferGeometry {
  const k = new Kit();
  const r = rng(seed);
  const z1 = d / 2 - inset;
  const z0 = z1 - len;
  const pitch = 4.5;
  let y = 2.2;
  for (let layer = 0; y + 2 < h; layer++, y += 3.9) {
    const n = Math.floor((w - (layer % 2 ? pitch : 0) - 1) / pitch);
    const x0 = -((n - 1) * pitch) / 2;
    for (let i = 0; i < n; i++) {
      const rad = 2.05 + r() * 0.5;
      const sides = [3, 4, 5, 5, 6, 7, 7][Math.floor(r() * 7)];
      const front = z1 - r() * 0.8; // ends not quite flush
      piece(k, x0 + i * pitch + (r() - 0.5) * 0.5, y + (r() - 0.5) * 0.3, z0, front, rad, sides,
        1 + (r() - 0.5) * 0.15, 0.88 + r() * 0.2, r() * Math.PI * 2, BARK[Math.floor(r() * BARK.length)], END_GRAIN[Math.floor(r() * END_GRAIN.length)]);
    }
  }
  return k.build();
}

/**
 * Two charred logs lying side to side on a firebox floor, the back one a little higher, for the fire.
 * Origin at the centre of the floor, y up, +z the front.
 */
export function fireLogsGeometry(len: number): THREE.BufferGeometry {
  const k = new Kit();
  for (const [z, y, rad, rot] of [[1.8, 1.6, 1.7, 0.3], [-2.2, 2.2, 1.9, 1.1]] as const) {
    const g = new THREE.CylinderGeometry(rad, rad, len, 6);
    g.rotateZ(Math.PI / 2); // axis along x
    g.rotateX(rot);
    g.rotateY(z > 0 ? 0.08 : -0.06);
    g.translate(0, y, z);
    k.add(g, z > 0 ? 0x2b231d : 0x332820);
  }
  return k.build();
}
