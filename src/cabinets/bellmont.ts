/**
 * Bellmont Cabinet Co. — 1600 Series (frameless, full overlay).
 *
 * Door styles, finish names and accessories are taken from Bellmont's dealer catalog (1600 Series pages: door
 * styles, paint, solid colour stains, alder, cherry, red oak, rift white oak, maple, high-gloss / super-matte /
 * textured / soft-touch laminates, accessories). Swatch colours were sampled from the catalog images, so treat them
 * as screen approximations — check real samples before ordering.
 *
 * Profiles are read off the door photos: Bellmont does not publish rail widths, so those are typical values.
 * Hardware (pulls) is not part of the Bellmont catalog — those options are generic, for visualising.
 */

export type Profile = 'slab' | 'shaker' | 'slim' | 'bevel' | 'raised';

export interface DoorStyle {
  id: string;
  name: string;
  profile: Profile;
  /** Drawer fronts: plain slab, or a 5-piece front matching the door. */
  drawer: 'slab' | '5pc';
  /** Stile/rail width, inches (framed profiles). */
  rail: number;
  /** Slab styles drawn with horizontal grain (Terra, Modena). */
  grain?: 'h';
}

export const DOOR_STYLES: DoorStyle[] = [
  // Slab — the only fronts laminates come on.
  { id: 'metro', name: 'Metro', profile: 'slab', drawer: 'slab', rail: 0 },
  { id: 'madrid', name: 'Madrid', profile: 'slab', drawer: 'slab', rail: 0 },
  { id: 'paris', name: 'Paris', profile: 'slab', drawer: 'slab', rail: 0 },
  { id: 'veer', name: 'Veer', profile: 'slab', drawer: 'slab', rail: 0 },
  { id: 'terra', name: 'Terra', profile: 'slab', drawer: 'slab', rail: 0, grain: 'h' },
  { id: 'firma', name: 'Firma', profile: 'slab', drawer: 'slab', rail: 0 },
  { id: 'porta', name: 'Porta', profile: 'slab', drawer: 'slab', rail: 0 },
  { id: 'modena', name: 'Modena', profile: 'slab', drawer: 'slab', rail: 0, grain: 'h' },
  { id: 'verona', name: 'Verona', profile: 'slab', drawer: 'slab', rail: 0 },
  // Shaker / recessed panel
  { id: 'intro', name: 'Intro', profile: 'shaker', drawer: 'slab', rail: 2.25 },
  { id: 'retro', name: 'Retro', profile: 'shaker', drawer: '5pc', rail: 2.25 },
  { id: 'invoke', name: 'Invoke', profile: 'shaker', drawer: 'slab', rail: 1.75 },
  { id: 'evoke', name: 'Evoke', profile: 'shaker', drawer: '5pc', rail: 1.75 },
  { id: 'silas', name: 'Silas', profile: 'shaker', drawer: 'slab', rail: 2.75 },
  { id: 'elias', name: 'Elias', profile: 'shaker', drawer: '5pc', rail: 2.75 },
  { id: 'index', name: 'Index', profile: 'shaker', drawer: 'slab', rail: 2.5 },
  { id: 'griffin', name: 'Griffin', profile: 'shaker', drawer: '5pc', rail: 1.5 },
  { id: 'matisse', name: 'Matisse', profile: 'slim', drawer: '5pc', rail: 0.875 },
  { id: 'icon', name: 'Icon', profile: 'slim', drawer: 'slab', rail: 1.75 },
  { id: 'tivoli', name: 'Tivoli', profile: 'slim', drawer: 'slab', rail: 2.5 },
  // Detailed: bevelled / raised panels
  { id: 'bevel', name: 'Bevel', profile: 'bevel', drawer: 'slab', rail: 2.25 },
  { id: 'axiom', name: 'Axiom', profile: 'bevel', drawer: 'slab', rail: 3 },
  { id: 'lineage', name: 'Lineage', profile: 'bevel', drawer: '5pc', rail: 2 },
  { id: 'studio', name: 'Studio', profile: 'bevel', drawer: '5pc', rail: 2.25 },
  { id: 'valley', name: 'Valley', profile: 'raised', drawer: 'slab', rail: 2.5 },
  { id: 'whitney', name: 'Whitney', profile: 'raised', drawer: 'slab', rail: 2.25 },
  { id: 'colony', name: 'Colony', profile: 'raised', drawer: 'slab', rail: 2.25 },
  { id: 'mckinley', name: 'Mckinley', profile: 'raised', drawer: 'slab', rail: 2.5 },
  { id: 'society', name: 'Society', profile: 'raised', drawer: '5pc', rail: 2.25 },
  { id: 'crest', name: 'Crest', profile: 'raised', drawer: '5pc', rail: 2.5 },
];
export const DOOR_BY_ID = new Map(DOOR_STYLES.map((d) => [d.id, d]));

