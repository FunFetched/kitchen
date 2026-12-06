import * as THREE from 'three';
import { Parts } from './geom';
import { MAT, type MatKey } from './materials';
import { WALLS, K, ROOM, FRIDGE_X0, BAYS, type WallSpec } from '../plan';
import type { BaySpec } from '../cabinets/types';
import { IN, ceilingZ } from '../units';
import type { Interactions } from '../interact';
import { itemGeometry } from '../items/catalog';
import { deerGeometry } from './deer';
import { appleTreeGeometry } from './appleTree';
import { fireLogsGeometry, logStackGeometry } from './firewood';

export type AABB = [number, number, number, number];

/**
 * Steel Lighting Co. "The Bel Air" wall mount (spec sheet B10, 2025) on the 11" straight arm (ST11): a ∅10" × 5"
 * hemispherical dome whose far edge is 15.5" from the wall, so its centre is 10.5" out. The arm runs level, 6.5"
 * above the rim, from the middle of a ∅4.25" round backplate into an elbow over the dome, which tops out 7.25" above
 * the rim and drops into the socket cap. The bulb (an A19) hangs inside the dome, its glass just clear of the rim;
 * `bulb` is its centre's height above the rim. Matte black outside (dome, arm and plate), white inside. Inches;
 * `rim` is the dome's rim height, set so the shade clears the top-shelf contents (84").
 */
const BEL_AIR = { dome: 10, reach: 10.5, arm: 6.5, armR: 0.44, elbowR: 0.5, top: 7.25, plate: 4.25, plateT: 0.35, bulb: 1.3, rim: 86 };

/**
 * Give a fixture's spotlight a real (static) shadow. Shadow maps are only re-rendered when something moves.
 * `near` (inches) keeps the fixture's own shade and bulb, which sit around the light, out of its shadow map.
 * The sconces and can lights always get one. WebGL guarantees a shader just 16 textures and each shadowed light
 * takes one, so the ten track heads are set up but left off (`on` false): lighting.ts turns them on for Ultra
 * where the GPU allows more (see TRACK_OVERHEAD).
 */
function castsShadow(l: THREE.SpotLight, near: number, on = true) {
  l.castShadow = on;
  l.shadow.mapSize.set(512, 512);
  l.shadow.camera.near = near * IN;
  l.shadow.camera.far = 6;
  l.shadow.bias = -0.0015;
  l.shadow.normalBias = 0.03; // walls right beside a sconce face it almost edge-on: keep them from shadowing themselves
  l.shadow.radius = 3;
  return l;
}

/** Turn a geometry inside out (reverse winding, flip normals), for the inner face of an open shade. */
function insideOut(g: THREE.BufferGeometry) {
  const idx = g.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i + 1);
    idx.setX(i + 1, idx.getX(i + 2));
    idx.setX(i + 2, a);
  }
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/** Wall sconces (A7.1): wall point (plan inches) and the direction they project into the room. */
const SCONCES: [number, number, number, number][] = [
  [0, 29, 1, 0], // west wall, over the shelves
  [0, 99, 1, 0],
  [25, 0, 0, 1], // south wall
  [103, 0, 0, 1],
];

/**
 * Recessed track lighting: two rails running the length of the room (plan X), 46" in from each long wall, flush
 * with the ceiling, each carrying five heads aimed straight down. The rails stop 24" short of the end walls,
 * which keeps the south one clear of the range hood. The ceiling slopes across the rails, not along them,
 * so each rail is level.
 */
const TRACK = { rows: [46, 137], x0: 24, x1: 318, heads: 5, drop: 7.6 };
const trackHeadXs = () => Array.from({ length: TRACK.heads }, (_, i) => TRACK.x0 + ((i + 0.5) * (TRACK.x1 - TRACK.x0)) / TRACK.heads);

/**
 * LED task strips under the lowest open shelf by the range, the sink and the coffee bar (bays flagged underLight): a ½"-wide
 * aluminium channel with a diffuser, 2" back from the shelf's front edge, running its length less 1" each end.
 * Returns the strip in plan inches: which axis it runs along, its ends, its position across, and its underside.
 */
function shelfStrip(b: BaySpec) {
  const out = b.facing === 'E' || b.facing === 'N' ? 1 : -1;
  const z = b.shelfLevels![0].z - 1.5;
  return { alongX: b.facing === 'N' || b.facing === 'S', a0: b.start + 1, a1: b.end - 1, c: b.back + out * (b.depth - 2.3), z };
}
const STRIP_BAYS = BAYS.filter((b) => b.underLight && b.shelfLevels?.length);

/**
 * Two small recessed can lights in the soffit (at 7'-6") over the fir shelves beside the fridge: at the
 * quarter points of the shelf run, 2" in front of the shelves' edge, so they light the shelf fronts and the
 * counter below rather than only the top shelf.
 */
const CANS = (() => {
  const b = BAYS.find((x) => x.id === 'OS-N')!;
  const Y = b.back - b.depth - 2;
  return [0.25, 0.75].map((f) => ({ X: b.start + f * (b.end - b.start), Y }));
})();

const CASING = 3.5; // door casing width
const BASE_H = 4.5; // baseboard height
const BASE_T = 0.75;

/** Box in plan coordinates (X east, Y north, Z up) → local three coords (x, y=Z, z=-Y). */
function pb(p: Parts, mat: MatKey, X0: number, Y0: number, Z0: number, X1: number, Y1: number, Z1: number) {
  p.box(mat, X0, Z0, -Y1, X1, Z1, -Y0);
}

/** Box rotated about the vertical axis around (cx, cy). Local box coords: lx right, ly forward (+Y at ang 0). */
function rb(p: Parts, mat: MatKey, cx: number, cy: number, ang: number, lx0: number, ly0: number, Z0: number, lx1: number, ly1: number, Z1: number) {
  const g = new THREE.BoxGeometry(Math.abs(lx1 - lx0), Math.abs(Z1 - Z0), Math.abs(ly1 - ly0));
  g.translate((lx0 + lx1) / 2, (Z0 + Z1) / 2, -(ly0 + ly1) / 2);
  g.rotateY(ang);
  g.translate(cx, 0, -cy);
  p.geom(mat, g);
}

function cylP(p: Parts, mat: MatKey, X: number, Y: number, Z0: number, Z1: number, r: number, seg = 16, rTop = r) {
  p.cylY(mat, r, X, Z0, Z1, -Y, seg, rTop);
}

// ------------------------------------------------------------------ walls

