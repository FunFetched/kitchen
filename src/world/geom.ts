import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRAIN, GRAIN_X, MAT, UV_SCALE, type MatKey } from './materials';

/** Recompute UVs from positions (planar per dominant normal axis) so textures keep a real-world scale. */
export function planarUV(g: THREE.BufferGeometry, scale: number) {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  if (!uv) return;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (nx >= ny && nx >= nz) uv.setXY(i, z / scale, y / scale);
    else if (ny >= nx && ny >= nz) uv.setXY(i, x / scale, z / scale);
    else uv.setXY(i, x / scale, y / scale);
  }
  uv.needsUpdate = true;
}

/** Box UVs with the grain (texture u) running along each face's longer side (or always along x). */
function grainUV(g: THREE.BufferGeometry, w: number, h: number, d: number, scale: number, alongX = false) {
  if (alongX) {
    // Grain across the width: x for front/top faces, depth for the end grain on the sides.
    w = 1e6;
    d = d > h ? d : 0;
  }
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i) / scale;
    const y = pos.getY(i) / scale;
    const z = pos.getZ(i) / scale;
    if (nx >= ny && nx >= nz) h > d ? uv.setXY(i, y, z) : uv.setXY(i, z, y);
    else if (ny >= nx && ny >= nz) d > w ? uv.setXY(i, z, x) : uv.setXY(i, x, z);
    else h > w ? uv.setXY(i, y, x) : uv.setXY(i, x, y);
  }
  g.userData.uvDone = true;
}

/**
 * Collects primitive pieces by material and merges them into ONE mesh with one draw group per
 * material. Coordinates are in the caller's local space (inches, y up).
 */
export class Parts {
  private lists = new Map<MatKey, THREE.BufferGeometry[]>();

  get empty() {
    return this.lists.size === 0;
  }

  geom(mat: MatKey, g: THREE.BufferGeometry) {
    let l = this.lists.get(mat);
    if (!l) this.lists.set(mat, (l = []));
    // Strip to the common attribute set so everything merges.
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.index) {
      const idx = Array.from({ length: g.getAttribute('position').count }, (_, i) => i);
      g.setIndex(idx);
    }
    const sc = UV_SCALE[mat];
    if (sc && !g.userData.uvDone) planarUV(g, sc);
    l.push(g);
    return this;
  }

  box(mat: MatKey, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0];
    const [ay, by] = y0 < y1 ? [y0, y1] : [y1, y0];
    const [az, bz] = z0 < z1 ? [z0, z1] : [z1, z0];
    const w = Math.max(bx - ax, 0.01);
    const h = Math.max(by - ay, 0.01);
    const d = Math.max(bz - az, 0.01);
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(ax + w / 2, ay + h / 2, az + d / 2);
    if (GRAIN.has(mat)) grainUV(g, w, h, d, UV_SCALE[mat] ?? 30, GRAIN_X.has(mat));
    return this.geom(mat, g);
  }

  /** Vertical cylinder. */
  cylY(mat: MatKey, r: number, cx: number, y0: number, y1: number, cz: number, seg = 16, rTop = r) {
    const g = new THREE.CylinderGeometry(rTop, r, y1 - y0, seg);
    g.translate(cx, (y0 + y1) / 2, cz);
    return this.geom(mat, g);
  }

  cylX(mat: MatKey, r: number, x0: number, x1: number, cy: number, cz: number, seg = 10) {
    const g = new THREE.CylinderGeometry(r, r, x1 - x0, seg);
    g.rotateZ(Math.PI / 2);
    g.translate((x0 + x1) / 2, cy, cz);
    return this.geom(mat, g);
  }

  cylZ(mat: MatKey, r: number, cx: number, cy: number, z0: number, z1: number, seg = 10) {
    const g = new THREE.CylinderGeometry(r, r, z1 - z0, seg);
    g.rotateX(Math.PI / 2);
    g.translate(cx, cy, (z0 + z1) / 2);
    return this.geom(mat, g);
  }

  /** Horizontal quad facing +y or -y. */
  quadY(mat: MatKey, x0: number, z0: number, x1: number, z1: number, y: number, up = true) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    return this.geom(mat, g);
  }

  build(): THREE.Mesh {
    const keys = [...this.lists.keys()];
    const perMat: THREE.BufferGeometry[] = [];
    const mats: THREE.Material[] = [];
    for (const k of keys) {
      const merged = mergeGeometries(this.lists.get(k)!, false);
      if (!merged) continue;
      perMat.push(merged);
      mats.push(MAT[k]);
    }
    const geom = perMat.length === 1 ? perMat[0] : mergeGeometries(perMat, true)!;
    if (perMat.length === 1) {
      geom.clearGroups();
      geom.addGroup(0, geom.index ? geom.index.count : geom.getAttribute('position').count, 0);
    }
    geom.computeBoundingSphere();
    geom.computeBoundingBox();
    const mesh = new THREE.Mesh(geom, mats);
    mesh.matrixAutoUpdate = true;
    return mesh;
  }
}
