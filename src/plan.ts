/**
 * Geometry of LIVING 00 (main house, west wing) taken from the construction set:
 *   A2.1 Floor Plan - House (1/4" = 1'-0")  and  A7.1 Interior Elevations 1, 2, 4 (1/2" = 1'-0").
 * All values in plan inches (see units.ts for the axes). Interior faces of finished walls.
 *
 * Orientation: the names in this code (wall ids, K.north/K.west/K.south, "north run"...) are plan-relative
 * and do NOT match the real compass. The wall called 'south' here is the house's EAST wall, so the plan is
 * rotated a quarter turn: code south = real east, code east = real north, code north = real west,
 * code west = real south. User-facing labels use the real directions.
 */
import type { BaySpec } from './cabinets/types';

export const ROOM = { x0: 0, x1: 342, y0: 0, y1: 183 }; // 28'-6" x 15'-3" interior

export const EXT_WALL = 6;
export const INT_WALL = 6;

export interface Opening {
  a: number; // along-wall start
  b: number; // along-wall end
  z0: number;
  z1: number;
  kind: 'window' | 'door' | 'passage';
  id: string;
  /** Window: vertical mullion positions (along-wall) and transom heights. */
  mullions?: number[];
  transoms?: number[];
  /** Door: 'glass' full-lite or 'solid'. Which jamb the hinges are on (along-wall start or end). */
  door?: 'glass' | 'solid';
}

export interface WallSpec {
  id: string;
  /** 'x': runs along X at constant Y. 'y': runs along Y at constant X. */
  axis: 'x' | 'y';
  at: number; // interior face coordinate
  dir: 1 | -1; // thickness grows toward at + dir*t
  t: number;
  from: number;
  to: number;
  height: number;
  openings: Opening[];
}

// Window schedule (A2.1): 0a 3'-0"x3'-6" sill 3'-6" (over sink). 0c/0f/0i/0l: 3'-0" wide stacks of
// awning (sill 1'-6", 2'-0" tall) + fixed (sill 3'-6", 3'-6" tall) + clerestory (sill 8'-0", 2'-0" tall).
// Centers from the dimension string 5'-7" / 7'-2" / 3'-0" / 5'-2" / 3'-0" / 5'-7".
const stack = (a: number, id: string): Opening[] => [
  { id: `${id}-main`, kind: 'window', a, b: a + 72, z0: 18, z1: 84, mullions: [a + 36], transoms: [42] },
  { id: `${id}-clere`, kind: 'window', a, b: a + 72, z0: 96, z1: 120, mullions: [a + 36] },
];

export const WALLS: WallSpec[] = [
  {
    id: 'south', axis: 'x', at: 0, dir: -1, t: EXT_WALL, from: -EXT_WALL, to: 342 + EXT_WALL, height: 160,
    openings: [
      { id: '0a', kind: 'window', a: 43, b: 79, z0: 42, z1: 84 },
      ...stack(129, '0c-0f'),
      ...stack(227, '0i-0l'),
    ],
  },
  {
    id: 'west', axis: 'y', at: 0, dir: -1, t: EXT_WALL, from: -EXT_WALL, to: 189, height: 160,
    openings: [{ id: '001', kind: 'door', a: 115.5, b: 151.5, z0: 0, z1: 84, door: 'glass' }],
  },
  {
    id: 'east', axis: 'y', at: 342, dir: 1, t: EXT_WALL, from: -EXT_WALL, to: 189, height: 160,
    openings: [{ id: '000', kind: 'door', a: 91, b: 127, z0: 0, z1: 80, door: 'solid' }],
  },
  {
    // Partition shared with BEDROOM 03 / STORAGE 01, with the 36"x90" drywall-wrapped opening to the hall.
    id: 'north', axis: 'x', at: 183, dir: 1, t: INT_WALL, from: 0, to: 342, height: 160,
    openings: [{ id: 'hall', kind: 'passage', a: 198, b: 234, z0: 0, z1: 90 }],
  },
  // Small vestibule beyond the opening (doors 030 bedroom, 010 storage, 020 bath - kept closed).
  {
    id: 'vest-w', axis: 'y', at: 193, dir: -1, t: INT_WALL, from: 189, to: 238, height: 160,
    openings: [{ id: '030', kind: 'door', a: 192, b: 228, z0: 0, z1: 80, door: 'solid' }],
  },
  {
    id: 'vest-e', axis: 'y', at: 237.5, dir: 1, t: INT_WALL, from: 189, to: 238, height: 160,
    openings: [{ id: '010', kind: 'door', a: 192, b: 228, z0: 0, z1: 80, door: 'solid' }],
  },
  {
    id: 'vest-n', axis: 'x', at: 232, dir: 1, t: INT_WALL, from: 187, to: 243.5, height: 160,
    openings: [{ id: '020', kind: 'door', a: 197.25, b: 233.25, z0: 0, z1: 80, door: 'solid' }],
  },
];