function wallBoxes(p: Parts, w: WallSpec) {
  const as = new Set([w.from, w.to]);
  const zs = new Set([0, w.height]);
  for (const o of w.openings) {
    as.add(o.a);
    as.add(o.b);
    zs.add(o.z0);
    zs.add(o.z1);
  }
  const A = [...as].sort((a, b) => a - b);
  const Z = [...zs].sort((a, b) => a - b);
  const c0 = Math.min(w.at, w.at + w.dir * w.t);
  const c1 = Math.max(w.at, w.at + w.dir * w.t);
  for (let j = 0; j < Z.length - 1; j++) {
    let runStart: number | null = null;
    for (let i = 0; i <= A.length - 1; i++) {
      let solid = false;
      if (i < A.length - 1) {
        const am = (A[i] + A[i + 1]) / 2;
        const zm = (Z[j] + Z[j + 1]) / 2;
        solid = !w.openings.some((o) => am > o.a && am < o.b && zm > o.z0 && zm < o.z1);
      }
      if (solid && runStart === null) runStart = A[i];
      if (!solid && runStart !== null) {
        const a0 = runStart;
        const a1 = A[i];
        if (w.axis === 'x') pb(p, 'wall', a0, c0, Z[j], a1, c1, Z[j + 1]);
        else pb(p, 'wall', c0, a0, Z[j], c1, a1, Z[j + 1]);
        runStart = null;
      }
    }
  }
  // Openings: windows, doors, trim
  const mid = w.at + (w.dir * w.t) / 2;
  const inner = w.at; // room-side face
  const box = (mat: MatKey, a0: number, a1: number, cc0: number, cc1: number, z0: number, z1: number) => {
    if (w.axis === 'x') pb(p, mat, a0, Math.min(cc0, cc1), z0, a1, Math.max(cc0, cc1), z1);
    else pb(p, mat, Math.min(cc0, cc1), a0, z0, Math.max(cc0, cc1), a1, z1);
  };
  for (const o of w.openings) {
    if (o.kind === 'window') {
      const f = 1.75;
      const fd = 1.25;
      box('glass', o.a, o.b, mid - 0.12, mid + 0.12, o.z0, o.z1);
      box('frame', o.a, o.b, mid - fd, mid + fd, o.z0, o.z0 + f);
      box('frame', o.a, o.b, mid - fd, mid + fd, o.z1 - f, o.z1);
      box('frame', o.a, o.a + f, mid - fd, mid + fd, o.z0, o.z1);
      box('frame', o.b - f, o.b, mid - fd, mid + fd, o.z0, o.z1);
      for (const m of o.mullions ?? []) box('frame', m - f / 2, m + f / 2, mid - fd, mid + fd, o.z0, o.z1);
      for (const t of o.transoms ?? []) box('frame', o.a, o.b, mid - fd, mid + fd, t - f / 2, t + f / 2);
      if (o.id.endsWith('-main')) {
        // Living-room windows: fir stool (the ledge you set things on) with an apron below it.
        box('fir', o.a - 1.5, o.b + 1.5, mid - w.dir * fd, inner - w.dir * 2, o.z0 - 0.25, o.z0 + 0.75);
        box('fir', o.a, o.b, inner, inner - w.dir * 0.75, o.z0 - 3.75, o.z0 - 0.25);
      } else if (o.id !== '0a') box('white', o.a - 0.75, o.b + 0.75, mid, inner - w.dir * 0.75, o.z0 - 0.25, o.z0 + 0.5);
    } else if (o.kind === 'door') {
      const dt = 1.75;
      if (o.door === 'glass') {
        const s = 4.5;
        box('frame', o.a, o.b, mid - dt / 2, mid + dt / 2, o.z0, o.z0 + 9);
        box('frame', o.a, o.b, mid - dt / 2, mid + dt / 2, o.z1 - s, o.z1);
        box('frame', o.a, o.a + s, mid - dt / 2, mid + dt / 2, o.z0, o.z1);
        box('frame', o.b - s, o.b, mid - dt / 2, mid + dt / 2, o.z0, o.z1);
        box('glass', o.a + s, o.b - s, mid - 0.15, mid + 0.15, o.z0 + 9, o.z1 - s);
      } else {
        box('doorPaint', o.a + 0.1, o.b - 0.1, mid - dt / 2, mid + dt / 2, o.z0, o.z1 - 0.1);
      }
      // lever on the room side
      const cf = mid - (w.dir * dt) / 2;
      const ka = o.b - 3;
      box('metal', ka - 0.6, ka + 0.6, cf, cf - w.dir * 2.5, 35.5, 38.5);
      box('metal', ka - 4.5, ka + 0.6, cf - w.dir * 2.0, cf - w.dir * 2.6, 36.4, 37.4);
      // Fir casing, room side: butt-jointed legs under a slightly heavier head.
      const tr = CASING;
      const c1t = inner - w.dir * 1;
      box('fir', o.a - tr, o.a, inner, c1t, 0, o.z1);
      box('fir', o.b, o.b + tr, inner, c1t, 0, o.z1);
      box('fir', o.a - tr - 0.5, o.b + tr + 0.5, inner, inner - w.dir * 1.25, o.z1, o.z1 + 4.5);
    }
  }
}

/** Fir baseboards wherever wall meets floor with nothing set against it. */
function baseboards(p: Parts) {
  const runs: { wall: string; skip: [number, number][] }[] = [
    { wall: 'south', skip: [[-10, K.south.end]] }, // south cabinet run
    { wall: 'west', skip: [[-10, K.west.end], [K.north.front, 200]] }, // west run, north run
    { wall: 'east', skip: [] },
    { wall: 'north', skip: [[-10, K.hearth.x1]] }, // north run, stub, and the noncombustible stove alcove
  ];
  for (const r of runs) {
    const w = WALLS.find((x) => x.id === r.wall)!;
    const lo = w.axis === 'x' ? ROOM.x0 : ROOM.y0;
    const hi = w.axis === 'x' ? ROOM.x1 : ROOM.y1;
    const cuts: [number, number][] = [
      ...r.skip,
      ...w.openings.filter((o) => o.z0 < 1).map((o): [number, number] => (o.kind === 'door' ? [o.a - CASING, o.b + CASING] : [o.a, o.b])),
    ].sort((a, b) => a[0] - b[0]);
    let a = lo;
    const segs: [number, number][] = [];
    for (const [c0, c1] of cuts) {
      if (c0 > a) segs.push([a, Math.min(c0, hi)]);
      a = Math.max(a, c1);
    }
    if (a < hi) segs.push([a, hi]);
    const c0 = w.at;
    const c1 = w.at - w.dir * BASE_T;
    for (const [s0, s1] of segs) {
      if (s1 - s0 < 1.5) continue;
      if (w.axis === 'x') pb(p, 'fir', s0, Math.min(c0, c1), 0, s1, Math.max(c0, c1), BASE_H);
      else pb(p, 'fir', Math.min(c0, c1), s0, 0, Math.max(c0, c1), s1, BASE_H);
    }
  }
  // End of the drywall stub at the north run, the hall opening's jamb returns, and the hall side of the partition.
  pb(p, 'fir', K.north.stubX0, K.north.front - BASE_T, 0, K.north.stubX1, K.north.front, BASE_H);
  pb(p, 'fir', 198, 183, 0, 198 + BASE_T, 189, BASE_H);
  pb(p, 'fir', 234 - BASE_T, 183, 0, 234, 189, BASE_H);
  pb(p, 'fir', 193, 189, 0, 198 + BASE_T, 189 + BASE_T, BASE_H);
  pb(p, 'fir', 234 - BASE_T, 189, 0, 237.5, 189 + BASE_T, BASE_H);
}

