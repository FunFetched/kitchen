import * as THREE from 'three';
import type { CompKind } from '../cabinets/types';
import {
  Kit, C, pot, pan, plates, bowlStack, jarRow, bottles, boxRow, tray, knife, utensil, bin, books, folded,
} from './kit';

export const CATEGORIES = [
  { id: 'cookware', name: 'Pots & Pans', color: '#c0c4c8' },
  { id: 'bakeware', name: 'Bakeware & Prep', color: '#c9955e' },
  { id: 'knives', name: 'Knives & Flatware', color: '#9aa4ae' },
  { id: 'tools', name: 'Cooking Tools', color: '#e0b43a' },
  { id: 'spices', name: 'Spices & Oils', color: '#b6603f' },
  { id: 'dishes', name: 'Dishes & Glassware', color: '#e8e4da' },
  { id: 'storage', name: 'Food Storage & Wraps', color: '#7fb0c2' },
  { id: 'pantry', name: 'Pantry Food', color: '#d9772f' },
  { id: 'appliances', name: 'Small Appliances', color: '#b23a2e' },
  { id: 'cleaning', name: 'Cleaning & Waste', color: '#5d8a46' },
  { id: 'linens', name: 'Linens', color: '#6e5a8c' },
  { id: 'display', name: 'Books & Décor', color: '#2c7a78' },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];

export interface ItemDef {
  id: string;
  name: string;
  cat: CategoryId;
  /** Footprint width (x), depth (z) and height (y), inches — handles included. */
  w: number;
  d: number;
  h: number;
  fits: CompKind[];
  /** Kinds in which the item is stored standing on edge (tray dividers always are). */
  edge?: CompKind[];
  build: (k: Kit) => void;
}

const D: CompKind = 'drawer';
const S: CompKind = 'shelf';
const R: CompKind = 'rollout';
const O: CompKind = 'openShelf';
const U: CompKind = 'undersink';
const PO: CompKind = 'pullout';
const T: CompKind = 'trays';
const CT: CompKind = 'counter';

const items: ItemDef[] = [];
const def = (
  id: string, name: string, cat: CategoryId, [w, d, h]: [number, number, number], fits: CompKind[],
  build: (k: Kit, w: number, d: number, h: number) => void, edge?: CompKind[],
) => items.push({ id, name, cat, w, d, h, fits, edge, build: (k) => build(k, w, d, h) });

// ---------------------------------------------------------------- Pots & pans
def('stock-pot', 'Stock pot, 12 qt', 'cookware', [14, 11, 10.5], [D, S, R, O], (k, w, d, h) => pot(k, w, d, h, C.steel, { lid: true }));
def('pot-set', 'Nested pots (3)', 'cookware', [12.5, 10, 7.5], [D, S, R], (k, w, d, h) => {
  pot(k, w, d, h * 0.75, C.steel);
  k.cyl(d * 0.38, d * 0.36, h * 0.85, 0, h * 0.15, 0, C.steelDk, 16);
  k.cyl(d * 0.28, d * 0.27, h * 0.95, 0, h * 0.05, 0, C.steel, 14);
});
def('saucepan-lg', 'Saucepan, 3 qt', 'cookware', [16, 8.5, 6.5], [D, S, R], (k, w, d, h) => pot(k, w, d, h, C.steel, { long: true, lid: true }));
def('saucepan-sm', 'Saucepan, 1.5 qt', 'cookware', [13, 6.5, 5], [D, S, R], (k, w, d, h) => pot(k, w, d, h, C.copper, { long: true }));
def('skillet-12', 'Skillet, 12″', 'cookware', [21, 12.5, 2.5], [D, S, R], (k, w, d, h) => pan(k, w, d, h, C.steel));
def('skillet-10', 'Nonstick skillet, 10″', 'cookware', [18, 10.5, 2.3], [D, S, R], (k, w, d, h) => pan(k, w, d, h, C.black, C.black, 0x333336));
def('cast-iron', 'Cast-iron skillet, 10″', 'cookware', [16, 10.5, 2.5], [D, S, R, O], (k, w, d, h) => pan(k, w, d, h, C.iron, C.iron, 0x1a1a1a));
def('saute', 'Sauté pan w/ lid, 12″', 'cookware', [21, 12.5, 4.5], [D, S, R], (k, w, d, h) => {
  pan(k, w, d, 3.2, C.steel);
  const cx = -(w - d) / 2;
  k.cyl(d * 0.35, d / 2, 0.8, cx, 2.6, 0, C.glass, 18);
  k.cyl(0.5, 0.5, 0.9, cx, 3.4, 0, C.black, 8);
});
def('dutch-oven', 'Dutch oven, 5.5 qt', 'cookware', [13.5, 11, 7.5], [D, S, R, O], (k, w, d, h) => pot(k, w, d, h, C.red, { lid: true }));
def('wok', 'Wok, 14″', 'cookware', [22, 14, 4.5], [D, S, R], (k, w, d, h) => {
  const cx = -(w - d) / 2;
  k.cyl(d / 2, d / 5, h - 0.5, cx, 0, 0, C.iron, 18);
  k.cylX(0.55, w - d + 1, cx + d / 2 + (w - d) / 2 - 0.5, h - 1, 0, C.woodDk, 8);
});
def('lids', 'Lid organizer (5 lids)', 'cookware', [12, 10, 6.5], [D, S, R], (k, w, d, h) => {
  tray(k, w, d, 2, C.black);
  for (let i = 0; i < 5; i++) {
    const g = k.cyl(4.6 - i * 0.3, 4.6 - i * 0.3, 0.3, 0, 0, 0, i % 2 ? C.glass : C.steel, 16);
    g.rotateX(Math.PI / 2 - 0.25);
    g.translate(0, h / 2 + 0.6 - i * 0.12, -d / 2 + 1.5 + i * 1.8);
  }
});