/** Kitchen features fixed by the drawings (inches). */
const K_SOUTH_END = 116.75;

export const K = {
  counterTop: 36,
  counterThk: 1.25,
  toe: 4.5,
  baseTop: 34.5,
  tallTop: 84,
  soffitZ: 90,
  // North run (faces south), back at the partition.
  north: { back: 183, front: 157, stubX0: 131, stubX1: 135 },
  // West run (faces east), back at the exterior wall.
  west: { back: 0, front: 25.5, end: 111.625 },
  // South run (faces north).
  // Ends 2" short of the drawn 118¾": K9 is 13" instead of 15", to give the trash can more room.
  south: { back: 0, front: 25.5, end: K_SOUTH_END },
  range: { y0: 53.875, y1: 83.875 },
  fridge: { x0: 33.5, x1: 69.5 }, // the niche between K5's panel and K3's
  // Fisher & Paykel RF178WRNJX1 (18.2 cu ft Series 7, bottom freezer with ice maker; ships right-hinged, converted to left with the included kit), centred in
  // the niche. Installation guide 432958C: 31 1/8" wide; cabinet 65 11/16" tall (67 15/16" to the top of the
  // housing on it) and 24 7/16" deep; 27 13/16" deep overall with the doors; 1 3/16" clearance behind.
  refrigerator: { w: 31.125, h: 65.6875, hHousing: 67.9375, d: 24.4375, dOverall: 27.8125, rear: 1.1875 },
  // Elkay Crosstown ECTRUAQ31169TWC: 18-gauge stainless undermount workstation sink, two equal bowls with the
  // low Aqua Divide between them (spec sheet ECTRUA31169TFCW, the same sink with a faucet). 31 1/2" x 18 1/2"
  // x 9" outside, for a 36" minimum base; the opening (and the counter cutout) is 30" x 17". Each bowl is
  // 14 5/16" wide and 16" front to back below a 1/2" workstation ledge along the front and back. The divider is
  // 1 3/8" wide and stands about 5" off the floor, 4" below the rim. Drains (3 1/2") are 15 1/2" apart, at the
  // back of each bowl. Centred on K10 and window 0a.
  sink: { x0: 46, x1: 76, y0: 3.5, y1: 20.5, depth: 9, bowl: 14.3125, ledge: 0.5, ledgeDrop: 1, divide: 5, drainDx: 7.75, drainY: 9 },
  island: { x0: 72.4, x1: 97, y0: 65.75, y1: 115.75 },
  // simplehuman CW1830 dual-compartment step can, its back against K9's end panel and its pedal facing along
  // the wall toward window 0c-0f. Owner's size: 19½" wide x 10" deep x 26" tall (retail listings give 12 13/16"
  // deep). With K9 narrowed, the end panel is at 116¾", so the can (back at 117", hinge touching the panel)
  // leaves 2" before the window opening (129"). Its side stands 2¼" off the wall to clear the window stool
  // (2" proud of the wall at 18"). Back at X = x0, front (pedal side) at x0 + d; it spans Y = y0 .. y0 + w.
  trash: { x0: K_SOUTH_END + 0.25, y0: 2.25, w: 19.5, d: 10, h: 26 },
  // Supreme Novo 18 wood stove on its log-storage podium (18NVPD-01), from the owner's manual (NV200, June 2025):
  // 23 5/8" wide, 19 7/8" deep (22 1/4" with the parts on its back), 23 1/8" tall on a 16" podium (39 1/8"
  // overall); 6" flue collar on top, centred side to side and 10 3/16" back from the front. Centred on the
  // hearth's width (EQ on A2.1), its back 6" off the wall: the listed clearance to a combustible wall with a
  // double-wall connector (single-wall needs 11 1/2", and 18" to the stub at its side, which is only 15 3/16").
  stove: { x: 162, back: 177, w: 23.625, d: 19.875, h: 23.125, podium: 16, flueFromFront: 10.1875, rear: 2.375 },
  // Flush noncombustible hearth, 4'-6" x 2'-10" as drawn. The Novo needs floor protection 16" in front (USA),
  // so with the stove placed as above it is about 8" short at the front.
  hearth: { x0: 135, x1: 189, y0: 149, y1: 183 },
};

const N = K.north.back;