export function wallSolids(): AABB[] {
  const out: AABB[] = [];
  for (const w of WALLS) {
    const c0 = Math.min(w.at, w.at + w.dir * w.t);
    const c1 = Math.max(w.at, w.at + w.dir * w.t);
    const gaps = w.openings.filter((o) => o.kind === 'passage').sort((a, b) => a.a - b.a);
    let a = w.from;
    const segs: [number, number][] = [];
    for (const g of gaps) {
      segs.push([a, g.a]);
      a = g.b;
    }
    segs.push([a, w.to]);
    for (const [s0, s1] of segs) {
      if (s1 - s0 < 0.01) continue;
      out.push(w.axis === 'x' ? [s0, c0, s1, c1] : [c0, s0, c1, s1]);
    }
  }
  return out;
}

// ------------------------------------------------------------------ fridge

/**
 * Fisher & Paykel RF178WRNJX1: one flat stainless fridge door (left hinge, converted from right) over a pull-out freezer drawer,
 * with recessed handles where they meet. Sizes are from plan.ts (installation guide 432958C).
 */
function buildFridge(world: THREE.Group, ix: Interactions, pickables: THREE.Object3D[]) {
  const R = K.refrigerator;
  const root = new THREE.Group();
  // Facing S: local x east, local z out of the niche (0 = back of the cabinet), y up.
  root.position.set(FRIDGE_X0, 0, -(K.north.back - R.rear));
  world.add(root);
  const { w: W, h: H, d: D } = R;
  const T = R.dOverall - R.d; // door thickness, in front of the cabinet
  const FEET = 0.75;
  const SPLIT = 24.5; // top of the freezer drawer; the fridge door starts just above (70:30 capacity split)
  const SHELVES = [45.5, 55]; // adjustable glass shelves
  const BINS = 37.2; // glass cover over the two stacked crispers
  const BACK_OF_DOOR_BINS = D - 4.75; // shelves stop short of the door bins

  // Cabinet: painted sides, top and back; white liner inside the fridge compartment; the mullion between
  // fridge and freezer shows dark in the handle gap.
  const c = new Parts();
  c.box('steelDark', 0, FEET, 0.5, 0.6, H, D)
    .box('steelDark', W - 0.6, FEET, 0.5, W, H, D)
    .box('steelDark', 0, H - 0.6, 0.5, W, H, D)
    .box('steelDark', 0, FEET, 0, W, H, 0.6)
    .box('dark', 0.5, 0, 1, W - 0.5, FEET, D - 1.5)
    .box('dark', W / 2 - 5, H, 2, W / 2 + 5, R.hHousing, 11) // housing on top
    .box('liner', 0.6, SPLIT + 0.4, 0.6, 1, H - 0.6, D)
    .box('liner', W - 1, SPLIT + 0.4, 0.6, W - 0.6, H - 0.6, D)
    .box('liner', 0.6, SPLIT + 0.4, 0.6, W - 0.6, H - 0.6, 1)
    .box('liner', 0.6, H - 1, 0.6, W - 0.6, H - 0.6, D)
    .box('liner', 0.6, SPLIT + 0.4, 0.6, W - 0.6, SPLIT + 1.4, D - 0.3)
    .box('dark', 0.6, SPLIT, D - 0.3, W - 0.6, SPLIT + 1.4, D)
    .box('emissive', W / 2 - 4, H - 1.15, 6, W / 2 + 4, H - 1, 9);
  // Two full-width humidity crispers, stacked, under a glass cover; then the glass shelves.
  for (const [y0, y1] of [[SPLIT + 1.6, SPLIT + 6.4], [SPLIT + 6.7, BINS - 0.3]]) {
    c.box('liner', 1.2, y0, 1.5, W - 1.2, y1, BACK_OF_DOOR_BINS - 0.5)
      .box('steelDark', W / 2 - 3, y1 - 1.6, BACK_OF_DOOR_BINS - 0.5, W / 2 + 3, y1 - 0.9, BACK_OF_DOOR_BINS - 0.2);
  }
  for (const sy of [BINS, ...SHELVES]) {
    c.box('glass', 1, sy, 1, W - 1, sy + 0.25, BACK_OF_DOOR_BINS).box('liner', 1, sy - 0.4, BACK_OF_DOOR_BINS - 0.5, W - 1, sy + 0.4, BACK_OF_DOOR_BINS);
  }
  const m = c.build();
  root.add(m);
  pickables.push(m);

  const grocery = new THREE.Group();
  const groceries: [string, number, number, number][] = [
    ['drinks', 7, SHELVES[0] + 0.25, 8], ['cans', 18, SHELVES[0] + 0.25, 8], ['containers', 8, SHELVES[1] + 0.25, 8],
    ['glass-jars', 20, SHELVES[1] + 0.25, 7], ['produce', 12, BINS + 0.25, 8],
  ];
  for (const [id, x, y, z] of groceries) {
    const g = new THREE.Mesh(itemGeometry(id), MAT.item);
    g.position.set(x, y, z);
    grocery.add(g);
  }
  root.add(grocery);

  // Fridge door: hinged at its front left corner (toward K5), so it swings clear of the panel beside it.
  // The fridge ships right-hinged; the left-hinge conversion kit comes in the box.
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, D + T);
  root.add(pivot);
  const p = new Parts();
  p.box('steel', 0.05, SPLIT + 0.75, -T, W - 0.05, H, 0)
    .box('steelDark', 0.1, SPLIT + 0.15, -T, W - 0.1, SPLIT + 0.75, -0.9) // recessed handle lip along the bottom
    .box('liner', 1.1, SPLIT + 1.5, -T - 0.5, W - 1.1, H - 1.1, -T); // inner liner
  // Six adjustable door bins: three rows of two.
  for (const by of [SPLIT + 6, SPLIT + 16.5, SPLIT + 27]) {
    for (const [x0, x1] of [[1.6, W / 2 - 0.3], [W / 2 + 0.3, W - 1.6]]) p.box('liner', x0, by, -T - 4, x1, by + 3.5, -T - 0.5);
  }
  const dm = p.build();
  pivot.add(dm);
  pickables.push(dm);
  ix.add({
    id: 'REF:door', label: 'fridge door', bayId: 'REF', kind: 'door', t: 0, target: 0, duration: 0.55,
    pick: [dm], requires: [], dependents: [], apply: (e) => (pivot.rotation.y = -e * 1.95),
  });

  // Freezer drawer: steel front with its handle lip along the top, a wire-sided basket and the ice bin.
  const g = new THREE.Group();
  root.add(g);
  const q = new Parts();
  q.box('steel', 0.05, FEET + 0.15, D, W - 0.05, SPLIT - 0.6, D + T)
    .box('steelDark', 0.1, SPLIT - 0.6, D, W - 0.1, SPLIT, D + T - 0.9)
    .box('liner', 1.5, 2.5, 2.5, W - 1.5, 3, D)
    .box('liner', 1.5, 2.5, 2.5, 1.9, 19, D)
    .box('liner', W - 1.9, 2.5, 2.5, W - 1.5, 19, D)
    .box('liner', 1.5, 2.5, 2.5, W - 1.5, 19, 2.9)
    .box('white', W - 11, 13, 3.5, W - 2.5, 18.5, 12); // ice bin
  const fm = q.build();
  g.add(fm);
  pickables.push(fm);
  const frozen = new THREE.Mesh(itemGeometry('containers'), MAT.item);
  frozen.position.set(9, 3, 12);
  g.add(frozen);
  ix.add({
    id: 'REF:freezer', label: 'freezer drawer', bayId: 'REF', kind: 'drawer', t: 0, target: 0, duration: 0.5,
    pick: [fm], requires: [], dependents: [], apply: (e) => (g.position.z = e * 18),
  });
}