// ---------------------------------------------------------------- Bakeware & prep
def('sheet-pans', 'Sheet pans (3)', 'bakeware', [18, 13, 2.5], [D, S, R, T], (k, w, d, h) => {
  for (let i = 0; i < 3; i++) tray(k, w, d, 0.75, i === 1 ? C.steelDk : C.steel, 0, i * 0.8);
});
def('muffin-tin', 'Muffin tin', 'bakeware', [15, 10.5, 1.5], [D, S, T], (k, w, d, h) => {
  k.box(w, 0.25, d, 0, h - 0.25, 0, C.steelDk);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.cyl(1.4, 1.1, h - 0.2, -w / 2 + 2 + i * 3.6, 0, -d / 2 + 2 + j * 3.3, C.iron, 10);
});
def('baking-dish', 'Baking dish, 9×13', 'bakeware', [15, 10, 3], [D, S, R], (k, w, d, h) => {
  tray(k, w - 2, d, h, C.cream);
  k.box(1, 0.6, d * 0.6, w / 2 - 0.5, h - 0.8, 0, C.cream);
  k.box(1, 0.6, d * 0.6, -w / 2 + 0.5, h - 0.8, 0, C.cream);
});
def('cake-pans', 'Round cake pans (2)', 'bakeware', [9.5, 9.5, 4], [D, S, T], (k, w, d, h) => {
  k.cyl(w / 2, w / 2, 2, 0, 0, 0, C.steelDk, 18);
  k.cyl(w / 2, w / 2, 2, 0, 2, 0, C.steel, 18);
});
def('loaf-pans', 'Loaf pans (2)', 'bakeware', [10.5, 5.5, 3.5], [D, S], (k, w, d, h) => {
  tray(k, w, d, 2.6, C.steelDk);
  tray(k, w - 0.4, d - 0.4, 3.4, C.steel);
});
def('cooling-rack', 'Cooling rack', 'bakeware', [17, 12, 1], [D, S, T], (k, w, d, h) => {
  for (let i = 0; i <= 8; i++) k.box(0.15, 0.2, d, -w / 2 + (i * w) / 8, h - 0.2, 0, C.steel);
  k.box(w, 0.2, 0.2, 0, h - 0.2, d / 2 - 0.1, C.steel);
  k.box(w, 0.2, 0.2, 0, h - 0.2, -d / 2 + 0.1, C.steel);
  k.box(0.3, h - 0.2, 0.3, -w / 2 + 1, 0, -d / 2 + 1, C.steel);
  k.box(0.3, h - 0.2, 0.3, w / 2 - 1, 0, d / 2 - 1, C.steel);
});
def('mixing-bowls', 'Mixing bowls (nested 3)', 'bakeware', [12, 12, 6], [D, S, R, O], (k, w, d, h) => {
  k.cyl(w / 2, w / 4, h, 0, 0, 0, C.steel, 18);
  k.cyl(w / 2 - 1.3, w / 4 - 0.5, h - 0.6, 0, 0.6, 0, C.white, 16);
  k.cyl(w / 2 - 2.6, w / 4 - 1, h - 1.3, 0, 1.3, 0, C.sage, 14);
});
def('cutting-board', 'Cutting board, wood', 'bakeware', [18, 12, 1.5], [D, S, T, O, CT], (k, w, d, h) => {
  k.box(w, h, d, 0, 0, 0, C.wood);
  k.box(w - 1, 0.05, d - 1, 0, h, 0, 0xc48e5c);
});
def('rolling-pin', 'Rolling pin', 'bakeware', [18, 2.5, 2.5], [D], (k, w, d, h) => {
  k.cylX(h / 2, w * 0.62, 0, h / 2, 0, C.wood, 12);
  k.cylX(0.55, w * 0.19, w / 2 - w * 0.095, h / 2, 0, C.woodDk, 8);
  k.cylX(0.55, w * 0.19, -w / 2 + w * 0.095, h / 2, 0, C.woodDk, 8);
});
def('pie-dish', 'Pie dish', 'bakeware', [10.5, 10.5, 2], [D, S, T], (k, w, d, h) => k.cyl(w / 2, w / 2 - 1.2, h, 0, 0, 0, C.terracotta, 18));
def('platter', 'Serving platter', 'bakeware', [16, 11, 1.5], [D, S, T, O], (k, w, d, h) => {
  const g = k.cyl(w / 2, w / 2 - 1.5, h, 0, 0, 0, C.white, 20);
  g.scale(1, 1, d / w);
});

// ---------------------------------------------------------------- Knives & flatware
def('knife-block', 'In-drawer knife block (6)', 'knives', [6, 17, 2.5], [D], (k, w, d, h) => {
  k.box(w, 1.6, d, 0, 0, 0, C.wood);
  for (let i = 0; i < 6; i++) knife(k, d * 0.95, -w / 2 + 0.5 + i * 1.0, 1.4, 0, C.steel, C.black, 0.6);
});
def('chef-knife', "Chef's knife, 8″", 'knives', [2, 13, 1], [D], (k, w, d, h) => knife(k, d, 0, 0, 0, C.steel, C.black, 1.8));
def('bread-knife', 'Bread knife', 'knives', [1.5, 14, 1], [D], (k, w, d, h) => knife(k, d, 0, 0, 0, C.steel, C.woodDk, 1.2));
def('paring-knife', 'Paring knife', 'knives', [1, 7.5, 0.8], [D], (k, w, d, h) => knife(k, d, 0, 0, 0, C.steel, C.red, 0.7));
def('shears', 'Kitchen shears', 'knives', [3.5, 9, 0.8], [D], (k, w, d, h) => {
  k.box(0.7, 0.2, 5, -0.3, 0.3, -2, C.steel);
  k.box(0.7, 0.2, 5, 0.3, 0.3, -2, C.steel);
  k.torus(1.0, 0.25, -0.9, 0.3, 2.8, C.red, 'y');
  k.torus(1.0, 0.25, 0.9, 0.3, 2.8, C.red, 'y');
});
def('honing-steel', 'Honing steel', 'knives', [1.5, 14, 1.5], [D], (k, w, d, h) => {
  k.cylZ(0.3, d * 0.65, 0, 0.75, -d * 0.175, C.steelDk, 8);
  k.cylZ(0.7, d * 0.3, 0, 0.75, d * 0.35, C.black, 10);
});
def('flatware-tray', 'Flatware in wood cutlery divider (8 settings)', 'knives', [14, 19, 2.5], [D], (k, w, d, h) => {
  tray(k, w, d, h, C.wood, 3);
  const lane = w / 4;
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + lane * (i + 0.5);
    const type = (['fork', 'spoon', 'fork', 'spoon'] as const)[i];
    for (let j = 0; j < 3; j++) utensil(k, type === 'fork' && i === 2 ? 'spoon' : type, 7.5, x, 0.3 + j * 0.25, -1, C.steel);
  }
});
def('steak-knives', 'Steak knives (6)', 'knives', [5, 9, 1], [D], (k, w, d, h) => {
  for (let i = 0; i < 6; i++) knife(k, d, -w / 2 + 0.5 + i * 0.8, 0, 0, C.steel, C.woodDk, 0.6);
});
def('serving-utensils', 'Serving spoons & forks', 'knives', [6, 12, 2], [D], (k, w, d, h) => {
  utensil(k, 'spoon', d, -1.8, 0, 0, C.steel);
  utensil(k, 'fork', d, 0, 0, 0, C.steel);
  utensil(k, 'spoon', d, 1.8, 0, 0, C.wood);
});

