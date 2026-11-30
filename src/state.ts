import type { BayState } from './cabinets/bay';
import { BAYS } from './plan';
import { DEFAULT_SETTINGS, type Settings } from './input';

export interface Design {
  version: 1;
  bays: Record<string, BayState>;
}

/** A sensibly stocked kitchen using the configurations drawn on A7.1. */
export const DEFAULT_CONTENTS: Record<string, Record<string, string[]>> = {
  K1: { r0: ['utensil-organizer', 'measuring'], r1: ['saucepan-lg', 'skillet-10'], r2: ['dutch-oven', 'hand-mixer'] },
  K2: { r0: ['spice-insert', 'gadgets', 'wooden-spoons'], r1: ['skillet-12', 'saucepan-sm'], r2: ['pot-set', 'lids'] },
  RANGE: { drawer: ['sheet-pans', 'cooling-rack'] },
  K3: { r0: ['flatware-tray', 'serving-utensils'], r1: ['napkins', 'dish-towels', 'wraps'], r2: ['plates', 'salad-plates', 'bowls'] },
  K4: { r0: ['knife-block', 'oven-mitts', 'shears'], r1: ['containers', 'zip-bags'], r2: ['mixing-bowls', 'colander'] },
  K5: {
    r0s0: ['cereal', 'pasta', 'snacks'],
    r0s1: ['canisters', 'drinks'],
    r0s2: ['stand-mixer', 'food-processor'],
    r1ro0: ['produce', 'cans'],
    r1ro1: ['waffle-iron', 'baking-dish'],
    r1ro2: ['cans', 'pasta', 'extracts'],
  },
  K6: { r0s0: ['platter', 'cake-pans', 'pie-dish'] },
  K10: { r1s0: ['soap-caddy', 'sprays', 'dw-pods', 'extinguisher'] },
  K11: { r0s0: ['stock-pot', 'paper-towels'], r0s1: ['loaf-pans', 'muffin-tin', 'trash-bags'] },
  DW: { ddUpper: ['glasses', 'mugs', 'bowls'], ddLower: ['plates', 'flatware-basket', 'salad-plates'] },
  K9: { r0: ['steak-knives', 'scale'], r1: ['aprons'], r2: ['trash-bags', 'immersion-blender'] }, // K9 is 13": the blender doesn't fit its middle drawer
  'OS-N': { L0: ['plates', 'bowls', 'salad-plates', 'serving-bowl'], L1: ['glasses', 'mugs', 'wine-glasses'], L2: ['cookbooks', 'glass-jars', 'pitcher', 'vase'] },
  'OS-W1': { L0: ['spice-tier', 'salt-pepper', 'herb-pot', 'canisters'], L1: ['oil-vinegar', 'utensil-crock', 'cookbooks'] },
  'OS-W2': { L0: ['mugs', 'herb-pot'], L1: ['blender'] },
  'OS-S': { L0: ['spice-row', 'salt-pepper'], L1: ['herb-pot', 'glass-jars'] },
};

export function defaultDesign(): Design {
  const bays: Record<string, BayState> = {};
  for (const b of BAYS) bays[b.id] = { config: b.defaultConfig, contents: structuredClone(DEFAULT_CONTENTS[b.id] ?? {}) };
  return { version: 1, bays };
}

export function emptyDesign(current: Design): Design {
  const bays: Record<string, BayState> = {};
  for (const [id, b] of Object.entries(current.bays)) bays[id] = { config: b.config, contents: {} };
  return { version: 1, bays };
}

const KEY = 'kitchen-walkthrough:design:v1';
const SKEY = 'kitchen-walkthrough:settings:v1';

export function loadDesign(): Design | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Design;
    return d.version === 1 && d.bays ? d : null;
  } catch {
    return null;
  }
}

let saveTimer = 0;
export function saveDesign(d: Design) {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => saveDesignNow(d), 250);
}

/** Write the design immediately, cancelling any pending debounced save (e.g. before a page reload). */
export function saveDesignNow(d: Design) {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage full or disabled */
  }
}

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SKEY);
    return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(SKEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}