// ------------------------------------------------------------------ sink

/**
 * Elkay Crosstown ECTRUAQ31169TWC under the 30" x 17" cutout (sizes in K.sink): thin stainless walls, a ½"
 * workstation ledge 1" down along the front and back for the board, colander and rack to slide on, two
 * 14 5/16" bowls with the low Aqua Divide between them, and a 3 1/2" drain at the back of each.
 */
function buildSink(p: Parts) {
  const s = K.sink;
  const rim = 36 - 1.25; // underside of the counter
  const sb = rim - s.depth; // bowl floor
  const lz = rim - s.ledgeDrop; // ledge
  const w = 0.08; // 18-gauge
  const yb = s.y0 + s.ledge; // bowl back and front, below the ledges
  const yf = s.y1 - s.ledge;
  // Ends, full height; above the ledges along the back and front; the ledges; the bowl walls below them.
  pb(p, 'sinkSteel', s.x0, s.y0, sb, s.x0 + w, s.y1, rim);
  pb(p, 'sinkSteel', s.x1 - w, s.y0, sb, s.x1, s.y1, rim);
  pb(p, 'sinkSteel', s.x0, s.y0, lz, s.x1, s.y0 + w, rim);
  pb(p, 'sinkSteel', s.x0, s.y1 - w, lz, s.x1, s.y1, rim);
  pb(p, 'sinkSteel', s.x0, s.y0, lz - w, s.x1, yb, lz);
  pb(p, 'sinkSteel', s.x0, yf, lz - w, s.x1, s.y1, lz);
  pb(p, 'sinkSteel', s.x0, yb - w, sb, s.x1, yb, lz);
  pb(p, 'sinkSteel', s.x0, yf, sb, s.x1, yf + w, lz);
  pb(p, 'sinkSteel', s.x0, yb, sb, s.x1, yf, sb + w);
  // Aqua Divide: a low, round-topped ridge between the bowls, a little wider at its foot.
  const cx = (s.x0 + s.x1) / 2;
  const dw = s.x1 - s.x0 - 2 * s.bowl; // 1 3/8" at the top
  const r = dw / 2;
  pb(p, 'sinkSteel', cx - r - 0.15, yb, sb, cx + r + 0.15, yf, sb + 0.6);
  pb(p, 'sinkSteel', cx - r, yb, sb, cx + r, yf, sb + s.divide - r);
  p.cylZ('sinkSteel', r, cx, sb + s.divide - r, -yf, -yb, 14);
  // Drains: strainer body, basket.
  for (const dx of [-s.drainDx, s.drainDx]) {
    cylP(p, 'steelDark', cx + dx, s.drainY, sb + w, sb + w + 0.06, 1.95, 20);
    cylP(p, 'dark', cx + dx, s.drainY, sb + w + 0.06, sb + w + 0.08, 1.45, 20);
    cylP(p, 'steelDark', cx + dx, s.drainY, sb + w + 0.08, sb + w + 0.1, 0.5, 12);
  }
}

// ------------------------------------------------------------------ wood stove

/**
 * Supreme Novo 18 wood stove on its podium (18NVPD-01), which is an open-fronted steel box for firewood; sizes in
 * K.stove (owner's manual). Black steel: a convection grille across the top of the front, a door with a
 * 17 1/8" x 12" window onto the firebox (two logs burning), a vertical handle at its right edge, the air
 * control under it, and the blower and air intake on the back. The 6" flue collar on top takes 8" double-wall
 * black stovepipe up to a trim collar at the ceiling.
 */