// ---------------------------------------------------------------- Cooking tools
def('utensil-organizer', 'Utensil organizer (spatulas, ladle, tongs)', 'tools', [12, 18, 3], [D], (k, w, d, h) => {
  tray(k, w, d, 2, C.wood, 2);
  utensil(k, 'spatula', 14, -4, 0.3, 0, C.black);
  utensil(k, 'ladle', 13, 0, 0.3, 0, C.steel);
  utensil(k, 'tongs', 12, 4, 0.3, 0, C.steel);
  utensil(k, 'whisk', 11, -4, 1.3, 1.5, C.steel);
});
def('spatula', 'Spatula / turner', 'tools', [3, 13, 1], [D], (k, w, d, h) => utensil(k, 'spatula', d, 0, 0, 0, C.black));
def('ladle', 'Ladle', 'tools', [3.5, 12, 2.5], [D], (k, w, d, h) => utensil(k, 'ladle', d, 0, 0, 0, C.steel));
def('whisk', 'Whisk', 'tools', [2.5, 11, 2.5], [D], (k, w, d, h) => utensil(k, 'whisk', d, 0, 0, 0, C.steel));
def('tongs', 'Tongs', 'tools', [2, 12, 1.5], [D], (k, w, d, h) => utensil(k, 'tongs', d, 0, 0, 0, C.steel));
def('wooden-spoons', 'Wooden spoons (bundle)', 'tools', [4, 12, 1.4], [D], (k, w, d, h) => {
  for (let i = 0; i < 3; i++) utensil(k, 'spoon', d, -1.2 + i * 1.2, 0, 0, i === 1 ? C.woodDk : C.wood);
});
def('measuring', 'Measuring cups & spoons', 'tools', [8, 5, 3], [D, S], (k, w, d, h) => {
  for (let i = 0; i < 4; i++) k.cyl(1.4 - i * 0.2, 1.3 - i * 0.2, 2.2 - i * 0.3, -w / 2 + 1.6 + i * 1.6, 0, 0.5, C.steel, 10);
  k.box(w * 0.8, 0.3, 0.6, 0, 0, -d / 2 + 0.5, C.steelDk);
});
def('gadgets', 'Gadget tray (peeler, opener, zester)', 'tools', [10, 6, 2], [D], (k, w, d, h) => {
  tray(k, w, d, 1.5, C.white, 1);
  k.box(1, 0.6, 5, -2.5, 0.3, 0, C.black);
  k.box(1.3, 0.8, 4.5, 2, 0.3, 0, C.red);
});
def('masher', 'Potato masher', 'tools', [4, 10, 4], [D], (k, w, d, h) => {
  k.cylZ(0.4, d * 0.7, 0, 2, d * 0.15, C.black, 6);
  k.box(3.5, 3.5, 0.3, 0, 0.2, -d / 2 + 0.3, C.steel);
});
def('colander', 'Colander', 'tools', [11, 11, 5], [D, S, R], (k, w, d, h) => {
  k.cyl(w / 2 - 0.8, w / 3, h - 0.5, 0, 0.5, 0, C.steel, 18);
  k.cyl(w / 4, w / 4, 0.5, 0, 0, 0, C.steelDk, 14);
  k.box(1.5, 0.4, 1, w / 2 - 0.7, h - 1.2, 0, C.steel);
  k.box(1.5, 0.4, 1, -w / 2 + 0.7, h - 1.2, 0, C.steel);
});
def('utensil-crock', 'Utensil crock', 'tools', [5, 5, 12], [O, S, CT], (k, w, d, h) => {
  k.cyl(w / 2, w / 2 - 0.3, 6, 0, 0, 0, C.cream, 14);
  const g1 = k.box(0.4, 7, 0.4, 0.6, 4, 0, C.wood);
  g1.rotateZ(0.12);
  k.box(1.8, 2, 0.15, 0.9, 10, 0, C.black);
  k.box(0.4, 6.5, 0.4, -0.8, 4, 0.5, C.black);
  k.sphere(1, -0.9, 11, 0.5, C.steel, 1, 8);
});
def('scale', 'Kitchen scale', 'tools', [8, 6, 1.5], [D, S, O, CT], (k, w, d, h) => {
  k.box(w, 1, d, 0, 0, 0, C.white);
  k.box(w * 0.85, 0.3, d * 0.8, 0, 1, -0.3, C.steel);
  k.box(2, 0.05, 0.8, 0, 1, d / 2 - 0.6, C.black);
});

