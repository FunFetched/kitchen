import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Tiny modelling kit for low-poly items. Everything is in inches, item-local:
 * origin at the footprint center, y = 0 at the bottom, x = width, z = depth (+z = front).
 * Each part carries a vertex color; the merged result renders with one shared material.
 */
export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  private col = new THREE.Color();

  add(g: THREE.BufferGeometry, color: number) {
    g.deleteAttribute('uv');
    if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i));
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    this.col.setHex(color);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = this.col.r;
      arr[i * 3 + 1] = this.col.g;
      arr[i * 3 + 2] = this.col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
    return g;
  }

  /** Box with its bottom at y. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    return this.add(g, color);
  }

  /** Vertical (possibly tapered) cylinder with its bottom at y. */
  cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, color: number, seg = 14) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
    g.translate(x, y + h / 2, z);
    return this.add(g, color);
  }

  /** Cylinder lying along x, centered at (x, y, z). */
  cylX(r: number, len: number, x: number, y: number, z: number, color: number, seg = 10) {
    const g = new THREE.CylinderGeometry(r, r, len, seg);
    g.rotateZ(Math.PI / 2);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  /** Cylinder lying along z, centered at (x, y, z). */
  cylZ(r: number, len: number, x: number, y: number, z: number, color: number, seg = 10, rEnd = r) {
    const g = new THREE.CylinderGeometry(rEnd, r, len, seg);
    g.rotateX(Math.PI / 2);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  sphere(r: number, x: number, y: number, z: number, color: number, sy = 1, seg = 10, sz = 1) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2));
    g.scale(1, sy, sz);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  /** Torus; axis is the ring's normal. */
  torus(R: number, r: number, x: number, y: number, z: number, color: number, axis: 'x' | 'y' | 'z' = 'z', arc = Math.PI * 2) {
    const g = new THREE.TorusGeometry(R, r, 6, 14, arc);
    if (axis === 'y') g.rotateX(Math.PI / 2);
    if (axis === 'x') g.rotateY(Math.PI / 2);
    g.translate(x, y, z);
    return this.add(g, color);
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts, false)!;
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// Shared palette
export const C = {
  steel: 0xc0c4c8,
  steelDk: 0x7b8085,
  black: 0x232323,
  iron: 0x2c2c2e,
  copper: 0xb5703f,
  red: 0xb23a2e,
  blue: 0x2f5b8c,
  teal: 0x2c7a78,
  green: 0x5d8a46,
  yellow: 0xe0b43a,
  orange: 0xd9772f,
  white: 0xf2f1ec,
  cream: 0xebe2cf,
  wood: 0xb57d4c,
  woodDk: 0x6e4a2c,
  glass: 0xbfd9e2,
  clear: 0xdfe8ea,
  amber: 0xa8641f,
  terracotta: 0xb6603f,
  gray: 0x8c8f93,
  sage: 0x93a287,
  pink: 0xd98c8c,
  purple: 0x6e5a8c,
};

// ---------- Reusable shape helpers ----------

export function pot(k: Kit, w: number, d: number, h: number, color: number, opts: { long?: boolean; lid?: boolean } = {}) {
  const R = d / 2;
  const cx = opts.long ? -(w - d) / 2 : 0;
  const bodyH = opts.lid ? h - 0.9 : h;
  k.cyl(R, R * 0.96, bodyH, cx, 0, 0, color, 18);
  k.cyl(R * 0.9, R * 0.9, 0.05, cx, bodyH - 0.04, 0, C.iron, 18);
  if (opts.lid) {
    k.cyl(R * 1.02, R * 1.03, 0.35, cx, bodyH, 0, color, 18);
    k.cyl(R * 0.7, R * 1.0, 0.25, cx, bodyH + 0.35, 0, color, 18);
    k.cyl(0.6, 0.45, 0.3, cx, bodyH + 0.6, 0, C.black, 8);
  }
  if (opts.long) {
    const L = w - d;
    k.box(L, 0.6, 1.1, cx + R + L / 2, bodyH * 0.72, 0, C.black);
  } else {
    const L = Math.max(0.6, (w - d) / 2);
    k.box(L, 0.5, 2, cx + R + L / 2, bodyH * 0.75, 0, color);
    k.box(L, 0.5, 2, cx - R - L / 2, bodyH * 0.75, 0, color);
  }
}

export function pan(k: Kit, w: number, d: number, h: number, color: number, handle = C.black, inner = C.iron) {
  const R = d / 2;
  const cx = -(w - d) / 2;
  const bodyH = Math.min(h - 0.3, 2.2);
  k.cyl(R, R * 0.85, bodyH, cx, 0, 0, color, 20);
  k.cyl(R * 0.82, R * 0.82, 0.06, cx, bodyH - 0.04, 0, inner, 20);
  const L = w - d;
  k.box(L + 0.4, 0.55, 1.1, cx + R + L / 2 - 0.2, bodyH * 0.75, 0, handle);
}

export function plates(k: Kit, n: number, d: number, h: number, color: number, rim = color) {
  const t = h / n;
  for (let i = 0; i < n; i++) {
    k.cyl(d / 2, d / 2 * 0.72, t * 0.8, 0, i * t, 0, i % 2 ? color : rim, 18);
  }
}

export function bowlStack(k: Kit, n: number, d: number, h: number, color: number, step = 0.35) {
  const bh = h / (1 + (n - 1) * step);
  for (let i = 0; i < n; i++) k.cyl(d / 2, d / 2 * 0.55, bh, 0, i * bh * step, 0, color, 16);
}

