import type { BayKind, BaySpec, BayTag } from './types';

type H = number | 'rest';

export type RowSpec =
  | { t: 'drawer'; h: H; pegs?: boolean }
  | { t: 'false'; h: H }
  | { t: 'tipout'; h: H }
  | { t: 'doors'; h: H; shelves?: number; rollouts?: number; trays?: boolean; undersink?: boolean; lift?: boolean; mixer?: boolean }
  | { t: 'open'; h: H; shelves: number }
  | { t: 'waste'; h: H }
  | { t: 'pullout'; h: H; levels: number }
  | { t: 'dw'; h: H }
  | { t: 'range'; h: H }
  /** Blind corner: the box runs into the dead corner; the opening is the bay width. */
  | { t: 'corner'; h: H; mode: 'door' | 'susan' | 'magic' | 'halfmoon' | 'optimizer' }
  | { t: 'table'; h: H; shelf: boolean };

export interface CabConfig {
  id: string;
  name: string;
  blurb: string;
  /** The Bellmont accessory this layout uses, when it is one. */
  acc?: string;
  kinds: BayKind[];
  minW?: number;
  maxW?: number;
  /** Minimum front-band height (inches) for the config to make sense. */
  minH?: number;
  /** Bay must carry this tag (sink / dw / range). Configs without a tag are refused by sink & range bays. */
  tag?: BayTag;
  rows: RowSpec[]; // top to bottom
}

const BASE: BayKind[] = ['base', 'island'];