// ---------------------------------------------------------------- Spices & oils
const spiceColors = [0xb23a2e, 0xd9a12f, 0x6b8e3a, 0x8b5a2b, 0xe8d9a8, 0x3d3d3d, 0xc75b1a, 0x9c2f2f];
def('spice-insert', 'Spice jars in wood spice drawer insert (12)', 'spices', [12, 16, 2], [D], (k, w, d, h) => {
  k.box(w, 0.4, d, 0, 0, 0, C.wood);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++) {
      const x = -w / 2 + 2 + c * 4;
      const z = -d / 2 + 2 + r * 4;
      k.cylZ(0.85, 3.4, x, 1.1, z, C.clear, 10);
      k.cylZ(0.75, 2.6, x, 1.1, z - 0.3, spiceColors[(r * 3 + c) % 8], 10);
      k.cylZ(0.9, 0.6, x, 1.1, z + 1.9, C.black, 10);
    }
});
def('spice-tier', 'Tiered spice rack (9 jars)', 'spices', [12, 6, 5.5], [S, O, PO, R], (k, w, d, h) => {
  for (let t = 0; t < 3; t++) {
    k.box(w, 0.4 + t * 1.2, d / 3, 0, 0, d / 2 - d / 6 - (t * d) / 3, C.wood);
    jarRowAt(k, 4, w, 1.7, 3.4, 0.4 + t * 1.2, d / 2 - d / 6 - (t * d) / 3, t);
  }
});
function jarRowAt(k: Kit, n: number, w: number, r2: number, h: number, y: number, z: number, seed: number) {
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5);
    k.cyl(r2 / 2, r2 / 2, h * 0.78, x, y, z, C.clear, 8);
    k.cyl(r2 / 2 - 0.1, r2 / 2 - 0.1, h * 0.55, x, y + 0.1, z, spiceColors[(i + seed * 3) % 8], 8);
    k.cyl(r2 / 2 + 0.05, r2 / 2 + 0.05, h * 0.22, x, y + h * 0.78, z, C.black, 8);
  }
}
def('spice-row', 'Spice jars, row of 6', 'spices', [12, 2.5, 4.5], [PO, S, O, R, D], (k, w, d, h) => jarRow(k, 6, w, d, h, spiceColors));
def('oil-vinegar', 'Oils & vinegars (3 bottles)', 'spices', [9, 3.5, 12], [PO, S, O, R, CT], (k, w, d, h) =>
  bottles(k, 3, w, d, h, [0x6b7a2a, 0x3d2a1a, 0x8a6a2a]));
def('salt-pepper', 'Salt cellar & pepper mill', 'spices', [6, 3.5, 7.5], [O, S, PO, CT], (k, w, d, h) => {
  k.cyl(1.6, 1.6, 2.4, -1.4, 0, 0, C.wood, 12);
  k.cyl(1.1, 1.3, h, 1.6, 0, 0, C.woodDk, 12);
  k.sphere(0.6, 1.6, h, 0, C.woodDk, 1, 8);
});
def('extracts', 'Baking extracts & sprinkles', 'spices', [8, 6, 4], [D, S, PO, R], (k, w, d, h) => {
  bottles(k, 4, w, d / 2, h, [0x5a3a1a, 0x3d2a1a, 0x2a1d10, 0x6a4a2a]);
  k.box(w * 0.8, h * 0.6, d / 2 - 0.2, 0, 0, d / 4, C.pink);
});

// ---------------------------------------------------------------- Dishes & glassware
const ceramic = 0xeeece6;
def('plates', 'Dinner plates (8)', 'dishes', [11, 11, 6], [D, S, O, R, 'dwLower'], (k, w, d, h) => plates(k, 8, w, h, ceramic, 0xdedad0), ['dwLower']);
def('salad-plates', 'Salad plates (8)', 'dishes', [8.5, 8.5, 5], [D, S, O, R, 'dwLower'], (k, w, d, h) => plates(k, 8, w, h, 0xa9c2c9, 0x9bb6bd), ['dwLower']);
def('bowls', 'Bowls (6)', 'dishes', [7, 7, 6], [D, S, O, R, 'dwUpper', 'dwLower'], (k, w, d, h) => bowlStack(k, 6, w, h, ceramic));
def('mugs', 'Mugs (4)', 'dishes', [8.5, 8.5, 4.5], [S, O, D, 'dwUpper'], (k, w, d, h) => {
  const cols = [C.teal, ceramic, C.orange, C.blue];
  for (let i = 0; i < 4; i++) {
    const x = i % 2 ? 2 : -2.2;
    const z = i < 2 ? -2 : 2;
    k.cyl(1.7, 1.6, h - 0.3, x, 0, z, cols[i], 12);
    k.torus(1.0, 0.25, x + 1.9, h / 2, z, cols[i], 'z');
  }
});
def('glasses', 'Tumblers (6)', 'dishes', [9, 6, 5.5], [S, O, 'dwUpper'], (k, w, d, h) => {
  for (let i = 0; i < 6; i++) k.cyl(1.4, 1.2, h, -3 + (i % 3) * 3, 0, i < 3 ? -1.5 : 1.5, C.glass, 12);
});
def('wine-glasses', 'Wine glasses (4)', 'dishes', [7, 7, 9], [S, O], (k, w, d, h) => {
  for (let i = 0; i < 4; i++) {
    const x = i % 2 ? 1.7 : -1.7;
    const z = i < 2 ? -1.7 : 1.7;
    k.cyl(1.4, 1.4, 0.15, x, 0, z, C.glass, 12);
    k.cyl(0.15, 0.15, 3.8, x, 0.15, z, C.glass, 6);
    k.cyl(1.5, 0.6, 5, x, 4, z, C.glass, 12);
  }
});
def('serving-bowl', 'Serving bowl', 'dishes', [11, 11, 5], [S, O, D, R], (k, w, d, h) => k.cyl(w / 2, w / 4, h, 0, 0, 0, C.blue, 18));
def('pitcher', 'Pitcher', 'dishes', [7, 5.5, 9], [S, O], (k, w, d, h) => {
  k.cyl(2.5, 2.7, h, -0.6, 0, 0, C.glass, 14);
  k.torus(2.0, 0.35, 2.0, h / 2, 0, C.glass, 'z', Math.PI);
});
def('flatware-basket', 'Flatware basket', 'dishes', [8, 5, 6.5], ['dwLower'], (k, w, d, h) => {
  tray(k, w, d, h - 1.5, C.gray, 1);
  for (let i = 0; i < 8; i++) k.box(0.3, 2.5, 0.3, -w / 2 + 1 + (i % 4) * 2, h - 2.5, i < 4 ? -1 : 1, C.steel);
});