export const PROFILE_LABEL: Record<Profile, string> = {
  slab: 'Slab',
  shaker: 'Shaker',
  slim: 'Slim shaker',
  bevel: 'Bevelled',
  raised: 'Raised panel',
};

export interface Material {
  id: string;
  name: string;
  kind: 'paint' | 'wood' | 'laminate';
  grain: boolean;
  roughness: number;
  note?: string;
}

export const MATERIALS: Material[] = [
  { id: 'paint', name: 'Paint', kind: 'paint', grain: false, roughness: 0.55, note: 'Satin, multi-layer; HDF or maple & HDF doors' },
  { id: 'paintGlaze', name: 'Paint with glaze', kind: 'paint', grain: false, roughness: 0.55 },
  { id: 'solid', name: 'Solid colour stain', kind: 'wood', grain: true, roughness: 0.6, note: 'Red oak only — open grain shows through' },
  { id: 'alder', name: 'Alder', kind: 'wood', grain: true, roughness: 0.6, note: 'Also available as rustic alder' },
  { id: 'alderGlaze', name: 'Alder with glaze', kind: 'wood', grain: true, roughness: 0.6 },
  { id: 'cherryGlaze', name: 'Cherry with glaze', kind: 'wood', grain: true, roughness: 0.55 },
  { id: 'redOak', name: 'Red oak', kind: 'wood', grain: true, roughness: 0.6 },
  { id: 'rwo', name: 'Rift white oak', kind: 'wood', grain: true, roughness: 0.6 },
  { id: 'rwoGlaze', name: 'Rift white oak with glaze', kind: 'wood', grain: true, roughness: 0.6 },
  { id: 'maple', name: 'Maple', kind: 'wood', grain: true, roughness: 0.55 },
  { id: 'mapleGlaze', name: 'Maple with glaze', kind: 'wood', grain: true, roughness: 0.55 },
  { id: 'gloss', name: 'High-gloss laminate (Porta)', kind: 'laminate', grain: false, roughness: 0.12 },
  { id: 'matte', name: 'Super-matte laminate (Porta)', kind: 'laminate', grain: false, roughness: 0.95 },
  { id: 'legno', name: 'Textured laminate (Legno)', kind: 'laminate', grain: true, roughness: 0.75 },
  { id: 'maestro', name: 'Textured laminate (Maestro Legno)', kind: 'laminate', grain: true, roughness: 0.75 },
  { id: 'velluto', name: 'Soft-touch laminate (Velluto)', kind: 'laminate', grain: true, roughness: 0.85 },
];
export const MATERIAL_BY_ID = new Map(MATERIALS.map((m) => [m.id, m]));

export interface Finish {
  id: string;
  name: string;
  mat: string;
  color: number;
  /** Glaze colour that settles into the profile. */
  glaze?: number;
}

const GLAZE = { black: 0x1c1712, mocha: 0x5a3f27, taupe: 0x9c8257, nickel: 0x7d7f80 };

type Glaze = keyof typeof GLAZE;
const f = (mat: string, list: ([string, number] | [string, number, Glaze])[]): Finish[] =>
  list.map(([name, color, g]) => ({
    id: `${mat}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}${g ? `-${g}` : ''}`,
    name: g ? `${name} | ${g[0].toUpperCase()}${g.slice(1)}` : name,
    mat,
    color,
    ...(g ? { glaze: GLAZE[g] } : {}),
  }));

