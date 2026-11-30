import * as THREE from 'three';
import { Parts } from '../world/geom';
import { MAT, type MatKey } from '../world/materials';
import type { Interactable, Interactions } from '../interact';
import { CONFIG_BY_ID, configsFor, type CabConfig, type RowSpec } from './configs';
import type { BaySpec, CompKind } from './types';
import { canAdd, pack, placementPosition, type Placement, type Space } from '../items/pack';
import { itemGeometry } from '../items/catalog';
import { fmtIn } from '../units';
import { STYLE, doorStyle } from './bellmont';

const T = 0.75; // panel thickness
const BK = 0.5; // back panel
const GAP = 0.0625; // reveal between fronts
const SINK_BOTTOM = 25.75; // underside of the sink basin
const FACING_ROT = { S: 0, E: Math.PI / 2, N: Math.PI, W: -Math.PI / 2 } as const;
/** Countertops are drawn with the room; bays only add an invisible slab over them for aiming at. */
const PICK_MAT = new THREE.MeshBasicMaterial({ visible: false });
/** Clear height above a countertop with nothing over it. */
export const OPEN_COUNTER_CLEAR = 30;

export interface Compartment {
  key: string;
  label: string;
  bayId: string;
  space: Space;
  group: THREE.Group;
  /** Contents are visible when any of these is open (empty list: always visible). */
  openers: Interactable[];
  /** What to open to show this compartment. */
  reveal: Interactable[];
  /** The moving part the items ride on (for "E" on an item). */
  carrier?: Interactable;
  items: string[];
  placed: Placement[];
}

export interface BayState {
  config: string;
  contents: Record<string, string[]>;
  /** Items displaced by a layout change, waiting for room. */
  overflow?: string[];
}

/** Closed storage is filled from the front so contents are visible when opened. */
const FRONT_FIRST = new Set<CompKind>(['drawer', 'shelf', 'rollout', 'undersink', 'waste', 'trays', 'dwLower', 'dwUpper', 'dishDrawer']);

type Row = RowSpec & { y0: number; y1: number; index: number; top: boolean; bottom: boolean };

export class Bay {
  readonly root = new THREE.Group();
  config!: CabConfig;
  compartments: Compartment[] = [];
  interactables: Interactable[] = [];
  pickables: THREE.Object3D[] = [];
  overflow: string[] = [];
  private ownedGeoms: THREE.BufferGeometry[] = [];
  readonly W: number;
  readonly D: number;

  constructor(readonly spec: BaySpec, private ix: Interactions, configId: string) {
    this.W = spec.end - spec.start;
    this.D = spec.depth;
    const s = spec;
    const oX = s.facing === 'S' ? s.start : s.facing === 'N' ? s.end : s.back;
    const oY = s.facing === 'E' ? s.start : s.facing === 'W' ? s.end : s.back;
    this.root.position.set(oX, 0, -oY);
    this.root.rotation.y = FACING_ROT[s.facing];
    this.root.name = `bay-${s.id}`;
    this.build(configId);
  }

  get id() {
    return this.spec.id;
  }

  get kindLabel() {
    const k = this.spec.kind;
    if (k === 'table') return 'Open prep table';
    if (k === 'counter') return 'Countertop';
    if (this.spec.tags?.includes('corner')) return 'Base cabinet beside a blind corner';
    return k === 'tall' ? 'Tall cabinet' : k === 'wall' ? 'Wall cabinet' : k === 'shelf' ? 'Open shelving' : k === 'island' ? 'Island cabinet' : 'Base cabinet';
  }

  // ------------------------------------------------------------------ state

  state(): BayState {
    const contents: Record<string, string[]> = {};
    for (const c of this.compartments) if (c.items.length) contents[c.key] = [...c.items];
    return { config: this.config.id, contents, ...(this.overflow.length ? { overflow: [...this.overflow] } : {}) };
  }

  /** Apply a saved state. Returns item ids that no longer fit anywhere. */
  load(st: BayState): string[] {
    if (st.config !== this.config.id && CONFIG_BY_ID.has(st.config)) this.rebuild(st.config);
    for (const c of this.compartments) c.items = [];
    const dropped: string[] = [];
    const homeless: string[] = [];
    for (const [key, ids] of Object.entries(st.contents)) {
      const c = this.compartments.find((x) => x.key === key);
      if (!c) homeless.push(...ids);
      else c.items = [...ids];
    }
    // Saved under a compartment this layout no longer has (e.g. an appliance changed): place where it fits.
    for (const id of homeless) {
      const dest = this.compartments.find((c) => canAdd(c.space, c.items, id).ok);
      if (dest) dest.items.push(id);
      else dropped.push(id);
    }
    for (const c of this.compartments) dropped.push(...this.refreshItems(c));
    this.overflow = [...(st.overflow ?? []), ...dropped];
    return dropped;
  }

  /** Swap the configuration, re-homing items where they fit. Returns dropped item ids. */
  setConfig(configId: string): string[] {
    const old = this.compartments.map((c) => ({ key: c.key, items: [...c.items] }));
    old.push({ key: '__overflow', items: this.overflow });
    this.rebuild(configId);
    const dropped: string[] = [];
    // Same key first, then anywhere it fits.
    for (const o of old) {
      for (const id of o.items) {
        const order = [
          ...this.compartments.filter((c) => c.key === o.key),
          ...this.compartments.filter((c) => c.key !== o.key),
        ];
        const dest = order.find((c) => canAdd(c.space, c.items, id).ok);
        if (dest) dest.items.push(id);
        else dropped.push(id);
      }
    }
    for (const c of this.compartments) dropped.push(...this.refreshItems(c));
    this.overflow = dropped;
    return dropped;
  }

  /** Re-lay-out a compartment's items. Returns ids that did not fit (and removes them). */
  refreshItems(c: Compartment): string[] {
    for (const ch of [...c.group.children]) c.group.remove(ch);
    const r = pack(c.space, c.items);
    c.placed = r.placed;
    c.items = r.placed.map((p) => p.id);
    const v = new THREE.Vector3();
    for (const p of r.placed) {
      const m = new THREE.Mesh(itemGeometry(p.id), MAT.item);
      placementPosition(p, v);
      if (FRONT_FIRST.has(c.space.kind)) v.z = c.space.d - v.z;
      m.position.copy(v);
      m.quaternion.copy(p.quat);
      m.userData = { bayId: this.id, compKey: c.key, itemId: p.id, interactableId: c.carrier?.id };
      c.group.add(m);
    }
    return r.failed;
  }

  updateVisibility() {
    for (const c of this.compartments) {
      c.group.visible = c.openers.length === 0 || c.openers.some((o) => o.t > 0.01);
    }
  }

  dispose() {
    this.ix.removeWhere((i) => i.bayId === this.id);
    for (const g of this.ownedGeoms) g.dispose();
    this.ownedGeoms = [];
    this.root.clear();
    this.compartments = [];
    this.interactables = [];
    this.pickables = [];
  }

  /** Rebuild in the current cabinet style (door style, hardware, drawer boxes), keeping layout and contents. */
  restyle(): string[] {
    const st = this.state();
    this.rebuild(this.config.id);
    return this.load(st);
  }

  private rebuild(configId: string) {
    this.dispose();
    this.build(configId);
  }

  // ------------------------------------------------------------------ building

  private mesh(p: Parts, parent: THREE.Object3D, pickable = true) {
    const m = p.build();
    this.ownedGeoms.push(m.geometry);
    m.userData.bayId = this.id;
    parent.add(m);
    if (pickable) this.pickables.push(m);
    return m;
  }

  private comp(key: string, label: string, kind: CompKind, parent: THREE.Object3D, origin: [number, number, number], w: number, d: number, h: number, opts: Partial<Compartment> = {}): Compartment {
    const group = new THREE.Group();
    group.position.set(...origin);
    parent.add(group);
    const c: Compartment = {
      key, label, bayId: this.id, group,
      space: { kind, w, d, h },
      openers: [], reveal: [], items: [], placed: [], ...opts,
    };
    this.compartments.push(c);
    return c;
  }

  private addIx(i: Omit<Interactable, 't' | 'target' | 'requires' | 'dependents' | 'bayId'> & Partial<Interactable>) {
    const full: Interactable = { t: 0, target: 0, requires: [], dependents: [], bayId: this.id, ...i };
    this.interactables.push(full);
    for (const p of full.pick) {
      p.userData.bayId = this.id;
      this.pickables.includes(p) || this.pickables.push(p);
    }
    this.ix.add(full);
    return full;
  }

