export type Facing = 'N' | 'S' | 'E' | 'W';
export type BayKind = 'base' | 'tall' | 'wall' | 'island' | 'shelf' | 'table' | 'counter';

/** Kinds of storage space. Items declare which of these they belong in. */
export type CompKind =
  | 'drawer'
  | 'shelf'
  | 'rollout'
  | 'undersink'
  | 'tipout'
  | 'waste'
  | 'pullout'
  | 'trays'
  | 'openShelf'
  | 'dwLower'
  | 'dwUpper'
  | 'dishDrawer'
  | 'counter';

export const COMP_KIND_LABEL: Record<CompKind, string> = {
  drawer: 'drawer',
  shelf: 'cabinet shelf',
  rollout: 'roll-out tray',
  undersink: 'under-sink space',
  tipout: 'tip-out tray',
  waste: 'waste pull-out',
  pullout: 'pull-out rack',
  trays: 'tray divider',
  openShelf: 'open shelf',
  dwLower: 'dishwasher lower rack',
  dwUpper: 'dishwasher upper rack',
  dishDrawer: 'dish drawer',
  counter: 'countertop',
};

/** Preposition for things kept in/on a space ("on the countertop", "in the drawer"). */
export const compPrep = (k: CompKind) => (k === 'counter' ? 'on' : 'in');

export type BayTag = 'sink' | 'dw' | 'range' | 'corner';

export interface BaySpec {
  id: string;
  label: string;
  kind: BayKind;
  facing: Facing;
  /** Extent along the run, plan inches (X for N/S facing runs, Y for E/W facing runs). start < end. */
  start: number;
  end: number;
  /** Plan coordinate of the cabinet back (Y for N/S facing, X for E/W facing). */
  back: number;
  /** Carcass depth, inches (fronts overlay in front of this). */
  depth: number;
  /** Z of the bottom/top of the front band. Base defaults: 4.5 / 34.5. */
  bottom?: number;
  top?: number;
  toe?: number;
  tags?: BayTag[];
  hinge?: 'left' | 'right';
  /** Blind-corner bays: how far (inches) the hidden corner extends past the right end of the opening. */
  blind?: number;
  defaultConfig: string;
  /** Open-shelf bays: shelf top surfaces (Z) and clear height above each. */
  shelfLevels?: { z: number; clear: number }[];
  /** Open shelves: an LED task-light strip under the lowest shelf, near its front edge. */
  underLight?: boolean;
  /** Countertop bays: clear height above the work surface (up to the shelf above, if any). */
  counterClear?: number;
  note?: string;
}