export const FINISHES: Finish[] = [
  ...f('paint', [
    ['White', 0xf6f7f4], ['Powder', 0xf1ede5], ['Polar', 0xeceae6], ['Alabaster', 0xfcf6e6], ['Biscuit', 0xf3f0dd],
    ['Stucco', 0xefebcf], ['Dogwood', 0xe6c2ae], ['Silverplate', 0xc9c9c9], ['Greige', 0xa29082], ['Amazon', 0xaca086],
    ['Silvermist', 0xbdc8bc], ['Fjord', 0xaac4bb], ['Aqua', 0x9eb4b6], ['Denim', 0x9dbccb], ['Olympic', 0x004140],
    ['Naval', 0x034266], ['Pavestone', 0x949494], ['Pepper', 0x474747], ['Cityscape', 0x2f2f2f], ['Saguaro', 0x656a58],
    ['Biscayne', 0x667b84], ['Makena', 0xf5d091], ['Moab', 0xc2775c],
  ]),
  ...f('paintGlaze', [['White', 0xf2f1ec, 'nickel'], ['White', 0xf2f1ec, 'taupe'], ['Biscuit', 0xf1ead6, 'mocha'], ['Biscuit', 0xf1ead6, 'taupe']]),
  ...f('solid', [
    ['White', 0xf3f3f3], ['Alabaster', 0xf9f4e8], ['Greige', 0xa79c8b], ['Pepper', 0x555654], ['Black', 0x353235],
    ['Naval', 0x17526e], ['Silverplate', 0xcfd2ce], ['Pavestone', 0xa4a7a3],
  ]),
  ...f('alder', [
    ['Nordic', 0xd2b083], ['Autumn', 0xb0723d], ['Praline', 0xa36839], ['Sienna', 0xa46331],
    ['Sunbleached', 0xa8a89d], ['Twilight', 0x877866], ['Peppercorn', 0x464437], ['Brandy', 0x642e1c],
    ['French Roast', 0x482a20], ['Bistro', 0x352518], ['Espresso', 0x312416], ['Java', 0x291714],
    ['Bourbon', 0x895732], ['Spice', 0x432008], ['Folkstone', 0x2e2e20], ['Thundercloud', 0x1f221f],
  ]),
  ...f('alderGlaze', [
    ['Praline', 0xad7446, 'mocha'], ['Sienna', 0x955a33, 'black'], ['Bourbon', 0x7c4c31, 'black'],
    ['Spice', 0x532c21, 'black'], ['Folkstone', 0x49413b, 'black'], ['Thundercloud', 0x433e3d, 'black'],
  ]),
  ...f('cherryGlaze', [
    ['Sienna', 0xb16742, 'black'], ['Bourbon', 0x7a3b19, 'black'], ['Toffee', 0x47291e, 'black'],
    ['French Roast', 0x2a1e12, 'black'], ['Folkstone', 0x5e513a, 'black'], ['Thundercloud', 0x403a38, 'black'],
  ]),
  ...f('redOak', [
    ['Nordic', 0xd2b083], ['Champagne', 0xba905f], ['Natural', 0xac754d], ['Autumn', 0xb0774d],
    ['Brandy', 0x4c2613], ['Java', 0x3e2614], ['Sunbleached', 0x9d9e99], ['Twilight', 0x847c6d],
    ['Thundercloud', 0x312c20], ['Graphite', 0x302c28], ['Onyx', 0x141210], ['Folkstone', 0x393322], ['Bourbon', 0x976233],
  ]),
  ...f('rwo', [
    ['Nordic', 0xc7a47d], ['Champagne', 0xb98d5c], ['Dune', 0xab9073], ['Natural', 0xc79461],
    ['Praline', 0xb1753e], ['Bourbon', 0x895c2f], ['Bistro', 0x3b261b], ['Espresso', 0x2e291f],
    ['Sunbleached', 0xb2afa4], ['Twilight', 0x91826a], ['Folkstone', 0x5e574a], ['Thundercloud', 0x464849],
    ['Autumn', 0x9a6434], ['Java', 0x231307], ['Graphite', 0x282b28], ['Onyx', 0x141210],
  ]),
  ...f('rwoGlaze', [['Bourbon', 0x8e6440, 'black'], ['Folkstone', 0x5f4b3b, 'black'], ['Thundercloud', 0x4e473b, 'black']]),
  ...f('maple', [
    ['Natural', 0xe1c593], ['Nordic', 0xf1dbae], ['Autumn', 0xbe8453], ['Java', 0x1f0b08], ['Praline', 0xaa7953], ['Spice', 0x472815],
  ]),
  ...f('mapleGlaze', [['Autumn', 0xb17647, 'black'], ['Praline', 0xb67f4d, 'mocha'], ['Spice', 0x583119, 'black']]),
  ...f('gloss', [['Bianco Gloss', 0xf3f3f3], ['Argento Gloss', 0xd2d0cc], ['Moccacino Gloss', 0xa6a2a1], ['Grigio Gloss', 0x505050]]),
  ...f('matte', [
    ['Bianco Matte', 0xf7f7f7], ['Argento Matte', 0xd2d0cc], ['Moccacino Matte', 0xa6a2a1], ['Grigio Matte', 0x505050], ['Nero Matte', 0x221f23],
  ]),
  ...f('legno', [
    ['Glasgow', 0xcfbca5], ['Weathered', 0x99978c], ['Hadley', 0x775e44], ['Isola', 0xb7a083],
    ['Caldera', 0x736b64], ['Terrino', 0x7a695d], ['Grain', 0xc6a77b], ['Roanoke', 0xa68a68],
    ['Artica', 0xd1c4b2], ['Aspen', 0xbdb2a1], ['Barnside', 0x6e6b61], ['Driftwood', 0xb5ac9a],
    ['Prairie', 0x97775f], ['Snowdrift', 0xebeae4], ['Dunmor', 0x433f3e], ['Frostline', 0xebdece],
    ['Corvo', 0x212121], ['Beach', 0xe4dac6], ['Raven', 0x2a2a2a], ['Concrete', 0x87857f],
    ['Coastal', 0xab9c88], ['Ash', 0x5d5452], ['Carbon', 0x231f1e], ['Pearl', 0xdddad2],
  ]),
  ...f('maestro', [
    ['Luce', 0xcebdaa], ['Olmo', 0xc69c6d], ['Rialto', 0x573512], ['Chiaro', 0xa58357],
    ['Fumato', 0x816e55], ['Marrone', 0x463c32], ['Elegante', 0x161915],
  ]),
  ...f('velluto', [['Grano', 0xcea16a], ['Noce', 0x563d23]]),
];
export const FINISH_BY_ID = new Map(FINISHES.map((x) => [x.id, x]));