  private build(configId: string) {
    // A saved layout that no longer fits this bay (e.g. after the bay was narrowed) falls back to the default.
    const fits = configsFor(this.spec).some((c) => c.id === configId);
    const cfg = (fits && CONFIG_BY_ID.get(configId)) || CONFIG_BY_ID.get(this.spec.defaultConfig)!;
    this.config = cfg;
    if (this.spec.kind === 'shelf') return this.buildShelves();
    if (this.spec.kind === 'counter') return this.buildCounter();

    const { W, D } = this;
    const kind = this.spec.kind;
    const toe = this.spec.toe ?? (kind === 'wall' ? 0 : 4.5);
    const bandBottom = this.spec.bottom ?? (kind === 'wall' ? 72 : toe);
    const bandTop = this.spec.top ?? 34.5;
    const special = cfg.rows.some((r) => r.t === 'range' || r.t === 'dw' || r.t === 'corner' || r.t === 'table');

    // Row layout
    const fixed = cfg.rows.reduce((s, r) => s + (r.h === 'rest' ? 0 : r.h), 0);
    const nRest = cfg.rows.filter((r) => r.h === 'rest').length || 1;
    const restH = (bandTop - bandBottom - fixed) / nRest;
    let y = bandTop;
    const rows: Row[] = cfg.rows.map((r, index) => {
      const h = r.h === 'rest' ? restH : r.h;
      const row = { ...r, y1: y, y0: y - h, index, top: index === 0, bottom: index === cfg.rows.length - 1 } as Row;
      y -= h;
      return row;
    });

    const carcass = new Parts();
    const sinkCfg = cfg.tag === 'sink';
    if (!special) {
      carcass
        .box('interior', 0, bandBottom, 0, T, bandTop, D)
        .box('interior', W - T, bandBottom, 0, W, bandTop, D)
        .box('interior', T, bandBottom, 0, W - T, bandBottom + T, D)
        .box('interior', T, bandBottom + T, 0, W - T, bandTop - T, BK);
      // A sink base has no top, only rails at the back and front, clear of the undermount basin.
      if (sinkCfg) carcass.box('interior', T, bandTop - T, 0, W - T, bandTop, 2.5).box('interior', T, bandTop - T, D - 3, W - T, bandTop, D);
      else carcass.box('interior', T, bandTop - T, 0, W - T, bandTop, D);
      if (toe > 0) carcass.box('dark', 0, 0, 0, W, toe, D - 3);
      // Dividers between open-interior rows and their neighbours
      for (let i = 0; i < rows.length - 1; i++) {
        const a = rows[i];
        const b = rows[i + 1];
        const interior = (r: Row) => r.t === 'doors' || r.t === 'open';
        if ((interior(a) || interior(b)) && !(sinkCfg && i === 0)) {
          carcass.box('interior', T, a.y0 - T / 2, BK, W - T, a.y0 + T / 2, D);
        }
      }
    }

    for (const row of rows) {
      switch (row.t) {
        case 'drawer': this.drawerRow(row); break;
        case 'doors': this.doorsRow(row, carcass, bandBottom, bandTop); break;
        case 'open': this.openRow(row, carcass, bandBottom, bandTop); break;
        case 'false': this.front(carcass, GAP, row.y0 + GAP, W - GAP, row.y1 - GAP, D, D + T, true); break;
        case 'tipout': this.tipoutRow(row); break;
        case 'waste': this.wasteRow(row); break;
        case 'pullout': this.pulloutRow(row); break;
        case 'dw': this.dishwasher(carcass); break;
        case 'range': this.range(carcass); break;
        case 'corner': this.cornerRow(row, carcass, bandBottom, bandTop); break;
        case 'table': this.tableRow(row); break;
      }
    }

    if (cfg.tag === 'sink') {
      // Drains from both bowls of the double sink (15 1/2" apart, 9" from the wall) joined by a continuous
      // waste into one P-trap, plus supply lines, for a sense of what eats the space.
      const cx = W / 2;
      const dz = 9;
      carcass
        .cylY('steelDark', 0.75, cx - 7.75, SINK_BOTTOM - 2.5, SINK_BOTTOM, dz, 6)
        .cylY('steelDark', 0.75, cx + 7.75, SINK_BOTTOM - 2.5, SINK_BOTTOM, dz, 6)
        .cylX('steelDark', 0.75, cx - 7.75, cx + 7.75, SINK_BOTTOM - 2.5, dz, 6)
        .cylY('steelDark', 0.75, cx, SINK_BOTTOM - 4.5, SINK_BOTTOM - 2.5, dz, 6)
        .cylZ('steelDark', 0.75, cx, SINK_BOTTOM - 4.5, BK, dz, 6)
        .cylY('steel', 0.25, cx + 5, 14, SINK_BOTTOM, 2.5)
        .cylY('steel', 0.25, cx - 9, 14, SINK_BOTTOM, 2.5);
    }
    if (!carcass.empty) this.mesh(carcass, this.root);
  }

  /** Single swing door across [x0, x1]. */
  private singleDoor(id: string, label: string, y0: number, y1: number, x0: number, x1: number, hinge: 'left' | 'right') {
    const pivot = new THREE.Group();
    pivot.position.set(hinge === 'left' ? x0 : x1, 0, this.D);
    this.root.add(pivot);
    const p = new Parts();
    const dw = x1 - x0;
    const [xa, xb] = hinge === 'left' ? [GAP, dw - GAP] : [-dw + GAP, -GAP];
    this.front(p, xa, y0 + GAP, xb, y1 - GAP, 0, T, false);
    const len = Math.min(8, y1 - y0 - 4);
    this.pull(p, hinge === 'left' ? xb - 1.4 : xa + 1.4, y1 - 2.5 - len / 2, len, true, T, [xa, y0 + GAP, xb, y1 - GAP]);
    p.box('interior', xa + 0.5, y0 + 0.5, -0.02, xb - 0.5, y1 - 0.5, 0);
    const m = this.mesh(p, pivot);
    const sign = hinge === 'left' ? -1 : 1;
    const ang = this.maxDoorAngle(hinge);
    return this.addIx({ id, label, kind: 'door', duration: 0.45, pick: [m], apply: (e) => (pivot.rotation.y = sign * e * ang) });
  }

  /**
   * A door hinged on the blind-corner side swings toward the perpendicular run, so it stops short of
   * that run's drawer pulls (~83°) instead of the usual ~103°.
   */
  private maxDoorAngle(hinge: 'left' | 'right') {
    return this.spec.tags?.includes('corner') && hinge === 'right' ? 1.45 : 1.8;
  }

  /** Wire basket: floor + low rails. */
  private basket(p: Parts, x0: number, x1: number, z0: number, z1: number, by: number) {
    p.box('steelDark', x0, by, z0, x1, by + 0.3, z1);
    for (let x = x0 + 1.5; x < x1 - 0.5; x += 1.5) p.box('steel', x, by + 0.3, z0, x + 0.12, by + 0.42, z1);
    p.box('steel', x0, by, z0, x0 + 0.2, by + 3.5, z1)
      .box('steel', x1 - 0.2, by, z0, x1, by + 3.5, z1)
      .box('steel', x0, by, z0, x1, by + 3.5, z0 + 0.2)
      .box('steel', x0, by, z1 - 0.2, x1, by + 3.5, z1)
      .box('steel', x0, by + 3.3, z0, x1, by + 3.5, z1 - (z1 - z0) + 0.2);
  }