export function jarRow(k: Kit, n: number, w: number, d: number, h: number, colors: number[], lid = C.black, glass = C.clear) {
  const step = w / n;
  const r = Math.min(step, d) / 2 - 0.1;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + step * (i + 0.5);
    k.cyl(r, r, h * 0.8, x, 0, 0, glass, 10);
    k.cyl(r * 0.92, r * 0.92, h * 0.55, x, 0.15, 0, colors[i % colors.length], 10);
    k.cyl(r * 1.02, r * 1.02, h * 0.2, x, h * 0.8, 0, lid, 10);
  }
}

export function bottles(k: Kit, n: number, w: number, d: number, h: number, colors: number[], cap = C.black) {
  const step = w / n;
  const r = Math.min(step, d) / 2 - 0.1;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + step * (i + 0.5);
    const bh = h * (0.62 + (i % 2) * 0.06);
    k.cyl(r, r, bh, x, 0, 0, colors[i % colors.length], 10);
    k.cyl(r * 0.35, r, h * 0.16, x, bh, 0, colors[i % colors.length], 10);
    k.cyl(r * 0.33, r * 0.33, h - bh - h * 0.16, x, bh + h * 0.16, 0, cap, 8);
  }
}

export function boxRow(k: Kit, n: number, w: number, d: number, h: number, colors: number[], band = C.white, along: 'x' | 'z' = 'x') {
  for (let i = 0; i < n; i++) {
    const c = colors[i % colors.length];
    if (along === 'x') {
      const bw = w / n;
      const x = -w / 2 + bw * (i + 0.5);
      k.box(bw - 0.1, h * (0.92 + (i % 2) * 0.08), d, x, 0, 0, c);
      k.box(bw - 0.05, h * 0.18, d * 0.6, x, h * 0.55, d * 0.21, band);
    } else {
      const bd = d / n;
      const z = -d / 2 + bd * (i + 0.5);
      k.box(w, h * (0.92 + (i % 2) * 0.08), bd - 0.1, 0, 0, z, c);
      k.box(w * 0.6, h * 0.18, bd - 0.05, 0, h * 0.55, z, band);
    }
  }
}

/** Open organizer tray: bottom + walls (+ optional dividers along z). */
export function tray(k: Kit, w: number, d: number, h: number, color: number, dividers = 0, y = 0) {
  const t = 0.3;
  k.box(w, t, d, 0, y, 0, color);
  k.box(w, h, t, 0, y, d / 2 - t / 2, color);
  k.box(w, h, t, 0, y, -d / 2 + t / 2, color);
  k.box(t, h, d, w / 2 - t / 2, y, 0, color);
  k.box(t, h, d, -w / 2 + t / 2, y, 0, color);
  for (let i = 1; i <= dividers; i++) k.box(t, h * 0.85, d - 0.4, -w / 2 + (w * i) / (dividers + 1), y, 0, color);
}

/** Flat knife lying along z with the blade toward -z (back). */
export function knife(k: Kit, len: number, x: number, y: number, z: number, blade = C.steel, handle = C.black, bw = 1.4) {
  const hl = len * 0.38;
  k.box(0.8, 0.7, hl, x, y, z + len / 2 - hl / 2, handle);
  k.box(bw, 0.12, len - hl, x, y + 0.25, z - hl / 2, blade);
}

export function utensil(k: Kit, type: 'spatula' | 'ladle' | 'whisk' | 'spoon' | 'tongs' | 'fork', len: number, x: number, y: number, z: number, color: number) {
  const hl = len * 0.6;
  if (type === 'tongs') {
    k.box(0.5, 0.4, len, x - 0.4, y, z, color);
    k.box(0.5, 0.4, len, x + 0.4, y, z, color);
    return;
  }
  k.cylZ(0.3, hl, x, y + 0.3, z + len / 2 - hl / 2, type === 'whisk' ? C.black : color, 6);
  const hz = z - len / 2 + (len - hl) / 2;
  if (type === 'spatula') k.box(2.6, 0.12, len - hl, x, y + 0.1, hz, color);
  if (type === 'spoon') k.sphere(1.0, x, y + 0.5, hz, color, 0.4, 8);
  if (type === 'ladle') k.sphere(1.6, x, y + 1.0, hz, color, 0.6, 10);
  if (type === 'whisk') k.sphere(1.1, x, y + 1.1, hz, C.steel, 1.0, 8, 2.2);
  if (type === 'fork') {
    for (let i = -1; i <= 1; i++) k.box(0.18, 0.12, len - hl, x + i * 0.45, y + 0.15, hz, color);
  }
}

export function bin(k: Kit, w: number, d: number, h: number, color: number, lid: number) {
  k.box(w, h - 0.6, d, 0, 0, 0, color);
  k.box(w + 0.2, 0.6, d + 0.2, 0, h - 0.6, 0, lid);
  k.box(w * 0.5, 0.4, 0.6, 0, h - 0.4, d / 2 + 0.1, lid);
}

export function books(k: Kit, n: number, w: number, d: number, h: number, colors: number[]) {
  const t = w / n;
  for (let i = 0; i < n; i++) {
    const hh = h * (0.82 + ((i * 37) % 17) / 100);
    k.box(t - 0.08, hh, d * (0.85 + (i % 2) * 0.12), -w / 2 + t * (i + 0.5), 0, 0, colors[i % colors.length]);
  }
}

export function folded(k: Kit, n: number, w: number, d: number, h: number, colors: number[]) {
  const t = h / n;
  for (let i = 0; i < n; i++) k.box(w - (i % 2) * 0.3, t * 0.95, d - (i % 3) * 0.2, 0, i * t, 0, colors[i % colors.length]);
}