/** Finish ids from before the Bellmont catalog was added. */
export const LEGACY_FINISH: Record<string, string> = {
  oak: 'rwo-natural',
  fir: 'alder-autumn',
  walnut: 'velluto-noce',
  white: 'paint-white',
  sage: 'paint-silvermist',
  navy: 'paint-naval',
  charcoal: 'paint-cityscape',
};

export const finishById = (id: string) => FINISH_BY_ID.get(LEGACY_FINISH[id] ?? id) ?? FINISH_BY_ID.get('rwo-natural')!;
export const materialOf = (fin: Finish) => MATERIAL_BY_ID.get(fin.mat)!;

/** Laminates are flat sheet goods: they only come on slab fronts. */
export const compatible = (style: DoorStyle, fin: Finish) => style.profile === 'slab' || materialOf(fin).kind !== 'laminate';

// ------------------------------------------------------------------ hardware (not from Bellmont's catalog)

export type PullStyle = 'bar' | 'edge' | 'knob' | 'cup' | 'push';
export const PULLS: { id: PullStyle; name: string; blurb: string }[] = [
  { id: 'bar', name: 'Bar pulls', blurb: 'Bar pulls on every door and drawer' },
  { id: 'edge', name: 'Edge pulls', blurb: 'Low-profile tab pulls on the top edge of drawers and the opening edge of doors' },
  { id: 'knob', name: 'Knobs', blurb: 'Round knobs throughout' },
  { id: 'cup', name: 'Cup pulls + knobs', blurb: 'Cup (bin) pulls on drawers, knobs on doors' },
  { id: 'push', name: 'Push-to-open', blurb: 'No hardware — touch-latch doors and drawers (e.g. Blum Tip-On / Servo-Drive)' },
];

export const HW_FINISHES = [
  { id: 'black', name: 'Matte black', color: 0x1f1d1b, rough: 0.5, metal: 0.6 },
  { id: 'bronze', name: 'Oil-rubbed bronze', color: 0x3a2a1f, rough: 0.45, metal: 0.75 },
  { id: 'nickel', name: 'Brushed nickel', color: 0xb8b5ad, rough: 0.35, metal: 0.9 },
  { id: 'steel', name: 'Stainless', color: 0xd2d4d6, rough: 0.25, metal: 0.95 },
  { id: 'brass', name: 'Satin brass', color: 0xc9a45c, rough: 0.35, metal: 0.9 },
] as const;

export type DrawerBox = 'wood' | 'metal';
export const DRAWER_BOXES: { id: DrawerBox; name: string; blurb: string }[] = [
  { id: 'wood', name: 'Wood', blurb: 'Wood drawer boxes and roll-outs' },
  { id: 'metal', name: 'Metal (LEGRA)', blurb: 'Slim metal-sided drawer boxes and roll-outs' },
];

export interface CabinetStyle {
  door: string;
  finish: string;
  pull: PullStyle;
  hw: string;
  box: DrawerBox;
}

export const DEFAULT_STYLE: CabinetStyle = { door: 'verona', finish: 'rwo-natural', pull: 'bar', hw: 'black', box: 'wood' };

/** The style the cabinets are currently built with. */
export const STYLE: CabinetStyle = { ...DEFAULT_STYLE };

export const doorStyle = () => DOOR_BY_ID.get(STYLE.door) ?? DOOR_BY_ID.get(DEFAULT_STYLE.door)!;

/** One-line description of the current specification. */
export function styleSummary(s: CabinetStyle = STYLE) {
  const d = DOOR_BY_ID.get(s.door) ?? DOOR_BY_ID.get(DEFAULT_STYLE.door)!;
  const fin = finishById(s.finish);
  const hw = HW_FINISHES.find((h) => h.id === s.hw) ?? HW_FINISHES[0];
  const pull = PULLS.find((p) => p.id === s.pull) ?? PULLS[0];
  return `${d.name} (${PROFILE_LABEL[d.profile].toLowerCase()}) · ${materialOf(fin).name} ${fin.name} · ${pull.id === 'push' ? pull.name : `${pull.name}, ${hw.name.toLowerCase()}`} · ${s.box === 'metal' ? 'metal' : 'wood'} drawer boxes`;
}