  /**
   * Blind corner: the box runs past the right end of the opening into the dead corner behind the
   * neighbouring run. Local x 0..W is the opening; W..W+blind is hidden.
   */
  private cornerRow(row: Extract<Row, { t: 'corner' }>, carcass: Parts, bandBottom: number, bandTop: number) {
    const { W, D } = this;
    const WB = W + (this.spec.blind ?? 0);
    const floorY = bandBottom + T;
    const ceilY = bandTop - T;
    const toe = this.spec.toe ?? 4.5;
    carcass
      .box('interior', 0, bandBottom, 0, T, bandTop, D)
      .box('interior', WB - T, bandBottom, 0, WB, bandTop, D)
      .box('interior', T, bandBottom, 0, WB - T, floorY, D)
      .box('interior', T, ceilY, 0, WB - T, bandTop, D)
      .box('interior', T, floorY, 0, WB - T, ceilY, BK)
      .box('interior', W + 0.75, floorY, D - T, WB - T, ceilY, D) // blind panel behind the other run
      .box('finish', W, bandBottom, D, W + 0.5, bandTop, D + T); // filler where the runs meet
    if (toe > 0) carcass.box('dark', 0, 0, 0, W, toe, D - 3);
    const id = `${this.id}:r${row.index}`;
    const hinge = this.spec.hinge ?? 'left';

    if (row.mode === 'door') {
      const d = this.singleDoor(id, 'corner door', row.y0, row.y1, 0, W, hinge);
      const c = (ceilY - floorY - T) / 2;
      const sy = floorY + c;
      carcass.box('interior', T, sy, BK, WB - T, sy + T, D - T - 0.25);
      for (let k = 0; k < 2; k++) {
        this.comp(`r${row.index}s${k}`, k === 0 ? 'Bottom (runs into the corner)' : 'Shelf (runs into the corner)', 'shelf', this.root,
          [T, floorY + k * (c + T), BK], WB - 2 * T, D - BK - T - 0.5, c - 0.25, { openers: [d], reveal: [d] });
      }
      return;
    }

    if (row.mode === 'susan') {
      const d = this.singleDoor(id, 'corner door', row.y0, row.y1, 0, W, hinge);
      const R = 11.25;
      const cx = 13;
      const cz = 12.25;
      carcass.cylY('steel', 0.6, cx, floorY, ceilY, cz, 10);
      const levels = [floorY + 0.75, floorY + 14.5];
      const tiers: THREE.Group[] = [];
      const meshes: THREE.Object3D[] = [];
      const comps: Compartment[] = [];
      levels.forEach((ty, k) => {
        const g = new THREE.Group();
        g.position.set(cx, 0, cz);
        this.root.add(g);
        tiers.push(g);
        const p = new Parts();
        p.cylY('steelDark', R, 0, ty, ty + 0.5, 0, 40).cylY('edge', R - 0.5, 0, ty + 0.5, ty + 0.55, 0, 40).cylY('steel', 1.6, 0, ty, ty + 1.2, 0, 16);
        meshes.push(this.mesh(p, g));
        const top = ty + 0.55;
        const h = k === 0 ? levels[1] - top - 0.4 : ceilY - top - 0.25;
        comps.push(this.comp(`r${row.index}t${k}`, k === 0 ? 'Lazy susan, lower tier' : 'Lazy susan, upper tier', 'shelf', g,
          [-7.6, top, -7.6], 15.2, 15.2, h, { openers: [d], reveal: [d] }));
      });
      const spin = this.addIx({
        id: `${this.id}:susan`, label: 'lazy susan', kind: 'spin', duration: 0.6, pick: meshes, requires: [d],
        apply: (e) => tiers.forEach((g) => (g.rotation.y = (e * Math.PI) / 2)),
      });
      for (const c of comps) c.carrier = spin;
      return;
    }

    if (row.mode === 'halfmoon' || row.mode === 'optimizer') {
      const d = this.singleDoor(id, 'corner door', row.y0, row.y1, 0, W, hinge);
      if (row.mode === 'halfmoon') this.halfMoon(row, carcass, floorY, ceilY, d);
      else this.optimizer(row, floorY, ceilY, d);
      return;
    }

    // 'magic': front baskets ride out on the door and swing aside; corner baskets then slide out of the dead space.
    const fg = new THREE.Group();
    this.root.add(fg);
    const fp = new Parts();
    this.front(fp, GAP, row.y0 + GAP, W - GAP, row.y1 - GAP, D, D + T, false);
    this.pull(fp, 1.6, row.y1 - 6.5, 8, true, D + T, [GAP, row.y0 + GAP, W - GAP, row.y1 - GAP]);
    fp.box('steelDark', 1.25, floorY, D - 1.25, 1.75, ceilY - 1, D - 0.5).box('steelDark', W - 1.75, floorY, D - 1.25, W - 1.25, ceilY - 1, D - 0.5);
    const fLevels = [floorY + 3, floorY + 15];
    for (const by of fLevels) this.basket(fp, 2, W - 2, 4, D - 1.5, by);
    const front = this.addIx({
      id, label: 'corner pull-out', kind: 'drawer', duration: 0.8, pick: [this.mesh(fp, fg)],
      apply: (e) => {
        fg.position.z = Math.min(1, e * 1.4) * 21;
        fg.position.x = -Math.max(0, e * 1.4 - 0.4) * 17;
      },
    });
    const cg = new THREE.Group();
    this.root.add(cg);
    const cp = new Parts();
    const cx0 = 22;
    const cx1 = 38;
    cp.box('steelDark', cx0, floorY, 2.5, cx0 + 0.5, ceilY - 1, 3).box('steelDark', cx1 - 0.5, floorY, 2.5, cx1, ceilY - 1, 3);
    const cLevels = [floorY + 2, floorY + 15];
    for (const by of cLevels) this.basket(cp, cx0, cx1, 2.5, 20.5, by);
    const corner = this.addIx({
      id: `${id}:corner`, label: 'corner baskets', kind: 'drawer', duration: 0.7, pick: [this.mesh(cp, cg)], requires: [front], waitFor: 0.95,
      apply: (e) => {
        cg.position.x = -Math.min(1, e * 1.6) * 21;
        cg.position.z = Math.max(0, e * 1.6 - 0.6) * 10;
      },
    });
    front.dependents = [corner];
    fLevels.forEach((by, k) => {
      const h = k === 0 ? fLevels[1] - (by + 0.3) - 0.5 : ceilY - (by + 0.3) - 0.25;
      this.comp(`r${row.index}f${k}`, k === 0 ? 'Front basket, lower' : 'Front basket, upper', 'rollout', fg,
        [2.4, by + 0.3, 4.4], W - 4.8, D - 6.3, h, { openers: [front], reveal: [front], carrier: front });
    });
    cLevels.forEach((by, k) => {
      const h = k === 0 ? cLevels[1] - (by + 0.3) - 0.5 : ceilY - (by + 0.3) - 0.25;
      this.comp(`r${row.index}c${k}`, k === 0 ? 'Corner basket, lower' : 'Corner basket, upper', 'rollout', cg,
        [cx0 + 0.4, by + 0.3, 2.9], cx1 - cx0 - 0.8, 17.2, h, { openers: [front], reveal: [corner], carrier: corner });
    });
  }

  /*
   * Half-moon and optimizer layouts keep the ordinary door, hinged on the corner side. Open, it sits
   * along x ≈ 15.8–18 out to z ≈ 42, so anything leaving the cabinet has to stay left of x ≈ 15.3
   * (local x runs from the opening's free side toward the corner, z = D is the carcass front).
   * Left of x = 0 and in front of z ≈ 25.9 is the aisle in front of K10, past its door pulls.
   */

  /**
   * Half-moon swing-out: two D-shaped trays on a pivot post at the middle of their straight edge.
   * They swing 90° out through the opening, then slide forward along that straight rail until its
   * end reaches the post. R is the largest radius whose bulge clears the free-side jamb while its
   * rail clears the open door.
   */
  private halfMoon(row: Extract<Row, { t: 'corner' }>, carcass: Parts, floorY: number, ceilY: number, d: Interactable) {
    const R = 13.5;
    const px = 15;
    const pz = this.D - 1.4; // stowed rail stays clear of the blind panel
    const slide = R - 0.5;
    carcass.cylY('steel', 0.45, px, floorY, ceilY, pz, 10);
    const levels = [floorY + 1, floorY + 14.5];
    const tiers: { pivot: THREE.Group; tray: THREE.Group }[] = [];
    const meshes: THREE.Object3D[] = [];
    const comps: Compartment[] = [];
    // Clear box inscribed in the D (inside the rim, clear of the post).
    const cw = 16.5;
    const cd = 9.5;
    levels.forEach((ty, k) => {
      const pivot = new THREE.Group();
      pivot.position.set(px, 0, pz);
      this.root.add(pivot);
      const tray = new THREE.Group();
      pivot.add(tray);
      tiers.push({ pivot, tray });
      const p = new Parts();
      const half = (r: number, y0: number, y1: number, mat: MatKey) => {
        const g = new THREE.CylinderGeometry(r, r, y1 - y0, 32, 1, false, Math.PI / 2, Math.PI); // z ≤ 0 half
        g.translate(0, (y0 + y1) / 2, 0);
        p.geom(mat, g);
      };
      half(R, ty, ty + 0.4, 'steelDark');
      half(R - 0.4, ty + 0.4, ty + 0.45, 'edge');
      p.box('steel', -R, ty, -0.15, R, ty + 2, 0.15); // straight rail: rides in the post bracket
      for (const rh of [1, 2]) {
        const g = new THREE.TorusGeometry(R, 0.12, 6, 32, Math.PI);
        g.rotateX(-Math.PI / 2);
        g.translate(0, ty + rh, 0);
        p.geom('steel', g);
      }
      for (let n = 1; n < 6; n++) {
        const a = (n / 6) * Math.PI;
        const x = R * Math.cos(a);
        const z = -R * Math.sin(a);
        p.box('steel', x - 0.1, ty + 0.4, z - 0.1, x + 0.1, ty + 2, z + 0.1);
      }
      meshes.push(this.mesh(p, tray));
      const top = ty + 0.45;
      const h = k === 0 ? levels[1] - top - 0.4 : ceilY - top - 0.25;
      comps.push(this.comp(`r${row.index}t${k}`, k === 0 ? 'Half-moon, lower tray' : 'Half-moon, upper tray', 'shelf', tray,
        [-cw / 2, top, -0.6 - cd], cw, cd, h, { openers: [d] }));
    });
    const swing = this.addIx({
      id: `${this.id}:halfmoon`, label: 'half-moon trays', kind: 'drawer', duration: 0.9, pick: meshes, requires: [d], waitFor: 0.85,
      apply: (e) => {
        const a = Math.min(1, e / 0.6);
        const s = Math.max(0, (e - 0.6) / 0.4);
        for (const t of tiers) {
          t.pivot.rotation.y = (a * Math.PI) / 2;
          t.tray.position.x = -s * slide;
        }
      },
    });
    d.dependents = [swing];
    for (const c of comps) {
      c.reveal = [swing];
      c.carrier = swing;
    }
  }