export const BAYS: BaySpec[] = [
  // ---- North run (A7.1 elev. 2): 2" filler + 3/4" panel, K5 30" tall, 3/4", REF 36" (K6 above), 3/4", K3 30", K4 30", 3/4"
  {
    id: 'K5', label: 'K5 · Tall pantry', kind: 'tall', facing: 'S', start: 2.75, end: 32.75, back: N, depth: 24,
    top: K.tallTop, defaultConfig: 't-doors-ro', note: 'Drawn: doors with roll-outs behind',
  },
  {
    id: 'K6', label: 'K6 · Over-fridge', kind: 'wall', facing: 'S', start: 33.5, end: 69.5, back: N, depth: 24,
    bottom: 72, top: 84, toe: 0, defaultConfig: 'w-doors',
  },
  { id: 'K3', label: 'K3 · Base', kind: 'base', facing: 'S', start: 70.25, end: 100.25, back: N, depth: 24, defaultConfig: 'b-3dr' },
  { id: 'K4', label: 'K4 · Base', kind: 'base', facing: 'S', start: 100.25, end: 130.25, back: N, depth: 24, defaultConfig: 'b-3dr' },

  // ---- West run (A7.1 elev. 1): corner 2'-0", 2 7/8" filler, K1 2'-3", range 2'-6", K2 2'-3", 3/4"
  { id: 'K1', label: 'K1 · Base (left of range)', kind: 'base', facing: 'E', start: 26.875, end: 53.875, back: 0, depth: 24, defaultConfig: 'b-3dr' },
  {
    id: 'RANGE', label: '30″ Induction range', kind: 'base', facing: 'E', start: K.range.y0, end: K.range.y1, back: 0, depth: 24,
    tags: ['range'], defaultConfig: 'range',
  },
  { id: 'K2', label: 'K2 · Base (right of range)', kind: 'base', facing: 'E', start: 83.875, end: 110.875, back: 0, depth: 24, defaultConfig: 'b-3dr' },

  // ---- South run (A7.1 elev. 4): corner 2'-1", K11 1'-6", K10 3'-0" (sink, centered on 0a), DW 2'-0", K9 1'-3", 3/4"
  // K11 sits beside the dead corner (X 0–25 behind the west run). Corner layouts extend its box into that space.
  {
    id: 'K11', label: 'K11 · Base (beside blind corner)', kind: 'base', facing: 'N', start: 25, end: 43, back: 0, depth: 24, hinge: 'right',
    tags: ['corner'], blind: 25, defaultConfig: 'b-door',
  },
  { id: 'K10', label: 'K10 · Sink base', kind: 'base', facing: 'N', start: 43, end: 79, back: 0, depth: 24, tags: ['sink'], defaultConfig: 's-false-doors' },
  { id: 'DW', label: 'Dishwasher · F&P double DishDrawer', kind: 'base', facing: 'N', start: 79, end: 103, back: 0, depth: 24, tags: ['dw'], defaultConfig: 'dw' },
  // Drawn 15"; narrowed to 13" so the trash can past it has more room (see K.south.end).
  { id: 'K9', label: 'K9 · Base', kind: 'base', facing: 'N', start: 103, end: 116, back: 0, depth: 24, defaultConfig: 'b-3dr' },

  // ---- Kitchen prep island: OFOI (owner furnished) and open underneath — a prep table, no cabinets
  {
    id: 'ISL', label: 'Prep island (OFOI)', kind: 'table', facing: 'W', start: K.island.y0, end: K.island.y1, back: K.island.x1,
    depth: K.island.x1 - K.island.x0, defaultConfig: 'tbl-open', note: 'Owner furnished on the plans; open underneath',
  },

  // ---- Open shelving
  {
    id: 'OS-N', label: 'Open shelves · 14″ fir (west niche)', kind: 'shelf', facing: 'S', start: 70.25, end: 131, back: N, depth: 14,
    defaultConfig: 'open-fixed', underLight: true, shelfLevels: [{ z: 54, clear: 10.5 }, { z: 66, clear: 10.5 }, { z: 78, clear: 11.5 }],
  },
  {
    id: 'OS-W1', label: 'Open shelves · 12″ (range wall, left)', kind: 'shelf', facing: 'E', start: 0, end: 48, back: 0, depth: 12,
    defaultConfig: 'open-fixed', underLight: true, shelfLevels: [{ z: 54, clear: 10.5 }, { z: 66, clear: 18 }],
  },
  {
    id: 'OS-W2', label: 'Open shelves · 12″ (range wall, right)', kind: 'shelf', facing: 'E', start: 89, end: 111, back: 0, depth: 12,
    defaultConfig: 'open-fixed', underLight: true, shelfLevels: [{ z: 54, clear: 10.5 }, { z: 66, clear: 18 }],
  },
  {
    id: 'OS-S', label: 'Open shelves · 8″ (east wall)', kind: 'shelf', facing: 'N', start: 91.75, end: 115.75, back: 0, depth: 8,
    defaultConfig: 'open-fixed', underLight: true, shelfLevels: [{ z: 54, clear: 10.5 }, { z: 66, clear: 18 }],
  },
];

