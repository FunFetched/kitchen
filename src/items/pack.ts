import * as THREE from 'three';
import type { CompKind } from '../cabinets/types';
import { COMP_KIND_LABEL, compPrep } from '../cabinets/types';
import { fmtIn } from '../units';
import { ITEM_BY_ID, type ItemDef } from './catalog';

export interface Space {
  kind: CompKind;
  w: number; // clear width (x)
  d: number; // clear depth (z, from the back)
  h: number; // clear height
}

export interface Placement {
  id: string;
  x: number; // left of footprint, from compartment left
  z: number; // back of footprint, from compartment back
  fw: number;
  fd: number;
  fh: number;
  quat: THREE.Quaternion;
}

const GAP = 0.2;
const SLOT = 3; // tray-divider pitch, inches

interface Orient {
  fw: number;
  fd: number;
  fh: number;
  quat: THREE.Quaternion;
}

const Q_ID = new THREE.Quaternion();
const Q_Y90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
// Edge: local x(w) -> world z, local y(h) -> world x, local z(d) -> world y.
const Q_EDGE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
// Edge (alt): local x(w) -> world y, local y(h) -> world -x, local z(d) -> world z.
const Q_EDGE2 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1)));

/** Roll-outs are sliding shelves: anything that suits a shelf suits a roll-out. */
export function allows(item: ItemDef, kind: CompKind) {
  if (kind === 'dishDrawer') return item.fits.includes('dwLower') || item.fits.includes('dwUpper');
  return item.fits.includes(kind) || (kind === 'rollout' && item.fits.includes('shelf'));
}

type Strategy = 'asis' | 'narrow' | 'deep';

function orientations(item: ItemDef, kind: CompKind, strategy: Strategy = 'asis'): Orient[] {
  const edgeKind = kind === 'dishDrawer' ? 'dwLower' : kind; // plates stand in a dish drawer like a lower rack
  const onEdge = kind === 'trays' || (item.edge?.includes(edgeKind) ?? false);
  if (onEdge) {
    const thick = kind === 'trays' ? Math.ceil((item.h + 0.4) / SLOT) * SLOT - GAP : item.h;
    // Stand on the longer edge so it is as low as possible.
    return item.w >= item.d
      ? [{ fw: thick, fd: item.w, fh: item.d, quat: Q_EDGE }, { fw: thick, fd: item.d, fh: item.w, quat: Q_EDGE2 }]
      : [{ fw: thick, fd: item.d, fh: item.w, quat: Q_EDGE2 }, { fw: thick, fd: item.w, fh: item.d, quat: Q_EDGE }];
  }
  const a = { fw: item.w, fd: item.d, fh: item.h, quat: Q_ID };
  const b = { fw: item.d, fd: item.w, fh: item.h, quat: Q_Y90 };
  if (strategy === 'narrow') return item.d < item.w ? [b, a] : [a, b];
  if (strategy === 'deep') return item.d > item.w ? [a, b] : [b, a];
  return [a, b];
}

interface Rect {
  x: number;
  z: number;
  w: number;
  d: number;
}

function findSpot(rects: Rect[], W: number, Dp: number, fw: number, fd: number): { x: number; z: number } | null {
  const eps = 1e-3;
  const cands: [number, number][] = [[0, 0]];
  for (const r of rects) {
    cands.push([r.x + r.w, r.z], [r.x, r.z + r.d], [r.x + r.w, 0], [0, r.z + r.d]);
  }
  cands.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  for (const [x, z] of cands) {
    if (x + fw > W + eps || z + fd > Dp + eps) continue;
    let hit = false;
    for (const r of rects) {
      if (x < r.x + r.w - eps && x + fw > r.x + eps && z < r.z + r.d - eps && z + fd > r.z + eps) {
        hit = true;
        break;
      }
    }
    if (!hit) return { x, z };
  }
  return null;
}

export interface PackResult {
  placed: Placement[];
  failed: string[];
}