  /**
   * Rev-A-Shelf Blind Corner Optimizer: behind the ordinary door, the front baskets pull straight out
   * and pivot aside on their back-left post; the rear baskets then glide over from the dead corner
   * and part way out.
   */
  private optimizer(row: Extract<Row, { t: 'corner' }>, floorY: number, ceilY: number, d: Interactable) {
    const { D } = this;
    const levels = [floorY + 2, floorY + 14.5];
    const basketH = (k: number, by: number) => (k === 0 ? levels[1] - (by + 0.3) - 0.5 : ceilY - (by + 0.3) - 0.25);

    // Front unit, built around its back-left post (the pivot).
    const fx0 = 1.5;
    const fz0 = 4;
    const fw = 13.75;
    const fd = D - 1.5 - fz0;
    const out = 22.5; // back edge ends at z = 26.5: past K10's pulls once it swings over
    const fg = new THREE.Group();
    fg.position.set(fx0, 0, fz0);
    this.root.add(fg);
    const fp = new Parts();
    fp.box('steelDark', 0, floorY, 0, 0.5, ceilY - 1, 0.5).box('steelDark', 0, floorY, fd - 0.5, 0.5, ceilY - 1, fd);
    for (const by of levels) this.basket(fp, 0.5, fw, 0, fd, by);
    const front = this.addIx({
      id: `${this.id}:front`, label: 'front baskets', kind: 'drawer', duration: 0.8, pick: [this.mesh(fp, fg)], requires: [d], waitFor: 0.85,
      apply: (e) => {
        fg.position.z = fz0 + Math.min(1, e / 0.55) * out;
        fg.rotation.y = (-Math.max(0, (e - 0.55) / 0.45) * Math.PI) / 2;
      },
    });

    // Rear unit in the dead corner: across to the opening, then forward.
    const rx0 = 26.5;
    const rx1 = 41.5;
    const rz0 = 2.5;
    const rz1 = 21;
    const across = rx0 - 1.75;
    const cg = new THREE.Group();
    this.root.add(cg);
    const cp = new Parts();
    cp.box('steelDark', rx1 - 0.5, floorY, rz0, rx1, ceilY - 1, rz0 + 0.5).box('steelDark', rx1 - 0.5, floorY, rz1 - 0.5, rx1, ceilY - 1, rz1);
    for (const by of levels) this.basket(cp, rx0, rx1 - 0.5, rz0, rz1, by);
    const rear = this.addIx({
      id: `${this.id}:rear`, label: 'rear baskets', kind: 'drawer', duration: 0.7, pick: [this.mesh(cp, cg)], requires: [front], waitFor: 0.95,
      apply: (e) => {
        cg.position.x = -Math.min(1, e / 0.65) * across;
        cg.position.z = Math.max(0, (e - 0.65) / 0.35) * 9;
      },
    });
    d.dependents = [front];
    front.dependents = [rear];

    // Keys match the magic-corner baskets, so contents carry over when switching between the two.
    levels.forEach((by, k) => {
      const tier = k === 0 ? 'lower' : 'upper';
      this.comp(`r${row.index}f${k}`, `Front basket, ${tier}`, 'rollout', fg,
        [0.9, by + 0.3, 0.4], fw - 1.3, fd - 0.8, basketH(k, by), { openers: [d], reveal: [front], carrier: front });
      this.comp(`r${row.index}c${k}`, `Rear basket, ${tier}`, 'rollout', cg,
        [rx0 + 0.4, by + 0.3, rz0 + 0.4], rx1 - rx0 - 1.3, rz1 - rz0 - 0.8, basketH(k, by), { openers: [d], reveal: [rear], carrier: rear });
    });
  }

  /** Open prep table (the OFOI island): quartz top (matching the counters) on fir legs, optional slatted lower shelf. */
  private tableRow(row: Extract<Row, { t: 'table' }>) {
    const { W, D } = this;
    const p = new Parts();
    const top = 36;
    const ty = top - 1.25; // same 1¼" slab as the perimeter counters
    const L = 2.5;
    const inset = 1.25;
    const slab = this.mesh(new Parts().box('counter', 0, ty, 0, W, top, D), this.root);
    slab.userData.compKey = 'top';
    this.comp('top', 'Tabletop', 'counter', this.root, [0.5, top, 0.5], W - 1, D - 1, OPEN_COUNTER_CLEAR);
    for (const x of [inset, W - inset - L]) for (const z of [inset, D - inset - L]) p.box('fir', x, 0, z, x + L, ty, z + L);
    const a0 = ty - 3.5;
    p.box('fir', inset + L, a0, inset + 0.5, W - inset - L, ty, inset + 1.25)
      .box('fir', inset + L, a0, D - inset - 1.25, W - inset - L, ty, D - inset - 0.5)
      .box('fir', inset + 0.5, a0, inset + L, inset + 1.25, ty, D - inset - L)
      .box('fir', W - inset - 1.25, a0, inset + L, W - inset - 0.5, ty, D - inset - L);
    if (row.shelf) {
      const sy = 8;
      const z0 = inset + 0.5;
      const z1 = D - inset - 0.5;
      p.box('fir', inset + L, sy - 1.5, z0, W - inset - L, sy, z0 + 0.75).box('fir', inset + L, sy - 1.5, z1 - 0.75, W - inset - L, sy, z1);
      const x0 = inset + L + 0.25;
      const x1 = W - inset - L - 0.25;
      const n = 11;
      const gap = 0.5;
      const sw = (x1 - x0 - gap * (n - 1)) / n;
      for (let k = 0; k < n; k++) p.box('fir', x0 + k * (sw + gap), sy, z0, x0 + k * (sw + gap) + sw, sy + 0.75, z1);
      this.comp('shelf', 'Lower shelf', 'openShelf', this.root, [x0, sy + 0.75, z0], x1 - x0, z1 - z0, a0 - (sy + 0.75) - 0.5);
    }
    this.mesh(p, this.root);
  }

  /**
   * One cabinet front (door, drawer, false front, pull-out face) in the current Bellmont door style. Coordinates
   * are in the caller's space: x0..x1 across, y0..y1 up, z0 the back face and z1 the show face.
   */
  private front(p: Parts, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, drawer: boolean) {
    const st = doorStyle();
    const mat = st.grain === 'h' ? 'finishH' : 'finish';
    const w = x1 - x0;
    const h = y1 - y0;
    let prof = st.profile;
    let r = st.rail;
    if (drawer) {
      if (st.drawer === 'slab') prof = 'slab';
      else r = Math.min(r, h * 0.24);
    }
    if (prof !== 'slab' && (h - 2 * r < 1.25 || w - 2 * r < 1.25)) prof = 'slab';
    if (prof === 'slab') {
      p.box(mat, x0, y0, z0, x1, y1, z1);
      return;
    }
    const zp = z1 - 0.25; // face of the recessed panel
    p.box(mat, x0 + r - 0.01, y0 + r - 0.01, z0, x1 - r + 0.01, y1 - r + 0.01, zp)
      .box(mat, x0, y0, z0, x0 + r, y1, z1)
      .box(mat, x1 - r, y0, z0, x1, y1, z1)
      .box(mat, x0 + r, y0, z0, x1 - r, y0 + r, z1)
      .box(mat, x0 + r, y1 - r, z0, x1 - r, y1, z1);
    /** Rectangular ring of width b inside [ax0..ax1]×[ay0..ay1], from zA to zB. */
    const ring = (m: 'finish' | 'finishH' | 'finishDeep', ax0: number, ay0: number, ax1: number, ay1: number, b: number, zA: number, zB: number) =>
      p.box(m, ax0, ay0, zA, ax0 + b, ay1, zB).box(m, ax1 - b, ay0, zA, ax1, ay1, zB)
        .box(m, ax0 + b, ay0, zA, ax1 - b, ay0 + b, zB).box(m, ax0 + b, ay1 - b, zA, ax1 - b, ay1, zB);
    const ix0 = x0 + r;
    const iy0 = y0 + r;
    const ix1 = x1 - r;
    const iy1 = y1 - r;
    // Shadow (or glaze) where the frame meets the panel.
    ring('finishDeep', ix0, iy0, ix1, iy1, 0.14, zp, zp + 0.02);
    if (prof === 'shaker' || prof === 'slim') return;
    if (prof === 'bevel') {
      // A sloped step from the frame down to the panel, drawn as two terraces.
      const b = Math.min(0.9, (ix1 - ix0) / 5, (iy1 - iy0) / 5);
      ring(mat, ix0, iy0, ix1, iy1, b, zp, zp + 0.16);
      ring(mat, ix0, iy0, ix1, iy1, b / 2, zp + 0.16, zp + 0.22);
      ring('finishDeep', ix0 + b, iy0 + b, ix1 - b, iy1 - b, 0.1, zp, zp + 0.02);
      return;
    }
    // Raised panel: a field standing proud of the panel, with a bevelled margin around it.
    const bv = Math.min(1.5, (ix1 - ix0) / 4, (iy1 - iy0) / 4);
    ring(mat, ix0 + bv * 0.45, iy0 + bv * 0.45, ix1 - bv * 0.45, iy1 - bv * 0.45, bv * 0.55, zp, zp + 0.1);
    p.box(mat, ix0 + bv, iy0 + bv, zp, ix1 - bv, iy1 - bv, z1 - 0.04);
    ring('finishDeep', ix0 + bv * 0.45 - 0.12, iy0 + bv * 0.45 - 0.12, ix1 - bv * 0.45 + 0.12, iy1 - bv * 0.45 + 0.12, 0.12, zp, zp + 0.02);
  }