// ---- Countertops: every clear stretch of quartz you can set appliances out on. Clear height runs up to the
// underside of the open shelf above (1½" boards at 54"), or 30" where nothing is overhead. The 3"–6" strips
// either side of the sink under window 0a (sill 42") are left out.
const UNDER_SHELF = 54 - 1.5 - K.counterTop; // 16½"
BAYS.push(
  {
    id: 'CT-N', label: 'Countertop · west (over K3/K4)', kind: 'counter', facing: 'S', start: 70.25, end: 131, back: N,
    depth: N - K.north.front, defaultConfig: 'counter-top', counterClear: UNDER_SHELF, note: 'Under the 14″ fir shelves',
  },
  {
    id: 'CT-W1', label: 'Countertop · corner, left of range', kind: 'counter', facing: 'E', start: 0, end: K.range.y0, back: 0,
    depth: K.west.front, defaultConfig: 'counter-top', counterClear: UNDER_SHELF, note: 'Under the 12″ shelves',
  },
  {
    id: 'CT-W2', label: 'Countertop · right of range', kind: 'counter', facing: 'E', start: K.range.y1, end: K.west.end, back: 0,
    depth: K.west.front, defaultConfig: 'counter-top', counterClear: UNDER_SHELF, note: 'Under the 12″ shelves',
  },
  {
    id: 'CT-S1', label: 'Countertop · left of sink (over K11)', kind: 'counter', facing: 'N', start: K.west.front, end: 43, back: 0,
    depth: K.south.front, defaultConfig: 'counter-top', note: 'Nothing overhead',
  },
  {
    id: 'CT-S2', label: 'Countertop · right of sink (over DW)', kind: 'counter', facing: 'N', start: 79, end: 91.75, back: 0,
    depth: K.south.front, defaultConfig: 'counter-top', note: 'Nothing overhead',
  },
  {
    id: 'CT-S3', label: 'Countertop · end of east run (over K9)', kind: 'counter', facing: 'N', start: 91.75, end: K.south.end, back: 0,
    depth: K.south.front, defaultConfig: 'counter-top', counterClear: UNDER_SHELF, note: 'Under the 8″ shelves',
  },
);

/** Left edge of the refrigerator, centred in its niche. */
export const FRIDGE_X0 = K.fridge.x0 + (K.fridge.x1 - K.fridge.x0 - K.refrigerator.w) / 2;

/** Static collision footprints (plan inches): [x0, y0, x1, y1]. Walls are generated separately. */
export const SOLIDS: [number, number, number, number][] = [
  [0, 157, 135, 183], // north run + stub
  [FRIDGE_X0, N - K.refrigerator.rear - K.refrigerator.dOverall, FRIDGE_X0 + K.refrigerator.w, 157], // fridge doors, proud of the run
  [0, 0, 25.5, 111.625], // west run
  [0, 0, K.south.end, 25.5], // south run
  [K.trash.x0, 0, K.trash.x0 + K.trash.d + 1.5, K.trash.y0 + K.trash.w], // trash can (with its pedal)
  [72.4, 65.75, 97, 115.75], // island
  [K.stove.x - K.stove.w / 2, K.stove.back - K.stove.d, K.stove.x + K.stove.w / 2, K.stove.back + K.stove.rear], // wood stove
  [139, 37, 193, 91], // dining table + chairs (approx.)
  [224, 0, 336, 41.5], // sectional
  [296, 41.5, 329, 65], // chaise
  [205, 84, 232, 110], // armchair
  [246, 56, 282, 92], // coffee table
  [212, 6, 230, 23], // side table
];

export const SPAWNS: { id: string; label: string; x: number; y: number; yaw: number }[] = [
  { id: 'start', label: 'Living room (overview)', x: 175, y: 120, yaw: 2.15 },
  { id: 'sink', label: 'Sink', x: 61, y: 52, yaw: Math.PI },
  { id: 'range', label: 'Range', x: 50, y: 69, yaw: Math.PI / 2 },
  { id: 'fridge', label: 'Fridge & pantry', x: 40, y: 128, yaw: 0 },
  { id: 'island', label: 'Island', x: 52, y: 92, yaw: -Math.PI / 2 },
  { id: 'dining', label: 'Dining table', x: 166, y: 115, yaw: Math.PI },
  { id: 'sofa', label: 'Sofa', x: 270, y: 110, yaw: Math.PI },
];
