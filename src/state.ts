import type { BayState } from './cabinets/bay';
import { BAYS } from './plan';
import { DEFAULT_SETTINGS, type Settings } from './input';

export interface Design {
  version: 1;
  bays: Record<string, BayState>;
}

/** Layouts that start different from what A7.1 draws (`defaultConfig` stays the drawn one, which share links rely on). */
const DEFAULT_CONFIGS: Record<string, string> = {
  K11: 'c-door',
  K9: 'b-trays',
  ISL: 'tbl-shelf',
};

/** The starting kitchen: empty, with the layouts above. "Stock empty spaces" in the menu fills it. */
export function defaultDesign(): Design {
  const bays: Record<string, BayState> = {};
  for (const b of BAYS) bays[b.id] = { config: DEFAULT_CONFIGS[b.id] ?? b.defaultConfig, contents: {} };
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