  /**
   * Hardware for a front, in the current pull style. (cx, cy, len, vertical) is where a bar pull would go;
   * ext is the front's extent [x0, y0, x1, y1] so edge pulls and knobs can find its edges.
   */
  private pull(p: Parts, cx: number, cy: number, len: number, vertical: boolean, zFace: number, ext: [number, number, number, number]) {
    const [fx0, fy0, fx1, fy1] = ext;
    const style = STYLE.pull;
    if (style === 'push') return;
    if (style === 'bar') return this.handleBar(p, cx, cy, len, vertical, zFace);
    const knob = (x: number, y: number) => p.cylZ('metal', 0.32, x, y, zFace, zFace + 0.75, 12).cylZ('metal', 0.62, x, y, zFace + 0.75, zFace + 1.2, 16);
    if (style === 'knob' || (style === 'cup' && vertical)) {
      if (vertical) {
        // At the end of where a bar would sit nearest the front's free corner.
        knob(cx, cy > (fy0 + fy1) / 2 ? cy + len / 2 - 1 : cy - len / 2 + 1);
      } else if (fx1 - fx0 >= 30) {
        knob(cx - (fx1 - fx0) / 4, cy);
        knob(cx + (fx1 - fx0) / 4, cy);
      } else knob(cx, cy);
      return;
    }
    if (style === 'cup') {
      const cw = fx1 - fx0 >= 18 ? 4.25 : 3.5;
      const a = cx - cw / 2;
      const b = cx + cw / 2;
      // Back plate, hood over the finger pocket, and its cheeks.
      p.box('metal', a - 0.3, cy - 0.35, zFace, b + 0.3, cy + 0.95, zFace + 0.1)
        .box('metal', a, cy + 0.65, zFace + 0.1, b, cy + 0.85, zFace + 0.95)
        .box('metal', a, cy - 0.3, zFace + 0.8, b, cy + 0.85, zFace + 0.95)
        .box('metal', a, cy - 0.3, zFace + 0.1, a + 0.12, cy + 0.85, zFace + 0.95)
        .box('metal', b - 0.12, cy - 0.3, zFace + 0.1, b, cy + 0.85, zFace + 0.95);
      return;
    }
    // Edge pull: an L-shaped tab gripping the edge, its lip standing just proud of the face.
    const el = Math.min(len * 0.7, 8);
    if (vertical) {
      const right = Math.abs(cx - fx1) < Math.abs(cx - fx0);
      const ex = right ? fx1 : fx0;
      const s = right ? -1 : 1;
      p.box('metal', ex, cy - el / 2, zFace - 0.6, ex + s * 0.12, cy + el / 2, zFace + 0.55)
        .box('metal', ex, cy - el / 2, zFace + 0.42, ex + s * 1.1, cy + el / 2, zFace + 0.55);
    } else {
      const top = cy >= (fy0 + fy1) / 2 - 0.01;
      const ey = top ? fy1 : fy0;
      const s = top ? -1 : 1;
      p.box('metal', cx - el / 2, ey, zFace - 0.6, cx + el / 2, ey + s * 0.12, zFace + 0.55)
        .box('metal', cx - el / 2, ey, zFace + 0.42, cx + el / 2, ey + s * 1.1, zFace + 0.55);
    }
  }

  /** Drawer box or roll-out tray: wood (½″ sides) or metal-sided (LEGRA-style), per the current spec. */
  private drawerBox(p: Parts, x0: number, x1: number, yb: number, zb: number, zf: number, sideH: number, frontH = sideH) {
    if (STYLE.box === 'metal') {
      const t = 0.35;
      p.box('boxMetal', x0, yb, zb, x0 + t, yb + sideH, zf)
        .box('boxMetal', x1 - t, yb, zb, x1, yb + sideH, zf)
        .box('boxMetal', x0 + t, yb, zb, x1 - t, yb + sideH, zb + 0.4)
        .box('boxMetal', x0 + t, yb, zf - 0.4, x1 - t, yb + frontH, zf)
        .box('liner', x0 + t, yb, zb + 0.4, x1 - t, yb + 0.5, zf - 0.4);
      return;
    }
    p.box('edge', x0, yb, zb, x0 + 0.5, yb + sideH, zf)
      .box('edge', x1 - 0.5, yb, zb, x1, yb + sideH, zf)
      .box('edge', x0, yb, zb, x1, yb + sideH, zb + 0.5)
      .box('edge', x0, yb, zf - 0.5, x1, yb + frontH, zf)
      .box('interior', x0 + 0.5, yb, zb + 0.5, x1 - 0.5, yb + 0.5, zf - 0.5);
  }