// ---------------------------------------------------------------- Food storage & wraps
def('containers', 'Food containers (nested)', 'storage', [12, 9, 6], [D, S, R], (k, w, d, h) => {
  for (let i = 0; i < 3; i++) {
    k.box(w - i * 1.5, 2, d - i * 1.2, 0, i * 1.8, 0, C.clear);
    k.box(w - i * 1.5 + 0.2, 0.3, d - i * 1.2 + 0.2, 0, i * 1.8 + 1.8, 0, [C.teal, C.blue, C.green][i]);
  }
});
def('wraps', 'Foil, wrap & parchment', 'storage', [13, 6, 3], [D], (k, w, d, h) =>
  boxRow(k, 3, w, d, h, [0x6b8fb8, 0xd9d4c4, 0x8a4f3a], C.white, 'z'));
def('zip-bags', 'Zip-top bags (3 boxes)', 'storage', [9, 6, 3], [D, S], (k, w, d, h) => boxRow(k, 3, w, d, h, [C.blue, C.green, C.yellow]));
def('glass-jars', 'Glass storage jars (3)', 'storage', [12, 4, 7], [O, S, PO, CT], (k, w, d, h) => jarRow(k, 3, w, d, h, [0xe8dcc0, 0xcaa070, 0x6b4a2c], C.wood));

// ---------------------------------------------------------------- Pantry
def('cereal', 'Cereal (2 boxes)', 'pantry', [8, 6, 12], [S, R, PO], (k, w, d, h) => boxRow(k, 2, w, d, h, [0xd94f2b, 0x2f6fb5], C.yellow));
def('cans', 'Canned goods (6)', 'pantry', [9, 6, 4.5], [S, R, PO, D], (k, w, d, h) => {
  const cols = [0xc23b22, 0x3b7a3b, 0xe0b43a, 0x2f5b8c, 0xd9772f, 0xc23b22];
  for (let i = 0; i < 6; i++) {
    const x = -3 + (i % 3) * 3;
    const z = i < 3 ? -1.5 : 1.5;
    k.cyl(1.45, 1.45, h, x, 0, z, C.steel, 12);
    k.cyl(1.47, 1.47, h * 0.6, x, h * 0.2, z, cols[i], 12);
  }
});
def('pasta', 'Pasta & grains (3 boxes)', 'pantry', [9, 8, 3], [S, R, D, PO], (k, w, d, h) => boxRow(k, 3, w, d, h, [0x2a4d8f, 0xd9b04f, 0x8f2a2a], C.white, 'z'));
def('canisters', 'Flour & sugar canisters', 'pantry', [12, 6, 9], [S, R, O, CT], (k, w, d, h) => jarRow(k, 2, w, d, h, [0xf4f1ea, 0xf8f8f8], C.wood, C.white));
def('snacks', 'Snack basket', 'pantry', [12, 9, 6], [S, R, D, PO], (k, w, d, h) => {
  tray(k, w, d, h * 0.75, 0xa8825a);
  boxRow(k, 3, w * 0.8, d * 0.6, h, [C.orange, C.purple, C.green]);
});
def('drinks', 'Bottled drinks (6)', 'pantry', [8, 5.5, 9], [S, R, PO], (k, w, d, h) => {
  bottles(k, 3, w, d / 2, h, [0x9cc3d5], C.blue);
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + (w / 3) * (i + 0.5);
    k.cyl(1.2, 1.2, h * 0.7, x, 0, d / 4, 0x9cc3d5, 10);
  }
});
def('produce', 'Potatoes & onions bin', 'pantry', [12, 10, 7], [D, R], (k, w, d, h) => {
  tray(k, w, d, h * 0.7, 0x9a7a55);
  for (let i = 0; i < 7; i++) k.sphere(1.5, -w / 2 + 2 + (i % 4) * 2.7, h * 0.55, i < 4 ? -1.5 : 1.8, i % 3 ? 0xb08a55 : 0xd8b46a, 0.8, 8);
});