function buildStove(p: Parts, world: THREE.Group) {
  const S = K.stove;
  const X0 = S.x - S.w / 2;
  const X1 = S.x + S.w / 2;
  const Yf = S.back - S.d; // front
  const Yb = S.back;
  const zb = S.podium; // bottom of the stove
  const zt = S.podium + S.h; // top of the stove
  const t = 0.25; // shell

  // Podium: steel box, open at the front, with a narrow frame round the opening.
  pb(p, 'iron', X0, Yf, 0, X1, Yb, 0.75);
  pb(p, 'iron', X0, Yf, 0, X0 + 0.2, Yb, zb);
  pb(p, 'iron', X1 - 0.2, Yf, 0, X1, Yb, zb);
  pb(p, 'iron', X0, Yb - 0.2, 0, X1, Yb, zb);
  pb(p, 'iron', X0, Yf, zb - 0.6, X1, Yf + 0.6, zb);
  pb(p, 'iron', X0, Yf, 0, X0 + 0.5, Yf + 0.6, zb);
  pb(p, 'iron', X1 - 0.5, Yf, 0, X1, Yf + 0.6, zb);
  pb(p, 'iron', X0, Yf, 0, X1, Yf + 0.6, 0.9);
  const inW = S.w - 0.4;
  const inD = S.d - 0.8;
  const logs = new THREE.Mesh(logStackGeometry(inW, zb - 1.4, inD, 15.5, 1.1), MAT.fur);
  logs.position.set(S.x, 0.75, -(Yf + 0.6 + inD / 2));
  world.add(logs);

  // Body shell, open where the door's window looks into the firebox.
  const gz0 = zb + 4.6; // window
  const gz1 = gz0 + 12;
  const gx0 = S.x - 17.125 / 2;
  const gx1 = S.x + 17.125 / 2;
  const dx0 = X0 + 0.9; // door
  const dx1 = X1 - 0.9;
  const dz0 = zb + 1.5;
  const dz1 = zt - 2.6;
  pb(p, 'iron', X0, Yf, zb, X1, Yb, dz0);
  pb(p, 'iron', X0, Yf, dz1, X1, Yb, zt);
  pb(p, 'iron', X0, Yf, zb, X0 + t, Yb, zt);
  pb(p, 'iron', X1 - t, Yf, zb, X1, Yb, zt);
  pb(p, 'iron', X0, Yb - t, zb, X1, Yb, zt);
  pb(p, 'iron', X0, Yf, zb, dx0, Yf + t, zt);
  pb(p, 'iron', dx1, Yf, zb, X1, Yf + t, zt);
  // Firebox: floor, cast-iron liners on the back and sides, and the baffle over the fire.
  const fz = gz0 - 0.9;
  pb(p, 'iron', X0 + t, Yf + t, dz0, X1 - t, Yb - t, fz);
  pb(p, 'dark', X0 + t, Yb - 1.5, fz, X1 - t, Yb - t, gz1 + 1);
  pb(p, 'dark', X0 + t, Yf + 0.8, fz, X0 + 1.4, Yb - t, gz1 + 1);
  pb(p, 'dark', X1 - 1.4, Yf + 0.8, fz, X1 - t, Yb - t, gz1 + 1);
  pb(p, 'dark', X0 + t, Yf + 0.8, gz1 + 1, X1 - t, Yb - t, dz1);
  // The fire: an ember bed under two logs, and flames rising between and behind them.
  const fy = (Yf + Yb) / 2 - 1;
  const fire = new THREE.Mesh(fireLogsGeometry(14), MAT.fur);
  fire.position.set(S.x, fz, -fy);
  world.add(fire);
  pb(p, 'fire', S.x - 6.5, fy - 3, fz, S.x + 6.5, fy + 3, fz + 0.3);
  for (const [dx, dy, h, r] of [[-4.2, 0.6, 3.6, 1.3], [-1.6, -0.4, 5.2, 1.6], [1.3, 0.2, 6.2, 1.8], [4, -0.6, 4.2, 1.4], [6, 0.8, 2.6, 0.9]]) {
    // A teardrop turned on a lathe: full near the base, drawn up to a point, then flattened front to back.
    const prof = [[0, 0], [0.7, 0.08], [1, 0.25], [0.85, 0.5], [0.45, 0.78], [0, 1]].map(([a, b]) => new THREE.Vector2(a * r, b * h));
    const g = new THREE.LatheGeometry(prof, 8);
    g.scale(1, 1, 0.5);
    g.translate(S.x + dx, fz + 0.8, -(fy + dy));
    p.geom('fire', g);
  }

  // Door: a frame round the window, standing a little proud of the body.
  pb(p, 'iron', dx0, Yf - 0.5, dz0, gx0, Yf + t, dz1);
  pb(p, 'iron', gx1, Yf - 0.5, dz0, dx1, Yf + t, dz1);
  pb(p, 'iron', gx0, Yf - 0.5, dz0, gx1, Yf + t, gz0);
  pb(p, 'iron', gx0, Yf - 0.5, gz1, gx1, Yf + t, dz1);
  pb(p, 'stoveGlass', gx0, Yf - 0.3, gz0, gx1, Yf - 0.2, gz1);
  // Handle: a vertical grip on two posts at the door's right edge, 1 9/16" out from the front.
  pb(p, 'dark', X1 - 1.4, Yf - 1.5625, zt - 16.4, X1 - 0.85, Yf - 1.0, zt - 11.6);
  for (const z of [zt - 16.1, zt - 12.3]) pb(p, 'dark', X1 - 1.35, Yf - 1.0, z, X1 - 0.9, Yf - 0.5, z + 0.4);
  pb(p, 'dark', X1 - 2.6, Yf - 0.6, zb + 0.45, X1 - 1.8, Yf, zb + 1.05); // air control
  // Convection grille across the top of the front: slats either side of a centre plate.
  for (const [a, b] of [[X0 + 1, S.x - 2.5], [S.x + 2.5, X1 - 1]]) {
    pb(p, 'dark', a, Yf - 0.04, zt - 2.3, b, Yf, zt - 0.6);
    for (const z of [zt - 2.15, zt - 1.7, zt - 1.25, zt - 0.8]) pb(p, 'iron', a, Yf - 0.14, z, b, Yf - 0.04, z + 0.2);
  }
  pb(p, 'iron', S.x - 2.5, Yf - 0.1, zt - 2.3, S.x + 2.5, Yf, zt - 0.6);
  // Blower and air intake on the back (the 22 1/4" overall depth).
  pb(p, 'iron', S.x - 5, Yb, zt - 12.7, S.x + 5, Yb + 1.2, zt - 8.8);
  pb(p, 'iron', S.x - 6, Yb, zt - 20.6, S.x + 6, Yb + S.rear, zt - 13.7);

  // Flue collar, then double-wall stovepipe (8" outside) to a trim collar at the ceiling.
  const fyFlue = Yf + S.flueFromFront;
  const ceil = ceilingZ(fyFlue);
  cylP(p, 'iron', S.x, fyFlue, zt, zt + 0.625, 3.4, 20);
  cylP(p, 'iron', S.x, fyFlue, zt + 0.625, ceil + 3, 4, 24);
  for (const z of [zt + 12, zt + 48, zt + 84]) if (z < ceil - 6) cylP(p, 'iron', S.x, fyFlue, z, z + 0.5, 4.15, 24);
  cylP(p, 'iron', S.x, fyFlue, ceil - 1.5, ceil + 1, 5.5, 24);
}

// ------------------------------------------------------------------ main

export interface RoomBuild {
  occluder: THREE.Mesh;
  pickables: THREE.Object3D[];
  solids: AABB[];
  lights: THREE.Object3D[];
  /** The track heads' spotlights (and their targets). */
  track: THREE.Object3D[];
  /** The under-shelf LED strips' area lights. */
  shelf: THREE.Object3D[];
  /** The soffit can lights over the fir shelves (spotlights and their targets). */
  cans: THREE.Object3D[];
  update: () => void;
}