  /** Bellmont Pegboard Dish Storage: a drilled board with movable dowels. */
  private pegboard(p: Parts, x0: number, x1: number, y: number, z0: number, z1: number) {
    p.box('edge', x0, y, z0, x1, y + 0.5, z1);
    for (let hx = x0 + 1.5; hx < x1 - 1; hx += 3) for (let hz = z0 + 1.5; hz < z1 - 1; hz += 3) p.cylY('dark', 0.22, hx, y + 0.5, y + 0.52, hz, 6);
    const nx = Math.max(2, Math.round((x1 - x0) / 6));
    const nz = Math.max(2, Math.round((z1 - z0) / 6.5));
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        const px = x0 + ((i + 0.5) * (x1 - x0)) / nx;
        const pz = z0 + ((k + 0.5) * (z1 - z0)) / nz;
        // Pegs at the corners of each cell, where stacks sit between them.
        if ((i + k) % 2) p.cylY('wood', 0.38, px, y + 0.5, y + 4.5, pz, 10);
      }
    }
  }

  private handleBar(p: Parts, cx: number, cy: number, len: number, vertical: boolean, zFace: number) {
    const r = 0.25;
    if (vertical) {
      p.box('metal', cx - r, cy - len / 2, zFace + 0.6, cx + r, cy + len / 2, zFace + 1.1);
      p.box('metal', cx - 0.2, cy - len / 2 + 0.4, zFace, cx + 0.2, cy - len / 2 + 0.9, zFace + 0.6);
      p.box('metal', cx - 0.2, cy + len / 2 - 0.9, zFace, cx + 0.2, cy + len / 2 - 0.4, zFace + 0.6);
    } else {
      p.box('metal', cx - len / 2, cy - r, zFace + 0.6, cx + len / 2, cy + r, zFace + 1.1);
      p.box('metal', cx - len / 2 + 0.4, cy - 0.2, zFace, cx - len / 2 + 0.9, cy + 0.2, zFace + 0.6);
      p.box('metal', cx + len / 2 - 0.9, cy - 0.2, zFace, cx + len / 2 - 0.4, cy + 0.2, zFace + 0.6);
    }
  }

  private drawerRow(row: Row) {
    const { W, D } = this;
    const { y0, y1 } = row;
    const band = y1 - y0;
    const g = new THREE.Group();
    this.root.add(g);
    const p = new Parts();
    this.front(p, GAP, y0 + GAP, W - GAP, y1 - GAP, D, D + T, true);
    const hy = band <= 8 ? (y0 + y1) / 2 : y1 - 2.75;
    this.pull(p, W / 2, hy, Math.max(4, Math.min(W * 0.45, 14)), false, D + T, [GAP, y0 + GAP, W - GAP, y1 - GAP]);
    const x0 = T + 0.5;
    const x1 = W - T - 0.5;
    const zf = D - 0.1;
    const boxD = D - 3;
    const zb = zf - boxD;
    const yb = y0 + 0.75;
    const sideH = Math.max(2.5, band - 3.5);
    this.drawerBox(p, x0, x1, yb, zb, zf, sideH);
    if (row.t === 'drawer' && row.pegs) this.pegboard(p, x0 + 0.5, x1 - 0.5, yb + 0.5, zb + 0.5, zf - 0.5);
    const m = this.mesh(p, g);
    const n = this.config.rows.filter((r) => r.t === 'drawer').length;
    const idx = this.config.rows.slice(0, row.index).filter((r) => r.t === 'drawer').length;
    const label = n === 1 ? 'drawer' : idx === 0 ? 'top drawer' : idx === n - 1 ? 'bottom drawer' : n === 3 ? 'middle drawer' : `drawer ${idx + 1}`;
    const travel = boxD - 1.5;
    const ix = this.addIx({
      id: `${this.id}:r${row.index}`, label, kind: 'drawer', duration: 0.4, pick: [m],
      apply: (e) => (g.position.z = e * travel),
    });
    const pegs = row.t === 'drawer' && row.pegs ? 0.5 : 0;
    this.comp(`r${row.index}`, cap(pegs ? `${label} (peg board)` : label), 'drawer', g, [x0 + 0.5, yb + 0.5 + pegs, zb + 0.5], x1 - x0 - 1, boxD - 1, band - 1.75 - pegs, {
      openers: [ix], reveal: [ix], carrier: ix,
    });
  }

  private interiorBounds(row: Row, bandBottom: number, bandTop: number) {
    const floorY = row.bottom ? bandBottom + T : row.y0 + T / 2;
    const ceilY = row.top ? bandTop - T : row.y1 - T / 2;
    return { floorY, ceilY };
  }

  private doorsRow(row: Extract<Row, { t: 'doors' }>, carcass: Parts, bandBottom: number, bandTop: number) {
    const { W, D } = this;
    const { y0, y1 } = row;
    const { floorY, ceilY } = this.interiorBounds(row, bandBottom, bandTop);
    const Hi = ceilY - floorY;
    const under = !!row.undersink;
    const prefix = this.rowPrefix(row);

    // --- doors
    const doors: Interactable[] = [];
    const handleLen = Math.min(8, y1 - y0 - 4);
    const handleY = (y0 + y1) / 2 > 48 ? y0 + 2.5 + handleLen / 2 : y1 - 2.5 - handleLen / 2;
    if (row.lift) {
      const pivot = new THREE.Group();
      pivot.position.set(0, y1, D);
      this.root.add(pivot);
      const p = new Parts();
      this.front(p, GAP, y0 - y1 + GAP, W - GAP, -GAP, 0, T, false);
      this.pull(p, W / 2, y0 - y1 + 2, Math.min(14, W * 0.4), false, T, [GAP, y0 - y1 + GAP, W - GAP, -GAP]);
      const m = this.mesh(p, pivot);
      doors.push(this.addIx({
        id: `${this.id}:r${row.index}`, label: `${prefix}lift-up door`, kind: 'flap', duration: 0.55, pick: [m],
        apply: (e) => (pivot.rotation.x = -e * 1.85),
      }));
    } else {
      const two = W > 24;
      const leaves: ('left' | 'right')[] = two ? ['left', 'right'] : [this.spec.hinge ?? 'left'];
      for (const side of leaves) {
        const dw = two ? W / 2 : W;
        const pivot = new THREE.Group();
        pivot.position.set(side === 'left' ? 0 : W, 0, D);
        this.root.add(pivot);
        const p = new Parts();
        const xa = side === 'left' ? GAP : -dw + (two ? GAP / 2 : GAP);
        const xb = side === 'left' ? dw - (two ? GAP / 2 : GAP) : -GAP;
        this.front(p, xa, y0 + GAP, xb, y1 - GAP, 0, T, false);
        const hx = side === 'left' ? xb - 1.4 : xa + 1.4;
        this.pull(p, hx, handleY, handleLen, true, T, [xa, y0 + GAP, xb, y1 - GAP]);
        // a hint of the door's inside face
        p.box('interior', xa + 0.5, y0 + 0.5, -0.02, xb - 0.5, y1 - 0.5, 0);
        const m = this.mesh(p, pivot);
        const sign = side === 'left' ? -1 : 1;
        const ang = this.maxDoorAngle(side);
        doors.push(this.addIx({
          id: `${this.id}:r${row.index}:${side}`,
          label: `${prefix}${two ? side + ' ' : ''}door`, kind: 'door', duration: 0.45, pick: [m],
          apply: (e) => (pivot.rotation.y = sign * e * ang),
        }));
      }
    }

    // --- interior
    if (row.mixer) {
      this.mixerLift(row, doors, floorY, ceilY);
      return;
    }
    if (row.rollouts) {
      const n = row.rollouts;
      const s = Hi / n;
      const rolls: Interactable[] = [];
      for (let k = 0; k < n; k++) {
        const g = new THREE.Group();
        this.root.add(g);
        const by = floorY + k * s + 0.4;
        const p = new Parts();
        const x0 = T + 1;
        const x1 = W - T - 1;
        const zb = under ? BK + 8 : BK + 1;
        const zf = D - 1;
        this.drawerBox(p, x0, x1, by, zb, zf, 3, 3.75);
        p.box('metal', (x0 + x1) / 2 - 2.5, by + 2.2, zf, (x0 + x1) / 2 + 2.5, by + 2.8, zf + 0.5);
        const m = this.mesh(p, g);
        const travel = D - (under ? 10 : 4);
        const label = n === 1 ? 'roll-out' : k === 0 ? 'lower roll-out' : k === n - 1 ? 'upper roll-out' : 'middle roll-out';
        const ri = this.addIx({
          id: `${this.id}:r${row.index}:ro${k}`, label: `${prefix}${label}`, kind: 'rollout', duration: 0.45, pick: [m],
          requires: doors, apply: (e) => (g.position.z = e * travel),
        });
        rolls.push(ri);
        const top = k === n - 1 ? ceilY : floorY + (k + 1) * s;
        let h = top - (by + 0.5) - 0.4;
        if (under) h = Math.min(h, SINK_BOTTOM - 1.5 - (by + 0.5));
        this.comp(`r${row.index}ro${k}`, cap(`${prefix}${label}`), under ? 'undersink' : 'rollout', g,
          [x0 + 0.5, by + 0.5, zb + 0.5], x1 - x0 - 1, zf - zb - 1, h, { openers: doors, reveal: [ri], carrier: ri });
      }
      for (const d of doors) d.dependents = rolls;
      return;
    }

    if (row.trays) {
      for (let x = T + 3; x < W - T - 1; x += 3) carcass.box('interior', x, floorY, BK + 1, x + 0.25, ceilY - 1, D - 1.5);
      this.comp(`r${row.index}trays`, cap(`${prefix}tray dividers`), 'trays', this.root, [T + 0.25, floorY, BK + 1], W - 2 * T - 0.25, D - BK - 2.5, Hi - 1,
        { openers: doors, reveal: doors });
      return;
    }

    const n = row.shelves ?? 0;
    const c = (Hi - n * T) / (n + 1);
    for (let k = 0; k < n; k++) {
      const sy = floorY + (k + 1) * c + k * T;
      carcass.box('interior', T, sy, BK, W - T, sy + T, D - 0.75);
    }
    for (let k = 0; k <= n; k++) {
      const ly = floorY + k * (c + T);
      const label = under ? 'under-sink' : n === 0 ? 'cabinet' : k === 0 ? 'bottom shelf' : k === n ? 'top shelf' : `shelf ${k + 1}`;
      const zb = under ? BK + 6.5 : BK;
      this.comp(`r${row.index}s${k}`, cap(`${prefix}${label}`), under ? 'undersink' : 'shelf', this.root, [T, ly, zb],
        W - 2 * T, D - zb - 1, under ? Math.min(c, SINK_BOTTOM - 1.5 - ly) : c - 0.25, { openers: doors, reveal: doors });
    }
  }

  /**
   * Bellmont Base Pop-Up Mixer: behind the doors, a platform on a pair of arms swings out past the counter's edge
   * and rises to counter height, staying level the whole way.
   */
  private mixerLift(row: Row, doors: Interactable[], floorY: number, ceilY: number) {
    const { W, D } = this;
    const x0 = T + 1.25;
    const x1 = W - T - 1.25;
    const pd = 15;
    const z0 = BK + 3.5; // stowed back edge
    const y0 = floorY + 1.5; // stowed underside
    const zOut = D + T + 2.25 - z0; // ends with its back edge clear of the counter nosing
    const yUp = 35.25 - y0; // top lands at 36″, flush with the counter
    const g = new THREE.Group();
    this.root.add(g);
    const p = new Parts();
    p.box('edge', x0, y0, z0, x1, y0 + 0.75, z0 + pd)
      .box('steelDark', x0 - 0.35, y0 - 1.5, z0 + 1, x0, y0 + 0.75, z0 + pd - 1)
      .box('steelDark', x1, y0 - 1.5, z0 + 1, x1 + 0.35, y0 + 0.75, z0 + pd - 1);
    const pm = this.mesh(p, g);
    // Arms: unit-length bars (along z) from a pivot low at the front of each side, stretched to the platform.
    const pz = D - 3.5;
    const py = floorY + 2;
    const arms: THREE.Group[] = [];
    for (const ax of [x0 - 0.6, x1 + 0.6]) {
      const ag = new THREE.Group();
      ag.position.set(ax, py, pz);
      this.root.add(ag);
      this.mesh(new Parts().box('steel', -0.2, -0.45, 0, 0.2, 0.45, 1), ag, false);
      arms.push(ag);
      this.mesh(new Parts().cylX('steelDark', 0.6, ax - 0.3, ax + 0.3, py, pz, 12), this.root, false);
    }
    const place = (e: number) => {
      const zs = Math.sin(Math.min(1, e / 0.7) * (Math.PI / 2));
      const ys = 1 - Math.cos(e * (Math.PI / 2));
      g.position.set(0, ys * yUp, zs * zOut);
      const az = z0 + pd / 2 + g.position.z;
      const ay = y0 + g.position.y;
      const dz = az - pz;
      const dy = ay - py;
      for (const a of arms) {
        a.scale.z = Math.hypot(dz, dy);
        a.rotation.x = Math.atan2(-dy, dz);
      }
    };
    place(0);
    const lift = this.addIx({
      id: `${this.id}:r${row.index}:lift`, label: 'mixer lift', kind: 'rollout', duration: 1.1, pick: [pm], requires: doors, waitFor: 0.9,
      apply: place,
    });
    for (const d of doors) d.dependents = [lift];
    const top = y0 + 0.75;
    this.comp(`r${row.index}lift`, 'Mixer lift platform', 'rollout', g, [x0 + 0.25, top, z0 + 0.25], x1 - x0 - 0.5, pd - 0.5, ceilY - top - 0.5,
      { openers: doors, reveal: [lift], carrier: lift });
  }

  private rowPrefix(row: Row) {
    const doorRows = this.config.rows.filter((r) => r.t === 'doors').length;
    if (doorRows < 2) return '';
    return row.index === 0 ? 'upper ' : 'lower ';
  }

  private openRow(row: Extract<Row, { t: 'open' }>, carcass: Parts, bandBottom: number, bandTop: number) {
    const { W, D } = this;
    const { floorY, ceilY } = this.interiorBounds(row, bandBottom, bandTop);
    const Hi = ceilY - floorY;
    const n = row.shelves;
    const c = (Hi - n * T) / (n + 1);
    for (let k = 0; k < n; k++) {
      const sy = floorY + (k + 1) * c + k * T;
      carcass.box('interior', T, sy, BK, W - T, sy + T, D);
    }
    // finished edges at the front of the box
    carcass.box('finish', 0, floorY - T, D, W, floorY, D + T).box('finish', 0, ceilY, D, W, ceilY + T, D + T)
      .box('finish', 0, floorY - T, D, T, ceilY + T, D + T).box('finish', W - T, floorY - T, D, W, ceilY + T, D + T);
    for (let k = 0; k <= n; k++) {
      const ly = floorY + k * (c + T);
      this.comp(`r${row.index}s${k}`, k === 0 ? 'Bottom shelf' : 'Upper shelf', 'openShelf', this.root, [T, ly, BK], W - 2 * T, D - BK - 0.25, c - 0.25);
    }
  }

  private tipoutRow(row: Row) {
    const { W, D } = this;
    const h = row.y1 - row.y0;
    const pivot = new THREE.Group();
    pivot.position.set(0, row.y0 + GAP, D);
    this.root.add(pivot);
    const p = new Parts();
    this.front(p, GAP, 0, W - GAP, h - 2 * GAP, 0, T, true);
    this.pull(p, W / 2, h / 2, Math.min(W * 0.4, 12), false, T, [GAP, 0, W - GAP, h - 2 * GAP]);
    p.box('edge', 3, 1, -2.8, W - 3, 1.4, -0.1).box('edge', 3, 1, -2.8, W - 3, 3, -2.5)
      .box('edge', 3, 1, -2.8, 3.3, 3, -0.1).box('edge', W - 3.3, 1, -2.8, W - 3, 3, -0.1);
    const m = this.mesh(p, pivot);
    const ix = this.addIx({
      id: `${this.id}:r${row.index}`, label: 'tip-out tray', kind: 'flap', duration: 0.35, pick: [m],
      apply: (e) => (pivot.rotation.x = e * 0.5),
    });
    this.comp(`r${row.index}tip`, 'Tip-out tray', 'tipout', pivot, [3.3, 1.4, -2.5], W - 6.6, 2.3, h - 2.5, {
      openers: [ix], reveal: [ix], carrier: ix,
    });
  }

  private wasteRow(row: Row) {
    const { W, D } = this;
    const { y0, y1 } = row;
    const g = new THREE.Group();
    this.root.add(g);
    const p = new Parts();
    this.front(p, GAP, y0 + GAP, W - GAP, y1 - GAP, D, D + T, y1 - y0 < 20);
    this.pull(p, W / 2, y1 - 2.75, Math.max(4, Math.min(W * 0.45, 12)), false, D + T, [GAP, y0 + GAP, W - GAP, y1 - GAP]);
    const x0 = T + 0.5;
    const x1 = W - T - 0.5;
    p.box('steelDark', x0, y0 + 0.75, 1.5, x1, y0 + 1.1, D - 0.1)
      .box('steelDark', x0, y0 + 0.75, 1.5, x0 + 0.4, y0 + 8, 1.9)
      .box('steelDark', x1 - 0.4, y0 + 0.75, 1.5, x1, y0 + 8, 1.9)
      .box('steelDark', x0, y0 + 7.5, 1.5, x1, y0 + 8, 1.9);
    const m = this.mesh(p, g);
    const travel = D - 4;
    const ix = this.addIx({
      id: `${this.id}:r${row.index}`, label: 'waste pull-out', kind: 'drawer', duration: 0.45, pick: [m],
      apply: (e) => (g.position.z = e * travel),
    });
    this.comp(`r${row.index}waste`, 'Waste pull-out', 'waste', g, [x0 + 0.25, y0 + 1.1, 2.2], x1 - x0 - 0.5, D - 2.5, y1 - y0 - 2.5, {
      openers: [ix], reveal: [ix], carrier: ix,
    });
  }

  /**
   * Full-height pull-out on its own front (Bellmont Base Pull-Out / Tall Pull-Out). Openings wider than 24″ get two
   * units side by side, each on its own slides.
   */
  private pulloutRow(row: Extract<Row, { t: 'pullout' }>) {
    const { W, D } = this;
    const { y0, y1 } = row;
    const units = W > 24 ? 2 : 1;
    const uw = W / units;
    const tall = y1 - y0 > 40;
    const L = row.levels;
    const s = (y1 - y0 - 2) / L;
    for (let u = 0; u < units; u++) {
      const ox = u * uw;
      const g = new THREE.Group();
      this.root.add(g);
      const p = new Parts();
      const fx0 = ox + (u === 0 ? GAP : GAP / 2);
      const fx1 = ox + uw - (u === units - 1 ? GAP : GAP / 2);
      this.front(p, fx0, y0 + GAP, fx1, y1 - GAP, D, D + T, y1 - y0 < 20);
      // Tall units: a vertical pull at the middle of the pair (or the free edge); base units: across the top.
      if (tall) {
        const hx = units === 2 ? (u === 0 ? fx1 - 1.4 : fx0 + 1.4) : fx1 - 1.4;
        const hl = Math.min(18, (y1 - y0) * 0.3);
        this.pull(p, hx, 34 + hl / 2 + 2, hl, true, D + T, [fx0, y0 + GAP, fx1, y1 - GAP]);
      } else {
        this.pull(p, (fx0 + fx1) / 2, y1 - 2.75, Math.max(4, Math.min(uw * 0.45, 10)), false, D + T, [fx0, y0 + GAP, fx1, y1 - GAP]);
      }
      const x0 = ox + (u === 0 ? T : 0.25) + 0.75;
      const x1 = ox + uw - (u === units - 1 ? T : 0.25) - 0.75;
      const side = (u === 0 ? 'left' : 'right');
      const name = units === 2 ? `${side} pull-out` : 'pull-out';
      p.box('edge', x0, y0 + 1, 1.5, x1, y1 - 1, 2);
      // Twin units hang on a center post between them.
      if (units === 2 && u === 0) this.mesh(new Parts().box('interior', uw - 0.25, y0, 0.5, uw + 0.25, y1, D - 0.5), this.root);
      const ix = this.addIx({
        id: u === 0 ? `${this.id}:r${row.index}` : `${this.id}:r${row.index}:u${u}`, label: name, kind: 'drawer', duration: 0.5, pick: [],
        apply: (e) => (g.position.z = e * (D - 3)),
      });
      for (let k = 0; k < L; k++) {
        const sy = y0 + 1 + k * s;
        p.box('edge', x0, sy, 2, x1, sy + 0.5, D)
          .box('steel', x0, sy + 2, D - 0.6, x1, sy + 2.3, D - 0.3)
          .box('steel', x0, sy + 0.5, D - 0.6, x0 + 0.3, sy + 2.3, D - 0.3)
          .box('steel', x1 - 0.3, sy + 0.5, D - 0.6, x1, sy + 2.3, D - 0.3)
          .box('steel', x0, sy + 2, 2, x0 + 0.3, sy + 2.3, D - 0.6)
          .box('steel', x1 - 0.3, sy + 2, 2, x1, sy + 2.3, D - 0.6);
        const level = k === 0 ? 'bottom' : k === L - 1 ? 'top' : L === 3 ? 'middle' : `shelf ${k + 1}`;
        const key = u === 0 ? `r${row.index}p${k}` : `r${row.index}u${u}p${k}`;
        this.comp(key, cap(`${name}, ${level}`), 'pullout', g,
          [x0 + 0.1, sy + 0.5, 2.2], x1 - x0 - 0.2, D - 2.8, s - 1.25, { openers: [ix], reveal: [ix], carrier: ix });
      }
      const m = this.mesh(p, g);
      ix.pick.push(m);
      m.userData.interactableId = ix.id;
    }
  }

  /** Fisher & Paykel double DishDrawer: two stainless pull-out drawers, each a tub with its own basket. */
  private dishwasher(carcass: Parts) {
    const { W, D } = this;
    const yb = 4.5;
    const yt = 34.5;
    const mid = (yb + yt) / 2;
    // Housing: stainless sides/top, dark interior behind the drawers, recessed toe kick.
    carcass
      .box('steel', 0.25, yb, 0.5, 0.75, yt, D)
      .box('steel', W - 0.75, yb, 0.5, W - 0.25, yt, D)
      .box('steel', 0.25, yt - 0.5, 0.5, W - 0.25, yt, D)
      .box('dark', 0.75, yb, 0.5, W - 0.75, yt - 0.5, 1)
      .box('dark', 0.75, mid - 0.4, 1, W - 0.75, mid + 0.4, D - 1)
      .box('dark', 0, 0, 0, W, yb, D - 2.5);
    const drawers: Interactable[] = [];
    for (const [k, y0, y1] of [[0, mid, yt], [1, yb, mid]] as const) {
      const g = new THREE.Group();
      this.root.add(g);
      const p = new Parts();
      // Stainless front with a recessed pocket handle along the top edge.
      p.box('steel', GAP, y0 + GAP, D, W - GAP, y1 - GAP, D + 1.25)
        .box('dark', 3, y1 - 2.4, D + 1.0, W - 3, y1 - 1.1, D + 1.27)
        .box('steelDark', 3, y1 - 1.1, D + 1.25, W - 3, y1 - 0.8, D + 1.6);
      // Tub (stainless liner)
      const t0 = y0 + 0.75;
      const t1 = y1 - 1.5;
      p.box('steel', 1, t0, 2, W - 1, t0 + 0.3, D - 0.1)
        .box('steel', 1, t0, 2, 1.3, t1, D - 0.1)
        .box('steel', W - 1.3, t0, 2, W - 1, t1, D - 0.1)
        .box('steel', 1, t0, 2, W - 1, t1, 2.3)
        .box('steel', 1, t0, D - 0.4, W - 1, t1, D - 0.1);
      // Basket
      const bb = t0 + 1;
      p.box('steelDark', 1.8, bb, 2.8, W - 1.8, bb + 0.25, D - 0.9);
      for (let x = 3; x < W - 2; x += 2) p.box('steelDark', x, bb + 0.25, 3.5, x + 0.15, bb + 2.2, D - 1.6);
      p.box('steelDark', 1.8, bb, 2.8, 2.0, bb + 3.5, D - 0.9).box('steelDark', W - 2.0, bb, 2.8, W - 1.8, bb + 3.5, D - 0.9);
      const m = this.mesh(p, g);
      const name = k === 0 ? 'upper dish drawer' : 'lower dish drawer';
      const ix = this.addIx({
        id: `${this.id}:dd${k}`, label: name, kind: 'drawer', duration: 0.5, pick: [m],
        apply: (e) => (g.position.z = e * (D - 3)),
      });
      drawers.push(ix);
      this.comp(k === 0 ? 'ddUpper' : 'ddLower', k === 0 ? 'Upper dish drawer' : 'Lower dish drawer', 'dishDrawer', g,
        [2.2, bb + 0.25, 3.2], W - 4.4, D - 4.5, t1 - (bb + 0.25) + 0.5, { openers: [ix], reveal: [ix], carrier: ix });
    }
  }

  private range(carcass: Parts) {
    const { W, D } = this;
    const ovenBot = 7.5;
    const ovenTop = 31;
    carcass
      .box('steel', 0, 0, 0, 1, 35.5, D)
      .box('steel', W - 1, 0, 0, W, 35.5, D)
      .box('steel', 1, 0, 0, W - 1, 35.5, 1)
      .box('steel', 1, 0, 0, W - 1, 0.6, D)
      .box('steel', 1, ovenBot - 0.5, 1, W - 1, ovenBot, D)
      .box('steel', 1, 34.5, 1, W - 1, 35.5, D)
      .box('blackGlass', 0, 35.5, 0, W, 36.25, D + 1.5)
      .box('steel', 0, ovenTop, D, W, 35.5, D + 1.25)
      // oven cavity liner
      .box('dark', 1.5, ovenBot, 1, W - 1.5, ovenBot + 0.3, D)
      .box('dark', 1.5, ovenTop - 1, 1, W - 1.5, ovenTop - 0.7, D)
      .box('dark', 1, ovenBot, 1, 1.5, ovenTop - 0.7, D)
      .box('dark', W - 1.5, ovenBot, 1, W - 1, ovenTop - 0.7, D)
      .box('dark', 1.5, ovenBot, 1, W - 1.5, ovenTop - 0.7, 1.3)
      .box('dark', 1, 1, 1, W - 1, 1.3, D);
    for (const ry of [13.5, 19.5]) {
      for (let x = 2; x <= W - 2; x += 1.5) carcass.box('steelDark', x, ry, 2, x + 0.12, ry + 0.12, D - 1);
      carcass.box('steelDark', 1.8, ry, 2, W - 1.8, ry + 0.2, 2.3).box('steelDark', 1.8, ry, D - 1.3, W - 1.8, ry + 0.2, D - 1);
    }
    for (let i = 0; i < 6; i++) carcass.cylZ('dark', 0.7, W / 2 + (i - 2.5) * 3.6, 33.3, D + 1.25, D + 2.2, 12);
    for (const [zx, zz, r] of [[7.5, 7, 4.2], [22.5, 7, 3.4], [7.5, 18, 3.4], [22.5, 18, 4.2]] as const) {
      carcass.cylY('steelDark', r, zx, 36.25, 36.3, zz, 28).cylY('blackGlass', r - 0.25, zx, 36.25, 36.32, zz, 28);
    }
    // Oven door (bottom-hinged)
    const pivot = new THREE.Group();
    pivot.position.set(0, ovenBot, D);
    this.root.add(pivot);
    const p = new Parts();
    const dh = ovenTop - ovenBot - 0.1;
    p.box('steel', 0.1, 0, 0, W - 0.1, dh, 1.5).box('blackGlass', 4, 6, 1.5, W - 4, dh - 5, 1.6).box('dark', 2, 2, -0.1, W - 2, dh - 2, 0);
    p.cylX('steel', 0.45, 3, W - 3, dh - 2, 3.1, 12).box('steel', 3.5, dh - 2.3, 1.5, 4, dh - 1.7, 3).box('steel', W - 4, dh - 2.3, 1.5, W - 3.5, dh - 1.7, 3);
    const om = this.mesh(p, pivot);
    this.addIx({
      id: `${this.id}:oven`, label: 'oven door', kind: 'flap', duration: 0.6, pick: [om],
      apply: (e) => (pivot.rotation.x = e * 1.45),
    });
    // Storage drawer
    const g = new THREE.Group();
    this.root.add(g);
    const q = new Parts();
    q.box('steel', 0.1, 0.7, D, W - 0.1, ovenBot - 0.6, D + 1.5)
      .cylX('steel', 0.35, 4, W - 4, ovenBot - 2.6, D + 2.6, 10)
      .box('dark', 1.6, 1.2, 2, W - 1.6, 1.6, D)
      .box('dark', 1.6, 1.2, 2, 2, 6, D)
      .box('dark', W - 2, 1.2, 2, W - 1.6, 6, D)
      .box('dark', 1.6, 1.2, 2, W - 1.6, 6, 2.4);
    const dm = this.mesh(q, g);
    const di = this.addIx({
      id: `${this.id}:drawer`, label: 'storage drawer', kind: 'drawer', duration: 0.4, pick: [dm],
      apply: (e) => (g.position.z = e * (D - 4)),
    });
    this.comp('drawer', 'Range storage drawer', 'drawer', g, [2.1, 1.6, 2.5], W - 4.2, D - 3, 4.4, { openers: [di], reveal: [di], carrier: di });
  }

  private buildShelves() {
    const { W, D } = this;
    const p = new Parts();
    for (const [i, lv] of (this.spec.shelfLevels ?? []).entries()) {
      p.box('fir', 0, lv.z - 1.5, 0, W, lv.z, D);
      this.comp(`L${i}`, i === 0 ? 'Lower shelf' : i === 1 ? (this.spec.shelfLevels!.length > 2 ? 'Middle shelf' : 'Upper shelf') : 'Top shelf',
        'openShelf', this.root, [0.25, lv.z, 0.25], W - 0.5, D - 0.5, lv.clear);
    }
    this.mesh(p, this.root);
  }

  /** A stretch of countertop: one surface you can set appliances and other items out on. */
  private buildCounter() {
    const { W, D } = this;
    const top = 36;
    // Covers the room's slab (34.75–36) so the highlight outlines the counter you're aiming at.
    const g = new THREE.BoxGeometry(W, top - 34.75 + 0.05, D + 0.05);
    g.translate(W / 2, (34.75 + top + 0.05) / 2, (D + 0.05) / 2);
    this.ownedGeoms.push(g);
    const m = new THREE.Mesh(g, PICK_MAT);
    m.userData = { bayId: this.id, compKey: 'top' };
    this.root.add(m);
    this.pickables.push(m);
    // Clear of the backsplash tile at the back and the bullnose at the front.
    this.comp('top', 'Countertop', 'counter', this.root, [0.25, top, 0.5], W - 0.5, D - 1, this.spec.counterClear ?? OPEN_COUNTER_CLEAR);
  }

  /** Human description of a compartment's clear space. */
  static describe(c: Compartment) {
    const s = c.space;
    return `${fmtIn(s.w)} W × ${fmtIn(s.d)} D × ${fmtIn(s.h)} H clear`;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