// ---------------------------------------------------------------- Small appliances
def('stand-mixer', 'Stand mixer', 'appliances', [9, 14, 14], [S, R, CT], (k, w, d, h) => {
  const col = C.red;
  k.box(8, 1.6, 13, 0, 0, 0.2, col);
  k.box(4.5, 8, 4.5, 0, 1.6, -4.2, col);
  k.cylZ(3.1, 12, 0, 11, 0.6, col, 16, 2.6);
  k.cyl(3.6, 2.4, 6, 0, 1.6, 2.4, C.steel, 16);
  k.cyl(0.4, 0.4, 3, 0, 6.5, 2.4, C.steel, 6);
});
def('blender', 'Blender', 'appliances', [7, 8, 17], [S, R, O, CT], (k, w, d, h) => {
  k.box(6.5, 5, 7, 0, 0, 0, C.black);
  k.cyl(3.0, 2.2, 10.5, 0, 5, 0, C.glass, 12);
  k.cyl(3.1, 3.1, 1.2, 0, 15.5, 0, C.black, 12);
  k.box(1, 6, 1.2, 3.1, 7, 0, C.black);
});
def('food-processor', 'Food processor', 'appliances', [10, 8, 15], [S, R, CT], (k, w, d, h) => {
  k.box(8, 5.5, 7.5, 0, 0, 0, C.white);
  k.cyl(3.6, 3.6, 6, 0, 5.5, 0, C.glass, 14);
  k.cyl(1.2, 1.2, 3, 1.5, 11.5, 0, C.glass, 10);
});
def('toaster', 'Toaster (2-slice)', 'appliances', [11, 7, 8], [S, R, O, D, CT], (k, w, d, h) => {
  k.box(w - 1, h - 0.5, d, 0, 0, 0, C.steel);
  k.box(w - 3, 0.1, 1, 0, h - 0.5, -1.4, C.black);
  k.box(w - 3, 0.1, 1, 0, h - 0.5, 1.4, C.black);
  k.box(0.6, 0.6, 1, w / 2 - 0.4, h - 3, 0, C.black);
});
def('kettle', 'Electric kettle', 'appliances', [9, 7, 10], [S, R, O, CT], (k, w, d, h) => {
  k.cyl(3.5, 3.5, 0.8, -0.8, 0, 0, C.black, 14);
  k.cyl(2.8, 3.3, 8, -0.8, 0.8, 0, C.steel, 14);
  k.box(1, 6, 1.4, 3.3, 2.5, 0, C.black);
  k.cyl(0.6, 0.6, 0.6, -0.8, 8.8, 0, C.black, 8);
});
def('multicooker', 'Multicooker / pressure cooker', 'appliances', [13, 12, 12.5], [S, R, CT], (k, w, d, h) => {
  k.cyl(5.7, 5.5, 9, 0, 0, 0, C.steel, 18);
  k.sphere(5.6, 0, 9, 0, C.black, 0.45, 16);
  k.box(1.5, 1, 3, 6.2, 7, 0, C.black);
  k.box(1.5, 1, 3, -6.2, 7, 0, C.black);
});
def('rice-cooker', 'Rice cooker', 'appliances', [10, 10, 9], [S, R, D, CT], (k, w, d, h) => {
  k.cyl(4.6, 4.4, 6, 0, 0, 0, C.white, 16);
  k.sphere(4.6, 0, 6, 0, C.white, 0.6, 14);
  k.box(2, 1, 0.6, 0, 3, 4.5, C.gray);
});
def('coffee-maker', 'Drip coffee maker', 'appliances', [9, 8, 14], [S, R, O, CT], (k, w, d, h) => {
  k.box(w, 1.5, d, 0, 0, 0, C.black);
  k.box(w, h - 1.5, 3, 0, 1.5, -d / 2 + 1.5, C.black);
  k.box(w, 2.5, d, 0, h - 2.5, 0, C.black);
  k.cyl(2.8, 3.0, 5.5, 0, 1.5, 1.2, C.glass, 12);
});
def('hand-mixer', 'Hand mixer', 'appliances', [8, 4, 6], [D, S, CT], (k, w, d, h) => {
  k.box(7, 3, 3.5, 0, 2.5, 0, C.white);
  k.box(4, 1, 1.5, 0, 5, 0, C.white);
  k.box(0.6, 2.5, 0.6, -1, 0, 0, C.steel);
  k.box(0.6, 2.5, 0.6, 1, 0, 0, C.steel);
});
def('immersion-blender', 'Immersion blender', 'appliances', [3, 14, 3], [D, CT], (k, w, d, h) => {
  k.cylZ(1.3, 7, 0, 1.4, 3.5, C.black, 12);
  k.cylZ(0.45, 6, 0, 1.4, -3, C.steel, 8);
  k.cylZ(1.3, 1.2, 0, 1.4, -6.4, C.steel, 12, 1.0);
});
def('waffle-iron', 'Waffle iron', 'appliances', [11, 10, 5], [S, R, D, CT], (k, w, d, h) => {
  k.cyl(4.4, 4.4, 2.2, -0.8, 0, 0, C.black, 16);
  k.cyl(4.4, 4.4, 2.2, -0.8, 2.4, 0, C.steel, 16);
  k.box(2.6, 1, 1.4, 4.2, 2, 0, C.black);
});
def('air-fryer', 'Air fryer', 'appliances', [12, 11, 13], [S, R, CT], (k, w, d, h) => {
  k.cyl(5.4, 5.6, h - 0.5, 0, 0, -0.4, C.black, 16);
  k.box(3, 1.2, 1.6, 0, 3.5, 5.2, C.gray);
});