function packWith(space: Space, ids: string[], strategy: Strategy): PackResult {
  const rects: Rect[] = [];
  const placed: Placement[] = [];
  const failed: string[] = [];
  for (const id of ids) {
    const item = ITEM_BY_ID.get(id);
    if (!item || !allows(item, space.kind)) {
      failed.push(id);
      continue;
    }
    let ok = false;
    for (const o of orientations(item, space.kind, strategy)) {
      if (o.fh > space.h + 1e-3) continue;
      const spot = findSpot(rects, space.w, space.d, o.fw + GAP, o.fd + GAP);
      if (spot) {
        rects.push({ x: spot.x, z: spot.z, w: o.fw + GAP, d: o.fd + GAP });
        placed.push({ id, x: spot.x + GAP / 2, z: spot.z + GAP / 2, fw: o.fw, fd: o.fd, fh: o.fh, quat: o.quat });
        ok = true;
        break;
      }
    }
    if (!ok) failed.push(id);
  }
  return { placed, failed };
}

/**
 * Pack items in order: bottom-left fill from the back-left corner, trying both orientations.
 * A few orientation strategies are tried and the one that places the most items wins.
 */
export function pack(space: Space, ids: string[]): PackResult {
  let best: PackResult | null = null;
  for (const st of ['asis', 'narrow', 'deep'] as Strategy[]) {
    const r = packWith(space, ids, st);
    if (!best || r.failed.length < best.failed.length) best = r;
    if (!r.failed.length) break;
  }
  return best!;
}

export type FitStatus =
  | { ok: true }
  | { ok: false; reason: 'kind' | 'tall' | 'big' | 'full'; msg: string };

/** Would `id` fit in `space` given what is already there? */
export function canAdd(space: Space, current: string[], id: string): FitStatus {
  const item = ITEM_BY_ID.get(id)!;
  if (!allows(item, space.kind)) {
    return { ok: false, reason: 'kind', msg: `Not kept ${compPrep(space.kind)} a ${COMP_KIND_LABEL[space.kind]}` };
  }
  const os = orientations(item, space.kind);
  const minH = Math.min(...os.map((o) => o.fh));
  if (minH > space.h + 1e-3) {
    return { ok: false, reason: 'tall', msg: `Too tall — needs ${fmtIn(minH)}, ${fmtIn(space.h)} clear` };
  }
  const fitsEmpty = os.some((o) => o.fh <= space.h + 1e-3 && o.fw + GAP <= space.w + 1e-3 && o.fd + GAP <= space.d + 1e-3);
  if (!fitsEmpty) {
    const o = os[0];
    return { ok: false, reason: 'big', msg: `Too big — ${fmtIn(o.fw)} × ${fmtIn(o.fd)} footprint` };
  }
  const r = pack(space, [...current, id]);
  if (r.failed.includes(id) || r.failed.length > pack(space, current).failed.length) {
    return { ok: false, reason: 'full', msg: 'No room left' };
  }
  return { ok: true };
}

/** Fraction of the floor area in use. */
export function usage(space: Space, placed: Placement[]) {
  const a = placed.reduce((s, p) => s + (p.fw + GAP) * (p.fd + GAP), 0);
  return Math.min(1, a / (space.w * space.d));
}

const tmpBox = new THREE.Box3();
const tmpM = new THREE.Matrix4();
/** Position for an item mesh (origin at its footprint-center bottom) inside a compartment frame. */
export function placementPosition(p: Placement, out: THREE.Vector3) {
  const item = ITEM_BY_ID.get(p.id)!;
  tmpBox.min.set(-item.w / 2, 0, -item.d / 2);
  tmpBox.max.set(item.w / 2, item.h, item.d / 2);
  tmpBox.applyMatrix4(tmpM.makeRotationFromQuaternion(p.quat));
  return out.set(p.x - tmpBox.min.x, -tmpBox.min.y, p.z - tmpBox.min.z);
}