export function buildRoom(world: THREE.Group, ix: Interactions): RoomBuild {
  const p = new Parts();

  // Floor (+ vestibule) and the outside ground
  pb(p, 'floor', -6, -6, -1, 348, 238, 0);
  pb(p, 'slate', K.hearth.x0, K.hearth.y0, 0, K.hearth.x1, K.hearth.y1, 0.12);

  // Walls
  for (const w of WALLS) wallBoxes(p, w);
  baseboards(p);

  // Quartz sill into window 0a
  pb(p, 'counter', 43, -2.9, 42, 79, 0.6, 42.75);

  // Ceiling (shed slope)
  {
    const g = new THREE.PlaneGeometry(354, 248, 1, 1);
    g.rotateX(Math.PI / 2); // facing down
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const X = pos.getX(i) + 171;
      const Y = -(pos.getZ(i)) + 118;
      pos.setXYZ(i, X, ceilingZ(Y), -Y);
    }
    g.computeVertexNormals();
    p.geom('ceiling', g);
  }

  // ---- North run architecture: soffit, stub (drywall jamb), crown, fillers, panels
  const N = K.north.back;
  pb(p, 'wall', 0, K.north.front, K.soffitZ, K.north.stubX1, N, 150);
  pb(p, 'wall', K.north.stubX0, K.north.front, 0, K.north.stubX1, N, 150);
  pb(p, 'finish', 0, 157, 84, 70.25, N, K.soffitZ);
  pb(p, 'finish', 0, 158.25, 0, 2.75, N, 84);
  pb(p, 'finish', 32.75, 157.75, 0, 33.5, N, 84);
  pb(p, 'finish', 69.5, 157.75, 0, 70.25, N, 84);
  pb(p, 'finish', 130.25, 157, 0, 131, N, 34.75);
  pb(p, 'counter', 70.25, 157, 34.75, 131, N, 36);
  // Backsplash tile stops at the top of the lowest fir shelf, so it ends hidden behind that board; painted
  // drywall above.
  const niche = BAYS.find((b) => b.id === 'OS-N')!;
  pb(p, 'tile', 70.25, N - 0.4, 36, 131, N, niche.shelfLevels![0].z);
  pb(p, 'wall', 33.5, 158.5, 70, 69.5, N, 72); // space between fridge and K6

  // ---- West run: corner, filler, end panel, counters, backsplash, hood
  pb(p, 'dark', 0, 0, 0, 21, 26.875, 4.5);
  pb(p, 'dark', 0, 0, 0, 25, 21, 4.5);
  pb(p, 'finish', 23.25, 24, 4.5, 24.75, 26.875, 34.5);
  pb(p, 'finish', 0, 110.875, 0, 25.5, K.west.end, 34.75);
  pb(p, 'counter', 0, 0, 34.75, K.west.front, K.range.y0, 36);
  pb(p, 'counter', 0, K.range.y1, 34.75, K.west.front, K.west.end, 36);
  pb(p, 'tile', 0, 0, 36, 0.4, K.west.end, 66);
  pb(p, 'steel', 0, K.range.y0, 66, 20, K.range.y1, 67.5);
  pb(p, 'wall', 0, K.range.y0, 67.5, 20, K.range.y1, 150);
  pb(p, 'emissive', 12, 60, 65.9, 15, 63, 66);
  pb(p, 'emissive', 12, 75, 65.9, 15, 78, 66);

  // ---- South run: end panel, counter with sink cutout, sink, faucet, backsplash
  pb(p, 'finish', K.south.end - 0.75, 0, 0, K.south.end, 25.5, 34.75); // end panel past K9
  const s = K.sink;
  pb(p, 'counter', 25.5, 0, 34.75, s.x0, K.south.front, 36);
  pb(p, 'counter', s.x1, 0, 34.75, K.south.end, K.south.front, 36);
  pb(p, 'counter', s.x0, 0, 34.75, s.x1, s.y0, 36);
  pb(p, 'counter', s.x0, s.y1, 34.75, s.x1, K.south.front, 36);
  buildSink(p);
  cylP(p, 'metal', 61, 1.75, 36, 37, 1.3, 14);
  cylP(p, 'metal', 61, 1.75, 37, 50, 0.55, 10);
  p.cylZ('metal', 0.55, 61, 50, -10, -1.75, 10);
  cylP(p, 'metal', 61, 10, 46, 50, 0.6, 10);
  pb(p, 'metal', 62, 1.5, 41, 65, 2, 41.6);
  pb(p, 'tile', 0, 0, 36, K.south.end, 0.4, 42);

  // ---- simplehuman CW1830 step can at the end of the run: brushed steel body with rounded corners,
  // black plastic base and lid rim, hinge at the back, pedal on the front. Its back is against the end panel
  // and the pedal faces along the wall toward the window.
  {
    const t = K.trash;
    const r = 1.25;
    // Can-local: u across the can (0..w), v from its back (0) to its front (d), Z up.
    const at = (u: number, v: number): [number, number] => [t.x0 + v, t.y0 + u];
    const box = (mat: MatKey, u0: number, v0: number, z0: number, u1: number, v1: number, z1: number) => {
      const [X0, Y0] = at(u0, v0);
      const [X1, Y1] = at(u1, v1);
      pb(p, mat, Math.min(X0, X1), Math.min(Y0, Y1), z0, Math.max(X0, X1), Math.max(Y0, Y1), z1);
    };
    const rounded = (mat: MatKey, u0: number, v0: number, z0: number, u1: number, v1: number, z1: number, rr = r) => {
      box(mat, u0 + rr, v0, z0, u1 - rr, v1, z1);
      box(mat, u0, v0 + rr, z0, u1, v1 - rr, z1);
      for (const [cu, cv] of [[u0 + rr, v0 + rr], [u1 - rr, v0 + rr], [u0 + rr, v1 - rr], [u1 - rr, v1 - rr]]) {
        const [X, Y] = at(cu, cv);
        cylP(p, mat, X, Y, z0, z1, rr, 12);
      }
    };
    const { w, d, h } = t;
    rounded('dark', 0, 0, 0, w, d, 1);
    rounded('steel', 0, 0, 1, w, d, h - 2.25);
    rounded('dark', 0, 0, h - 2.25, w, d, h - 1.6);
    rounded('steel', 0.1, 0.1, h - 1.6, w - 0.1, d - 0.1, h - 0.4);
    rounded('steel', 0.6, 0.6, h - 0.4, w - 0.6, d - 0.6, h, r - 0.5);
    box('dark', 3, -0.25, h - 3.5, w - 3, 0, h - 1.6); // lid hinge, touching the end panel
    const cu = w / 2;
    box('dark', cu - 5, d, 0.6, cu + 5, d + 0.5, 1.6); // pedal pivot housing
    box('steel', cu - 4.5, d, 1.2, cu + 4.5, d + 1.25, 2.2); // pedal
  }

  // ---- Wood stove (Supreme Novo 18 on its log-storage podium) + flue, heat pump head
  buildStove(p, world);
  pb(p, 'white', 268, 174, 92, 304, 183, 103);
  pb(p, 'dark', 270, 174, 92.5, 302, 174.2, 94);

  // ---- Sconces (A7.1): west wall over the shelves, south wall. Steel Lighting Co. Bel Air on the 11" straight arm.
  const sconce = (X: number, Y: number, nx: number, ny: number) => {
    const B = BEL_AIR;
    const r = B.dome / 2;
    const armZ = B.rim + B.arm;
    /** A cylinder along the wall normal, from d0 to d1 inches out from the wall, its axis at height z. */
    const outward = (radius: number, d0: number, d1: number, z: number, seg: number) => {
      const g = new THREE.CylinderGeometry(radius, radius, d1 - d0, seg);
      g.rotateZ(Math.PI / 2); // axis along x
      g.rotateY(Math.atan2(ny, nx)); // then along the wall normal
      const d = (d0 + d1) / 2;
      g.translate(X + nx * d, z, -(Y + ny * d));
      p.geom('sconce', g);
    };
    // Backplate, the arm's fitting on it, and the arm, which runs into the elbow over the dome's centre.
    outward(B.plate / 2, 0, B.plateT, armZ, 40);
    outward(0.8, B.plateT, B.plateT + 0.45, armZ, 20);
    outward(B.armR, B.plateT + 0.45, B.reach, armZ, 16);
    const [cx, cy] = [X + nx * B.reach, Y + ny * B.reach];
    // Dome: a hemisphere up to the socket hole, outer shell (black) and inner shell (white), and the rim's edge.
    const hole = 1;
    const topAngle = Math.acos(hole / r);
    const profile = Array.from({ length: 17 }, (_, i) => (topAngle * i) / 16).map((a) => new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)));
    const lathe = (scale: number) =>
      new THREE.LatheGeometry(profile.map((v) => new THREE.Vector2(v.x * scale, v.y)), 64).translate(cx, B.rim, -cy);
    p.geom('sconce', lathe(1));
    p.geom('sconceInterior', insideOut(lathe(0.985)));
    p.geom('sconce', new THREE.TorusGeometry(r * 0.9925, 0.045, 6, 64).rotateX(Math.PI / 2).translate(cx, B.rim, -cy));
    // Socket cap on top (washer and hex nut), then the elbow: a post rising from the nut, rounded over at the top.
    const crown = B.rim + r * Math.sin(topAngle);
    p.cylY('sconce', 1.05, cx, crown - 0.02, crown + 0.15, -cy, 24);
    p.cylY('sconce', 0.85, cx, crown + 0.15, crown + 0.5, -cy, 6);
    const capZ = B.rim + B.top - B.elbowR;
    p.cylY('sconce', B.elbowR, cx, crown + 0.5, capZ, -cy, 16);
    p.geom('sconce', new THREE.SphereGeometry(B.elbowR, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(cx, capZ, -cy));
    // Inside: the socket, and the bulb hanging from it.
    p.cylY('dark', 0.7, cx, B.rim + 3.3, crown, -cy, 16);
    p.cylY('sconceBulb', 1.0, cx, B.rim + B.bulb + 0.7, B.rim + 3.3, -cy, 16, 0.55);
    p.geom('sconceBulb', new THREE.SphereGeometry(1.2, 16, 12).translate(cx, B.rim + B.bulb, -cy));
  };
  for (const [X, Y, nx, ny] of SCONCES) sconce(X, Y, nx, ny);

  // ---- LED strips under the shelves by the range, the sink and the coffee bar.
  for (const b of STRIP_BAYS) {
    const { alongX, a0, a1, c, z } = shelfStrip(b);
    const box = (mat: MatKey, ia: number, w: number, z0: number, z1: number) =>
      alongX ? pb(p, mat, a0 + ia, c - w, z0, a1 - ia, c + w, z1) : pb(p, mat, c - w, a0 + ia, z0, c + w, a1 - ia, z1);
    box('steelDark', 0, 0.3, z - 0.35, z);
    box('ledStrip', 0.1, 0.25, z - 0.4, z - 0.35);
  }

  // ---- Can lights in the soffit: white trim ring, dark baffle, lens (layered just below the drywall).
  for (const { X, Y } of CANS) {
    const z = K.soffitZ;
    cylP(p, 'white', X, Y, z - 0.08, z + 0.2, 1.75, 20);
    cylP(p, 'dark', X, Y, z - 0.1, z - 0.08, 1.3, 20);
    cylP(p, 'canLens', X, Y, z - 0.12, z - 0.1, 0.75, 16);
  }

  // ---- Track rails and heads: a black channel set into the ceiling; each head is an adapter, a short stem
  // and a cylinder with a lens at the bottom.
  for (const Y of TRACK.rows) {
    const z = ceilingZ(Y + 0.75); // the lower edge of the sloped ceiling across the 1½" channel
    pb(p, 'dark', TRACK.x0, Y - 0.75, z - 0.12, TRACK.x1, Y + 0.75, z + 1);
    for (const X of trackHeadXs()) {
      pb(p, 'iron', X - 0.7, Y - 0.55, z - 1, X + 0.7, Y + 0.55, z - 0.12);
      cylP(p, 'iron', X, Y, z - 2.3, z - 1, 0.3, 8);
      cylP(p, 'iron', X, Y, z - TRACK.drop + 0.05, z - 2.3, 1.35, 16);
      cylP(p, 'trackLens', X, Y, z - TRACK.drop, z - TRACK.drop + 0.08, 1.1, 16);
    }
  }

  // ---- Living furniture (as drawn, simplified)
  // Dining table (round, ∅56") + 4 chairs
  {
    const tx = 166;
    const ty = 63.7;
    const g = new THREE.CylinderGeometry(28, 28, 1.25, 64);
    g.translate(tx, 29.4, -ty);
    p.geom('wood', g);
    cylP(p, 'wood', tx, ty, 2, 28.75, 3, 12);
    cylP(p, 'wood', tx, ty, 0, 2, 11, 16, 10);
    const chair = (cx: number, cy: number, ang: number) => {
      rb(p, 'wood', cx, cy, ang, -8.5, -8.5, 17, 8.5, 8.5, 18.5);
      rb(p, 'wood', cx, cy, ang, -8.5, -9.5, 18.5, 8.5, -8.5, 33);
      for (const [lx, ly] of [[-7.5, -7.5], [7.5, -7.5], [-7.5, 7.5], [7.5, 7.5]]) rb(p, 'wood', cx, cy, ang, lx - 0.6, ly - 0.6, 0, lx + 0.6, ly + 0.6, 17);
    };
    chair(tx, ty + 34, Math.PI);
    chair(tx, ty - 34, 0);
    chair(tx - 34, ty, -Math.PI / 2);
    chair(tx + 34, ty, Math.PI / 2);
  }
  // Rug, sectional, chaise, armchair, coffee table, side table
  pb(p, 'rug', 217.6, 2.4, 0, 325.6, 96.8, 0.35);
  pb(p, 'fabric', 224, 2, 3, 336, 41.5, 16);
  pb(p, 'fabric', 224, 2, 16, 336, 10, 32);
  pb(p, 'fabric', 224, 10, 16, 230, 41.5, 25);
  for (let x = 230; x < 336 - 1; x += 35.3) pb(p, 'fabric2', x + 0.3, 10.3, 16, x + 35, 41, 20.5);
  pb(p, 'fabric', 296, 41.5, 3, 329, 65, 16);
  pb(p, 'fabric2', 296.3, 41.5, 16, 328.7, 64.7, 20.5);
  pb(p, 'fabric', 329, 10, 3, 336, 65, 25);
  pb(p, 'fabric2', 236, 5, 32, 256, 9, 44);
  for (const [lx, ly] of [[226, 4], [334, 4], [226, 39], [327, 63], [298, 63]]) pb(p, 'dark', lx - 1, ly - 1, 0, lx + 1, ly + 1, 3);
  {
    const ax = 218;
    const ay = 97;
    const ang = -Math.PI * 0.75; // faces south-east
    rb(p, 'leather', ax, ay, ang, -14, -14, 3, 14, 14, 16);
    rb(p, 'leather', ax, ay, ang, -14, -14, 16, 14, -8, 31);
    rb(p, 'leather', ax, ay, ang, -14, -8, 16, -10, 14, 24);
    rb(p, 'leather', ax, ay, ang, 10, -8, 16, 14, 14, 24);
    rb(p, 'fabric2', ax, ay, ang, -10, -8, 16, 10, 14, 19.5);
  }
  cylP(p, 'wood', 264, 74, 14.5, 16, 18, 24);
  cylP(p, 'iron', 264, 74, 0, 14.5, 10, 16, 8);
  cylP(p, 'wood', 221, 14.4, 21, 22, 8.5, 16);
  cylP(p, 'iron', 221, 14.4, 0, 21, 1, 8);
  cylP(p, 'iron', 221, 14.4, 0, 0.6, 6, 12);

  const occluder = p.build();
  occluder.name = 'room';
  world.add(occluder);

  // Outside: ground + a few trees seen through the windows
  const out = new Parts();
  out.quadY('ground', -3000, -3000, 3000, 3000, -2);
  const trees: [number, number, number][] = [
    [-160, -260, 1.1], [60, -330, 1.4], [260, -280, 1.0], [460, -350, 1.3], [520, -120, 0.9], [-220, 60, 1.2], [-280, 220, 1.0], [600, 120, 1.2], [140, -520, 1.6], [-60, -480, 1.2],
  ];
  // Trees beyond the code's 'south' wall stand on the house's real east side (see plan.ts): apple trees there,
  // added below. Conifers elsewhere.
  const eastSide = ([, y]: [number, number, number]) => y < 0;
  for (const [x, y, sc] of trees.filter((t) => !eastSide(t))) {
    out.cylY('bark', 7 * sc, x, -2, 90 * sc, -y, 8, 5 * sc);
    out.cylY('foliage', 60 * sc, x, 60 * sc, 300 * sc, -y, 9, 0);
  }
  pb(out, 'wall', -6, -6, 160, 348, 238, 168); // roof slab (seen from outside only)
  const outside = out.build();
  world.add(outside);

  // Apple trees on the east side: each its own shape (seed) and turn, sized a little with the old tree's scale.
  trees.filter(eastSide).forEach(([x, y, sc], i) => {
    const tree = new THREE.Mesh(appleTreeGeometry(i + 1), MAT.fur);
    tree.position.set(x, -2, -y);
    tree.scale.setScalar(0.85 + 0.3 * (sc - 1));
    tree.rotation.y = i * 1.7;
    world.add(tree);
  });

  // A white-tailed buck in the yard, ~16' out from the kitchen window over the sink (0a), side-on and
  // looking back at the house. From the sink it stands whole above the 42" sill.
  const deer = new THREE.Mesh(deerGeometry(), MAT.fur);
  deer.position.set(66, -2, 190); // plan X 66, Y -190, on the outside ground
  deer.rotation.y = 0.35; // walking along the wall, quartering slightly toward it
  world.add(deer);

  const pickables: THREE.Object3D[] = [];
  buildFridge(world, ix, pickables);

  // Under-shelf strips: 3000K, a thin panel of light facing straight down (a linear wash on the counter and
  // backsplash, as LED tape gives), no shadows.
  const shelf: THREE.Object3D[] = [];
  for (const b of STRIP_BAYS) {
    const { alongX, a0, a1, c, z } = shelfStrip(b);
    const len = (a1 - a0 - 0.2) * IN;
    const l = new THREE.RectAreaLight(0xffe2c0, 50, alongX ? len : 0.5 * IN, alongX ? 0.5 * IN : len);
    const mid = (a0 + a1) / 2;
    const [X, Y] = alongX ? [mid, c] : [c, mid];
    l.position.set(X * IN, (z - 0.42) * IN, -Y * IN);
    l.rotation.x = -Math.PI / 2; // emit downward
    shelf.push(l);
  }

  // Can lights: 2700K, aimed straight down with a soft ~29° beam, casting shadows (the fir shelves below).
  const cans: THREE.Object3D[] = [];
  for (const { X, Y } of CANS) {
    const l = castsShadow(new THREE.SpotLight(0xffd8a8, 3, 0, 0.5, 0.6, 2), 1);
    l.position.set(X * IN, (K.soffitZ - 0.2) * IN, -Y * IN);
    l.target.position.set(X * IN, 0, -Y * IN);
    cans.push(l, l.target);
  }

  // Track heads: 3000K floods aimed straight down (soft edge out to ~34° off axis, so neighbouring pools
  // overlap at counter height), no shadows.
  const track: THREE.Object3D[] = [];
  for (const Y of TRACK.rows) {
    const z = ceilingZ(Y + 0.75) - TRACK.drop - 0.1;
    for (const X of trackHeadXs()) {
      // Part of their light goes through the shadowed overhead light instead (see TRACK_OVERHEAD in lighting.ts).
      const l = castsShadow(new THREE.SpotLight(0xffe6c8, 6, 0, 0.6, 0.65, 2), 1, false); // intensity and shadow set by lighting.ts
      l.position.set(X * IN, z * IN, -Y * IN);
      l.target.position.set(X * IN, 0, -Y * IN);
      track.push(l, l.target);
    }
  }

  // Sconce lights: warm (2700K) from the bulb, which hangs inside each dome, so the rim cuts the light off about
  // 75° from straight down. They cast shadows (the shelves and what's on them).
  const lights: THREE.Object3D[] = [];
  for (const [X, Y, nx, ny] of SCONCES) {
    const x = (X + nx * BEL_AIR.reach) * IN;
    const z = -(Y + ny * BEL_AIR.reach) * IN;
    const l = castsShadow(new THREE.SpotLight(0xffd2a1, 0.55, 0, 1.35, 0.7, 2), 2.5); // past the bulb (r 1.2")
    l.position.set(x, (BEL_AIR.rim + BEL_AIR.bulb) * IN, z);
    l.target.position.set(x, 0, z);
    lights.push(l, l.target);
  }

  return {
    occluder,
    pickables,
    solids: wallSolids(), // walls only: you can walk through furniture and cabinets
    lights,
    track,
    shelf,
    cans,
    update: () => {},
  };
}
