import type * as THREE from 'three';
import { Bay, type BayState, type Compartment } from './cabinets/bay';
import { BAYS } from './plan';
import type { Interactions } from './interact';
import { defaultDesign, emptyDesign, saveDesign, type Design } from './state';
import { canAdd } from './items/pack';
import { ITEM_BY_ID, typicalFor } from './items/catalog';

interface UndoEntry {
  label: string;
  states: Record<string, BayState>;
}

export class Kitchen {
  readonly bays = new Map<string, Bay>();
  private undoStack: UndoEntry[] = [];
  onChange?: () => void;
  /** Items from the loaded design that could not be placed. */
  readonly initialDropped: string[];

  constructor(world: THREE.Group, private ix: Interactions, design: Design) {
    for (const spec of BAYS) {
      const st = design.bays[spec.id];
      const bay = new Bay(spec, ix, st?.config ?? spec.defaultConfig);
      world.add(bay.root);
      this.bays.set(spec.id, bay);
    }
    this.initialDropped = this.applyDesign(design, false);
  }

  get design(): Design {
    const bays: Record<string, BayState> = {};
    for (const [id, b] of this.bays) bays[id] = b.state();
    return { version: 1, bays };
  }

  /** Returns a list of "bay/compartment: item" that could not be placed. */
  applyDesign(d: Design, undoable = true, label = 'Load design'): string[] {
    if (undoable) this.snapshot(label, [...this.bays.keys()]);
    const dropped: string[] = [];
    for (const [id, bay] of this.bays) {
      const st = d.bays[id] ?? { config: bay.spec.defaultConfig, contents: {} };
      for (const it of bay.load(st)) dropped.push(`${id}: ${ITEM_BY_ID.get(it)?.name ?? it}`);
    }
    this.changed();
    return dropped;
  }

  private snapshot(label: string, ids: string[]) {
    const states: Record<string, BayState> = {};
    for (const id of ids) states[id] = this.bays.get(id)!.state();
    this.undoStack.push({ label, states });
    if (this.undoStack.length > 50) this.undoStack.shift();
  }

  private changed() {
    saveDesign(this.design);
    this.onChange?.();
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get undoLabel() {
    return this.undoStack.at(-1)?.label ?? '';
  }

  undo(): string | null {
    const e = this.undoStack.pop();
    if (!e) return null;
    for (const [id, st] of Object.entries(e.states)) this.bays.get(id)?.load(st);
    this.changed();
    return e.label;
  }

  comp(bayId: string, key: string): Compartment | undefined {
    return this.bays.get(bayId)?.compartments.find((c) => c.key === key);
  }

  setConfig(bayId: string, cfgId: string): string[] {
    const bay = this.bays.get(bayId)!;
    if (bay.config.id === cfgId) return [];
    this.snapshot(`Change ${bay.spec.id} layout`, [bayId]);
    const dropped = bay.setConfig(cfgId);
    this.changed();
    return dropped;
  }

  addItem(bayId: string, key: string, itemId: string, fromOverflow = false): boolean {
    const bay = this.bays.get(bayId)!;
    const c = this.comp(bayId, key)!;
    if (!canAdd(c.space, c.items, itemId).ok) return false;
    this.snapshot(`Add ${ITEM_BY_ID.get(itemId)?.name}`, [bayId]);
    if (fromOverflow) bay.overflow.splice(bay.overflow.indexOf(itemId), 1);
    c.items.push(itemId);
    bay.refreshItems(c);
    this.changed();
    return true;
  }

  removeItem(bayId: string, key: string, index: number) {
    const bay = this.bays.get(bayId)!;
    const c = this.comp(bayId, key)!;
    const id = c.items[index];
    if (!id) return;
    this.snapshot(`Remove ${ITEM_BY_ID.get(id)?.name}`, [bayId]);
    c.items.splice(index, 1);
    bay.refreshItems(c);
    this.changed();
  }

  /** Move an item one step earlier/later in the packing order (affects where it sits). */
  moveItem(bayId: string, key: string, index: number, dir: -1 | 1) {
    const bay = this.bays.get(bayId)!;
    const c = this.comp(bayId, key)!;
    const j = index + dir;
    if (j < 0 || j >= c.items.length) return;
    this.snapshot('Reorder items', [bayId]);
    [c.items[index], c.items[j]] = [c.items[j], c.items[index]];
    bay.refreshItems(c);
    this.changed();
  }

  fillTypical(bayId: string, key: string): number {
    const bay = this.bays.get(bayId)!;
    const c = this.comp(bayId, key)!;
    this.snapshot('Fill with typical items', [bayId]);
    let added = 0;
    for (const id of typicalFor(c.space.kind, c.space.h)) {
      if (c.items.length >= 8) break;
      if (canAdd(c.space, c.items, id).ok) {
        c.items.push(id);
        added++;
      }
    }
    bay.refreshItems(c);
    this.changed();
    return added;
  }

  discardOverflow(bayId: string) {
    const bay = this.bays.get(bayId)!;
    if (!bay.overflow.length) return;
    this.snapshot('Discard set-aside items', [bayId]);
    bay.overflow = [];
    this.changed();
  }

  emptyComp(bayId: string, key: string) {
    const bay = this.bays.get(bayId)!;
    const c = this.comp(bayId, key)!;
    if (!c.items.length) return;
    this.snapshot('Empty compartment', [bayId]);
    c.items = [];
    bay.refreshItems(c);
    this.changed();
  }

  resetToPlan() {
    return this.applyDesign(defaultDesign(), true, 'Reset to plan');
  }

  emptyAll() {
    return this.applyDesign(emptyDesign(this.design), true, 'Empty all storage');
  }

  /** Auto-stock every empty storage compartment with typical items. Countertops are left clear. */
  stockAll() {
    this.snapshot('Stock everything', [...this.bays.keys()]);
    for (const bay of this.bays.values()) {
      for (const c of bay.compartments) {
        if (c.items.length || c.space.kind === 'counter') continue;
        for (const id of typicalFor(c.space.kind, c.space.h)) {
          if (c.items.length >= 5) break;
          if (canAdd(c.space, c.items, id).ok) c.items.push(id);
        }
        bay.refreshItems(c);
      }
    }
    this.changed();
  }

  /** Rebuild every cabinet in the current style (door style, hardware, drawer boxes). Contents are kept. */
  restyle() {
    for (const bay of this.bays.values()) {
      if (bay.spec.kind === 'shelf' || bay.spec.kind === 'counter') continue;
      bay.restyle();
    }
    this.onChange?.();
  }

  updateVisibility() {
    for (const b of this.bays.values()) b.updateVisibility();
  }

  /** Close everything that is open. */
  closeAll() {
    for (const i of this.ix.all.values()) if (i.kind !== 'spin' && i.target > 0) i.target = 0;
  }
}