export const CONFIGS: CabConfig[] = [
  // ---------------- Base / island ----------------
  {
    id: 'b-3dr', name: '3 Drawers', blurb: 'Shallow top drawer over two deep drawers — the drawn layout for K1–K4 and K9.',
    kinds: BASE, rows: [{ t: 'drawer', h: 6 }, { t: 'drawer', h: 12 }, { t: 'drawer', h: 'rest' }],
  },
  {
    id: 'b-4dr', name: '4 Drawers', blurb: 'Two shallow + two medium drawers. Great for utensils, linens and wraps.',
    kinds: BASE, minW: 12, rows: [{ t: 'drawer', h: 6 }, { t: 'drawer', h: 6 }, { t: 'drawer', h: 9 }, { t: 'drawer', h: 'rest' }],
  },
  {
    id: 'b-2dr', name: '2 Deep Drawers', blurb: 'Two tall drawers for pots, pans, dishes and small appliances.',
    kinds: BASE, minW: 15, rows: [{ t: 'drawer', h: 15 }, { t: 'drawer', h: 'rest' }],
  },
  {
    id: 'b-peg', name: 'Drawer + Peg Drawer', blurb: 'Shallow drawer over a deep drawer with a drilled board and movable pegs that hold stacks of plates and bowls.',
    acc: 'Pegboard Dish Storage', kinds: BASE, minW: 18, rows: [{ t: 'drawer', h: 6 }, { t: 'drawer', h: 'rest', pegs: true }],
  },
  {
    id: 'b-dr-door', name: 'Drawer + Door', blurb: 'Standard base: one drawer over door(s) with an adjustable shelf.',
    kinds: BASE, rows: [{ t: 'drawer', h: 6 }, { t: 'doors', h: 'rest', shelves: 1 }],
  },
  {
    id: 'b-dr-door-ro', name: 'Drawer + Door w/ Roll-Out Drawers', blurb: 'Drawer over door(s) hiding two full-extension roll-out drawers.',
    acc: 'Roll-Out Drawers', kinds: BASE, minW: 15, rows: [{ t: 'drawer', h: 6 }, { t: 'doors', h: 'rest', rollouts: 2 }],
  },
  {
    id: 'b-door', name: 'Full-height Door', blurb: 'Door(s) with one adjustable shelf. Drawn for K11.',
    kinds: BASE, rows: [{ t: 'doors', h: 'rest', shelves: 1 }],
  },
  {
    id: 'b-door-ro', name: 'Door w/ Roll-Out Drawers', blurb: 'Full-height door(s) with three full-extension roll-out drawers.',
    acc: 'Roll-Out Drawers', kinds: BASE, minW: 15, rows: [{ t: 'doors', h: 'rest', rollouts: 3 }],
  },
  {
    id: 'b-trays', name: 'Drawer + Wood Tray Dividers', blurb: 'Vertical slots for sheet pans, cutting boards and platters.',
    acc: 'Base Cookie Sheet Organizer', kinds: BASE, maxW: 24, rows: [{ t: 'drawer', h: 6 }, { t: 'doors', h: 'rest', trays: true }],
  },
  {
    id: 'b-waste', name: 'Drawer + Waste & Recycle Pull-Out', blurb: 'Drawer over a pull-out frame for trash, recycling and compost bins. Servo-Drive makes it hands-free.',
    acc: 'Waste & Recycle Pull-Out', kinds: BASE, minW: 15, maxW: 24, rows: [{ t: 'drawer', h: 6 }, { t: 'waste', h: 'rest' }],
  },
  {
    id: 'b-waste-full', name: 'Waste & Recycle Pull-Out', blurb: 'Tall bins on a full-height pull-out. Servo-Drive makes it hands-free.',
    acc: 'Waste & Recycle Pull-Out', kinds: BASE, minW: 15, maxW: 24, rows: [{ t: 'waste', h: 'rest' }],
  },
  {
    id: 'b-pullout', name: 'Base Pull-Out', blurb: 'Narrow full-height pull-out with three railed shelves for spices, oils and utensils.',
    acc: 'Base Pull-Out', kinds: BASE, minW: 6, maxW: 15, rows: [{ t: 'pullout', h: 'rest', levels: 3 }],
  },
  {
    id: 'b-mixer', name: 'Base Pop-Up Mixer', blurb: 'Behind the door(s), a platform swings out and up to counter height with the stand mixer on it.',
    acc: 'Base Pop-Up Mixer', kinds: BASE, minW: 15, rows: [{ t: 'doors', h: 'rest', mixer: true }],
  },
  {
    id: 'b-open', name: 'Open Shelving', blurb: 'No doors — one shelf for baskets, cookbooks or display.',
    kinds: BASE, rows: [{ t: 'open', h: 'rest', shelves: 1 }],
  },
  // ---------------- Sink base ----------------
  {
    id: 's-false-doors', name: 'False Front + Doors', blurb: 'As drawn for K10: fixed false front, doors below.',
    kinds: BASE, tag: 'sink', rows: [{ t: 'false', h: 6 }, { t: 'doors', h: 'rest', undersink: true }],
  },
  {
    id: 's-tip-doors', name: 'Tip-out Tray + Doors', blurb: 'Tilting front tray for sponges and brushes.',
    kinds: BASE, tag: 'sink', rows: [{ t: 'tipout', h: 6 }, { t: 'doors', h: 'rest', undersink: true }],
  },
  {
    id: 's-tip-ro', name: 'Tip-out + Under-sink Pull-Out', blurb: 'Tip-out tray plus a pull-out in front of the plumbing for cleaning supplies.',
    acc: 'Lavido Pull-Out', kinds: BASE, tag: 'sink', rows: [{ t: 'tipout', h: 6 }, { t: 'doors', h: 'rest', undersink: true, rollouts: 1 }],
  },
  // ---------------- Blind corner (bays tagged 'corner') ----------------
  {
    id: 'c-door', name: 'Blind Corner · Door + Shelf', blurb: 'The box runs into the dead corner behind the door. Cheapest, but the back is a reach.',
    kinds: ['base'], tag: 'corner', rows: [{ t: 'corner', h: 'rest', mode: 'door' }],
  },
  {
    id: 'c-susan', name: 'Blind Corner · Corner Susan', blurb: 'Two rotating tiers set into the corner — spin them to bring the back to the door.',
    acc: 'Base Square Corner Susan Organizer', kinds: ['base'], tag: 'corner', rows: [{ t: 'corner', h: 'rest', mode: 'susan' }],
  },
  {
    id: 'c-magic', name: 'Blind Corner · Magic Corner', blurb: 'Front baskets swing out with the door, then the corner baskets slide out of the dead space.',
    acc: 'Base Magic Corner', kinds: ['base'], tag: 'corner', rows: [{ t: 'corner', h: 'rest', mode: 'magic' }],
  },
  {
    id: 'c-halfmoon', name: 'Blind Corner · Pivot Trays', blurb: 'Two D-shaped chrome trays on a pivot post: they swing out through the door and slide forward.',
    acc: 'Blind Corner Pivot Trays', kinds: ['base'], tag: 'corner', rows: [{ t: 'corner', h: 'rest', mode: 'halfmoon' }],
  },
  {
    id: 'c-optimizer', name: 'Blind Corner · Rev-A-Shelf Optimizer', blurb: 'Behind the door, the front baskets pull out and pivot aside, then the rear baskets glide over from the corner. An aftermarket insert — not in Bellmont’s accessory list.',
    kinds: ['base'], tag: 'corner', rows: [{ t: 'corner', h: 'rest', mode: 'optimizer' }],
  },
  // ---------------- Open prep island (OFOI) ----------------
  {
    id: 'tbl-open', name: 'Open Table', blurb: 'As planned: an open prep table on legs — no cabinets.',
    kinds: ['table'], rows: [{ t: 'table', h: 'rest', shelf: false }],
  },
  {
    id: 'tbl-shelf', name: 'Open Table + Lower Shelf', blurb: 'Same open table with a slatted shelf below for bowls, baskets and cookware.',
    kinds: ['table'], rows: [{ t: 'table', h: 'rest', shelf: true }],
  },
  // ---------------- Appliances ----------------
  {
    id: 'dw', name: 'Dishwasher · F&P DishDrawer', blurb: 'Fisher & Paykel double DishDrawer: two independent stainless drawers, each with its own basket.',
    kinds: BASE, tag: 'dw', minW: 24, maxW: 24, rows: [{ t: 'dw', h: 'rest' }],
  },
  {
    id: 'range', name: 'Induction Range', blurb: '30″ freestanding induction range with a storage drawer.',
    kinds: BASE, tag: 'range', rows: [{ t: 'range', h: 'rest' }],
  },
  // ---------------- Tall pantry ----------------
  {
    id: 't-doors-ro', name: 'Doors w/ Roll-Out Pantry', blurb: 'As drawn for K5: shelves up top, adjustable roll-out drawers behind the lower doors.',
    acc: 'Adjustable Roll-Out Pantry', kinds: ['tall'], rows: [{ t: 'doors', h: 'rest', shelves: 2 }, { t: 'doors', h: 30, rollouts: 3 }],
  },
  {
    id: 't-doors', name: 'Doors w/ Shelves', blurb: 'Upper and lower doors with fixed shelves.',
    kinds: ['tall'], rows: [{ t: 'doors', h: 'rest', shelves: 3 }, { t: 'doors', h: 30, shelves: 1 }],
  },
  {
    id: 't-drawers', name: 'Upper Doors + 3 Drawers', blurb: 'Pantry shelves over a stack of deep drawers.',
    kinds: ['tall'], rows: [{ t: 'doors', h: 'rest', shelves: 2 }, { t: 'drawer', h: 6 }, { t: 'drawer', h: 12 }, { t: 'drawer', h: 12 }],
  },
  {
    id: 't-full', name: 'Full-height Doors', blurb: 'One pair of tall doors, five shelves.',
    kinds: ['tall'], rows: [{ t: 'doors', h: 'rest', shelves: 5 }],
  },
  {
    id: 't-pullout', name: 'Tall Pull-Out', blurb: 'Full-height pantry pull-out with six railed shelves — a pair side by side in an opening over 24″.',
    acc: 'Tall Pull-Out', kinds: ['tall'], rows: [{ t: 'pullout', h: 'rest', levels: 6 }],
  },
  {
    id: 't-appliance', name: 'Appliance Pantry', blurb: 'Upper shelf plus two tall roll-outs for mixers and cookers.',
    kinds: ['tall'], rows: [{ t: 'doors', h: 'rest', shelves: 1 }, { t: 'doors', h: 34, rollouts: 2 }],
  },
  // ---------------- Wall (over fridge) ----------------
  {
    id: 'w-doors', name: 'Doors', blurb: 'Swing doors — the drawn layout for K6.',
    kinds: ['wall'], rows: [{ t: 'doors', h: 'rest', shelves: 0 }],
  },
  {
    id: 'w-lift', name: 'Lift-up Door', blurb: 'Single door that lifts up and stays open.',
    kinds: ['wall'], rows: [{ t: 'doors', h: 'rest', shelves: 0, lift: true }],
  },
  {
    id: 'w-trays', name: 'Doors w/ Tray Dividers', blurb: 'Vertical slots — the classic spot for platters and sheet pans.',
    kinds: ['wall'], minH: 15, rows: [{ t: 'doors', h: 'rest', trays: true }],
  },
  {
    id: 'w-open', name: 'Open Cubby', blurb: 'No doors.',
    kinds: ['wall'], rows: [{ t: 'open', h: 'rest', shelves: 0 }],
  },
  // ---------------- Fixed open shelving ----------------
  { id: 'open-fixed', name: 'Open Shelves', blurb: 'Fixed by the drawings.', kinds: ['shelf'], rows: [] },
  // ---------------- Countertop surfaces ----------------
  { id: 'counter-top', name: 'Countertop', blurb: 'Quartz work surface — set appliances out on it.', kinds: ['counter'], rows: [] },
];