def('espresso-evo', "De'Longhi Magnifica Evo espresso machine", 'appliances', [9.5, 17.5, 14], [CT, S], (k, w, d, h) => {
  // Bean-to-cup (+z is the front): control panel over an open cup recess with the spout and drip tray,
  // milk wand on the right, bean hopper lid on top, water tank at the back.
  const f = d / 2; // front face
  const rd = 4; // cup recess depth
  const ry = 9; // recess height
  k.box(w, h - 0.6, d - 0.6 - rd, 0, 0, (-f + 0.6 + f - rd) / 2, C.black); // main body, behind the recess
  k.box(w, h - 0.6 - ry, rd, 0, ry, f - rd / 2, C.black); // head over the recess
  k.box(0.8, ry, rd, -w / 2 + 0.4, 0, f - rd / 2, C.black); // recess cheeks
  k.box(0.8, ry, rd, w / 2 - 0.4, 0, f - rd / 2, C.black);
  k.box(w - 1.6, ry - 1.4, 0.1, 0, 1.4, f - rd + 0.05, C.iron); // recess back wall
  k.box(w - 0.6, 0.6, d - 1.2, 0, h - 0.6, 0, C.iron); // top cover
  k.box(w - 1.8, 0.15, 5.5, 0, h, f - 7, C.steelDk); // bean hopper lid
  k.box(w - 1, 2.8, 0.15, 0, h - 4, f, C.steelDk); // control panel
  for (const x of [-3, -1.5, 0, 1.5, 3]) k.box(0.8, 0.8, 0.15, x, h - 3, f + 0.1, C.white);
  k.box(w - 1.8, 1.2, rd, 0, 0, f - rd / 2, C.steel); // drip tray
  k.box(w - 2.2, 0.1, rd - 0.6, 0, 1.2, f - rd / 2, C.steelDk); // cup grille
  k.box(2.6, 1.2, 2, 0, ry - 1.2, f - 1.5, C.steel); // coffee spout
  k.cyl(0.35, 0.35, 0.9, -0.6, ry - 2.1, f - 1.5, C.steelDk, 8);
  k.cyl(0.35, 0.35, 0.9, 0.6, ry - 2.1, f - 1.5, C.steelDk, 8);
  k.cyl(0.28, 0.22, 5, w / 2 + 0.05 - 0.6, 2.8, f - 0.35, C.steel, 8); // milk wand
  k.box(w - 1, h - 2.5, 0.6, 0, 0.8, -f + 0.3, C.clear); // water tank
});
def('toaster-oven', 'Toaster oven', 'appliances', [17, 13, 10], [CT, S, R], (k, w, d, h) => {
  k.box(w, h, d - 0.6, 0, 0, -0.3, C.steel);
  k.box(w * 0.68, h - 2.4, 0.3, -w * 0.13, 1.2, d / 2 - 0.5, C.iron); // glass door
  k.box(w * 0.56, 0.5, 0.6, -w * 0.13, h - 2.4, d / 2 - 0.2, C.black); // handle
  for (let i = 0; i < 3; i++) k.cylZ(0.7, 0.6, w / 2 - 2.2, h - 2.4 - i * 2.6, d / 2 - 0.4, C.black, 10);
});
def('microwave', 'Countertop microwave', 'appliances', [20, 16, 12], [CT], (k, w, d, h) => {
  k.box(w, h, d - 0.5, 0, 0, -0.25, C.steel);
  k.box(w * 0.72, h - 1.8, 0.3, -w * 0.14, 0.9, d / 2 - 0.4, C.iron); // door window
  k.box(w * 0.22, h - 1.8, 0.3, w / 2 - w * 0.12, 0.9, d / 2 - 0.4, C.black); // keypad
  k.box(0.6, h - 4, 0.8, w * 0.22, 2, d / 2 - 0.1, C.steelDk); // handle
});
def('knife-block-counter', 'Countertop knife block', 'knives', [5, 9, 13], [CT], (k, w, d, h) => {
  k.box(w, 3, d, 0, 0, 0, C.wood);
  k.box(w, 6, d * 0.6, 0, 3, -d * 0.2, C.wood);
  for (let i = 0; i < 5; i++) k.box(0.8, 4, 0.9, -1.8 + i * 0.9, 9, -d * 0.3 + (i % 3) * 0.9, C.black);
});
def('dish-rack', 'Dish drying rack', 'cleaning', [17, 13, 6], [CT], (k, w, d, h) => {
  tray(k, w, d, 0.8, C.white);
  for (let i = 0; i < 9; i++) k.box(0.2, h - 0.8, d * 0.7, -w / 2 + 2 + i * 1.6, 0.8, -1, C.steel);
  k.box(4, 4.5, 4, w / 2 - 2.5, 0.8, d / 2 - 2.5, C.steel); // utensil cup
});

// ---------------------------------------------------------------- Cleaning & waste
const W: CompKind = 'waste';
def('trash-bin', 'Trash bin, 27 qt', 'cleaning', [8, 14, 17], [W], (k, w, d, h) => bin(k, w, d, h, C.gray, C.black));
def('recycle-bin', 'Recycling bin, 27 qt', 'cleaning', [8, 14, 17], [W], (k, w, d, h) => bin(k, w, d, h, C.blue, 0x1f3d62));
def('compost-bin', 'Compost bin', 'cleaning', [7, 10, 12], [W, U], (k, w, d, h) => bin(k, w, d, h, C.green, 0x3c5c2e));
def('soap-caddy', 'Dish soap & sponge caddy', 'cleaning', [7, 4, 8], [U, S, CT], (k, w, d, h) => {
  tray(k, w, d, 2, C.white);
  bottles(k, 2, w * 0.7, d * 0.8, h, [C.green, C.yellow], C.white);
});
def('sprays', 'Spray cleaners (2)', 'cleaning', [7, 4, 11], [U, S], (k, w, d, h) => {
  for (let i = 0; i < 2; i++) {
    const x = -1.7 + i * 3.4;
    k.cyl(1.5, 1.6, 7.5, x, 0, 0, i ? C.blue : C.teal, 10);
    k.cyl(0.5, 0.7, 1.2, x, 7.5, 0, C.white, 8);
    k.box(1.2, 1.4, 2.6, x, 8.7, 0.6, C.white);
  }
});
def('dw-pods', 'Dishwasher pods tub', 'cleaning', [7, 7, 7], [U, S, D], (k, w, d, h) => {
  k.cyl(3.4, 3.4, h - 0.8, 0, 0, 0, C.white, 14);
  k.cyl(3.5, 3.5, 0.8, 0, h - 0.8, 0, C.blue, 14);
});
def('sponges', 'Sponges & brushes', 'cleaning', [6, 1.5, 2], ['tipout', D, U], (k, w, d, h) => {
  k.box(2.5, 1.2, 1.2, -1.6, 0, 0, C.yellow);
  k.box(2.5, 0.4, 1.2, -1.6, 1.2, 0, C.green);
  k.box(3, 0.8, 1.2, 1.4, 0, 0, C.white);
});
def('paper-towels', 'Paper towels (2 rolls)', 'cleaning', [11, 5.5, 11], [S, U, R, CT], (k, w, d, h) => {
  k.cyl(2.7, 2.7, h, -2.7, 0, 0, C.white, 14);
  k.cyl(2.7, 2.7, h, 2.7, 0, 0, C.white, 14);
});
def('trash-bags', 'Trash bags box', 'cleaning', [10, 5, 4], [D, U, S], (k, w, d, h) => boxRow(k, 1, w, d, h, [0x2f5b3a], C.yellow));
def('extinguisher', 'Fire extinguisher', 'cleaning', [5, 4.5, 15], [U, S], (k, w, d, h) => {
  k.cyl(2.1, 2.1, 12, 0, 0, 0, C.red, 12);
  k.cyl(0.7, 1.5, 1.2, 0, 12, 0, C.black, 10);
  k.box(3.5, 0.5, 0.8, 0.8, 13.6, 0, C.black);
});