export const CONFIG_BY_ID = new Map(CONFIGS.map((c) => [c.id, c]));

export const bayWidth = (b: BaySpec) => b.end - b.start;

export function bandHeight(b: BaySpec) {
  if (b.kind === 'table') return 36;
  const top = b.top ?? (b.kind === 'tall' ? 84 : 34.5);
  const bottom = b.bottom ?? (b.kind === 'wall' ? 72 : 4.5);
  return top - bottom;
}

export function configsFor(b: BaySpec): CabConfig[] {
  const w = bayWidth(b);
  const tags = b.tags ?? [];
  return CONFIGS.filter((c) => {
    if (!c.kinds.includes(b.kind)) return false;
    if (c.minH && bandHeight(b) < c.minH) return false;
    if (c.minW && w < c.minW) return false;
    if (c.maxW && w > c.maxW) return false;
    if (tags.includes('range')) return c.tag === 'range';
    if (tags.includes('sink')) return c.tag === 'sink';
    if (c.tag === 'range' || c.tag === 'sink') return false;
    if (c.tag === 'dw' && !tags.includes('dw')) return false;
    if (c.tag === 'corner' && !tags.includes('corner')) return false;
    return true;
  }).sort((a, b) => Number(!!b.tag) - Number(!!a.tag)); // appliance / corner options first
}