// ---------------------------------------------------------------- Linens
def('dish-towels', 'Dish towels (stack)', 'linens', [10, 8, 3], [D, S], (k, w, d, h) => folded(k, 5, w, d, h, [0xf2efe6, 0x8fa5b8, 0xf2efe6, 0xd6b25a, 0xf2efe6]));
def('oven-mitts', 'Oven mitts & pot holders', 'linens', [10, 8, 3], [D], (k, w, d, h) => folded(k, 3, w, d, h, [0x8f2a2a, 0x3b3b3b, 0x8f2a2a]));
def('napkins', 'Cloth napkins & placemats', 'linens', [16, 12, 2], [D, S], (k, w, d, h) => folded(k, 4, w, d, h, [0x93a287, 0xe0d8c4, 0x93a287, 0xe0d8c4]));
def('aprons', 'Aprons', 'linens', [10, 8, 2], [D], (k, w, d, h) => folded(k, 2, w, d, h, [0x2f3e55, 0x7a4b2d]));

// ---------------------------------------------------------------- Books & décor
def('cookbooks', 'Cookbooks (4)', 'display', [6, 8, 10], [O, S, CT], (k, w, d, h) => books(k, 4, w, d, h, [0x8f2a2a, 0x2a4d8f, 0xe0b43a, 0x2c7a78]));
def('herb-pot', 'Potted herb', 'display', [5, 5, 8], [O, CT], (k, w, d, h) => {
  k.cyl(2.4, 1.9, 4, 0, 0, 0, C.terracotta, 12);
  k.sphere(2.2, 0, 5.4, 0, C.green, 1, 10);
  k.sphere(1.5, 1.2, 6.5, 0.5, 0x6fa155, 1, 8);
});
def('vase', 'Ceramic vase', 'display', [4, 4, 9], [O, S, CT], (k, w, d, h) => {
  k.cyl(1.2, 1.9, h * 0.75, 0, 0, 0, C.sage, 14);
  k.cyl(1.0, 1.2, h * 0.25, 0, h * 0.75, 0, C.sage, 14);
});

// ----------------------------------------------------------------
export const ITEMS = items;
export const ITEM_BY_ID = new Map(items.map((i) => [i.id, i]));

const geomCache = new Map<string, THREE.BufferGeometry>();
/** Geometry in inches, shared by every instance of the item. */
export function itemGeometry(id: string): THREE.BufferGeometry {
  let g = geomCache.get(id);
  if (!g) {
    const def = ITEM_BY_ID.get(id)!;
    const k = new Kit();
    def.build(k);
    g = k.build();
    geomCache.set(id, g);
  }
  return g;
}

/** Typical contents by compartment kind (and size) — used for "Fill with typical". */
export function typicalFor(kind: CompKind, clearH: number): string[] {
  switch (kind) {
    case 'drawer':
      if (clearH < 5) return ['flatware-tray', 'utensil-organizer', 'knife-block', 'spice-insert', 'gadgets', 'measuring', 'wooden-spoons', 'dish-towels'];
      if (clearH < 9) return ['saucepan-sm', 'containers', 'skillet-10', 'cast-iron', 'oven-mitts', 'wraps', 'zip-bags', 'lids'];
      return ['stock-pot', 'dutch-oven', 'saucepan-lg', 'plates', 'bowls', 'mixing-bowls', 'colander', 'produce'];
    case 'shelf':
      if (clearH >= 13) return ['stand-mixer', 'cereal', 'canisters', 'drinks', 'cans', 'pasta', 'snacks'];
      return ['cans', 'pasta', 'snacks', 'mixing-bowls', 'serving-bowl', 'baking-dish', 'glasses', 'mugs'];
    case 'rollout':
      if (clearH >= 13) return ['stand-mixer', 'multicooker', 'air-fryer', 'food-processor', 'toaster'];
      return ['cans', 'pasta', 'snacks', 'produce', 'rice-cooker', 'colander', 'stock-pot'];
    case 'undersink':
      return ['soap-caddy', 'sprays', 'dw-pods', 'trash-bags', 'extinguisher', 'compost-bin'];
    case 'tipout':
      return ['sponges', 'sponges'];
    case 'waste':
      return ['trash-bin', 'recycle-bin', 'compost-bin'];
    case 'pullout':
      if (clearH >= 10) return ['cereal', 'drinks', 'cans', 'pasta', 'oil-vinegar', 'snacks'];
      return ['oil-vinegar', 'spice-row', 'spice-row', 'salt-pepper', 'extracts', 'spice-row'];
    case 'trays':
      return ['sheet-pans', 'cutting-board', 'cooling-rack', 'muffin-tin', 'platter', 'sheet-pans'];
    case 'openShelf':
      return ['plates', 'bowls', 'glasses', 'mugs', 'cookbooks', 'glass-jars', 'herb-pot'];
    case 'dwLower':
      return ['plates', 'salad-plates', 'flatware-basket', 'bowls'];
    case 'dishDrawer':
      return clearH >= 10 ? ['plates', 'flatware-basket', 'bowls', 'salad-plates'] : ['glasses', 'mugs', 'bowls'];
    case 'dwUpper':
      return ['glasses', 'mugs', 'bowls'];
    case 'counter':
      return ['espresso-evo', 'kettle', 'toaster', 'knife-block-counter', 'utensil-crock', 'salt-pepper'];
  }
}
