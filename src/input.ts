export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'crouch'
  | 'interact' | 'edit' | 'prevLayout' | 'nextLayout' | 'help' | 'menu';
export type Scheme = 'both' | 'right' | 'left';

/** Right-handed: left hand on WASD, mouse in the right hand. */
const RIGHT: Partial<Record<Action, string[]>> = {
  forward: ['KeyW'],
  back: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  sprint: ['ShiftLeft'],
  crouch: ['KeyC', 'ControlLeft'],
  interact: ['KeyE', 'Space'],
  edit: ['KeyF'],
  prevLayout: ['KeyQ'],
  nextLayout: ['KeyR'],
};
/** Left-handed: right hand on IJKL / arrows / numpad, mouse in the left hand. Mirrors the WASD layout. */
const LEFT: Partial<Record<Action, string[]>> = {
  forward: ['KeyI', 'ArrowUp', 'Numpad8'],
  back: ['KeyK', 'ArrowDown', 'Numpad5', 'Numpad2'],
  left: ['KeyJ', 'ArrowLeft', 'Numpad4'],
  right: ['KeyL', 'ArrowRight', 'Numpad6'],
  sprint: ['ShiftRight', 'Semicolon'],
  crouch: ['KeyM', 'ControlRight', 'Numpad0'],
  interact: ['KeyU', 'Enter', 'NumpadEnter'],
  edit: ['KeyH', 'NumpadAdd'],
  prevLayout: ['KeyO', 'Numpad7'],
  nextLayout: ['KeyY', 'Numpad9'],
};
const COMMON: Partial<Record<Action, string[]>> = {
  forward: ['ArrowUp'],
  back: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  help: ['Slash', 'F1'],
  menu: ['Escape', 'KeyP', 'Backquote'],
};

export function keymap(scheme: Scheme): Record<Action, string[]> {
  const out = {} as Record<Action, string[]>;
  const maps = scheme === 'right' ? [RIGHT, COMMON] : scheme === 'left' ? [LEFT, COMMON] : [RIGHT, LEFT, COMMON];
  for (const m of maps) for (const [a, keys] of Object.entries(m)) out[a as Action] = [...new Set([...(out[a as Action] ?? []), ...keys!])];
  return out;
}

export const keyLabel = (code: string) =>
  code
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace('ShiftLeft', 'L-Shift')
    .replace('ShiftRight', 'R-Shift')
    .replace('ControlLeft', 'L-Ctrl')
    .replace('ControlRight', 'R-Ctrl')
    .replace('Arrow', '')
    .replace('Semicolon', ';')
    .replace('Slash', '?')
    .replace('Backquote', '`')
    .replace(/^Numpad/, 'Num ')
    .replace('Escape', 'Esc');

export interface Settings {
  scheme: Scheme;
  mouseSens: number;
  invertY: boolean;
  padLookSens: number;
  southpaw: boolean;
  crouchToggle: boolean;
  /** Your standing height in inches; eye level is derived from it. */
  heightIn: number;
  /** Vertical field of view, degrees. */
  fov: number;
  /** Interface scale (1 = 100%). */
  uiScale: number;
  quality: 'low' | 'medium' | 'high' | 'ultra';
  /** Local solar time in hours (0–24): positions the sun and sets daylight, sky and exposure. */
  timeOfDay: number;
  /** The four kitchen wall sconces, on or off. */
  sconceLights: boolean;
  /** The two ceiling track-light rails, on or off. */
  trackLights: boolean;
  /** The LED task strips under the shelves by the range and sink, on or off. */
  shelfLights: boolean;
  /** The two can lights in the soffit over the fir shelves by the fridge, on or off. */
  canLights: boolean;
  /** Bellmont 1600 cabinet specification (see cabinets/bellmont.ts). */
  finish: string;
  door: string;
  pull: string;
  hw: string;
  drawerBox: string;
}

export const DEFAULT_SETTINGS: Settings = {
  scheme: 'both',
  mouseSens: 1,
  invertY: false,
  padLookSens: 1,
  southpaw: false,
  crouchToggle: true,
  heightIn: 67, // 5'7"
  fov: 60,
  uiScale: 2,
  quality: 'medium',
  timeOfDay: 9.5,
  sconceLights: true,
  trackLights: true,
  shelfLights: true,
  canLights: true,
  finish: 'paint-saguaro',
  door: 'verona',
  pull: 'bar',
  hw: 'black',
  drawerBox: 'wood',
};

// Standard gamepad mapping
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class Input {
  settings: Settings;
  private down = new Set<string>();
  private pressedQ: Action[] = [];
  private map: Record<Action, string[]>;
  mouseDX = 0;
  mouseDY = 0;
  locked = false;
  lastDevice: 'kbm' | 'pad' = 'kbm';
  /** Called for raw key presses when the UI owns input. Return true to consume. */
  uiKey?: (e: KeyboardEvent) => boolean;
  uiActive = () => false;

  // gamepad
  padIndex: number | null = null;
  private padPrev: boolean[] = [];
  private padKey: string | null = null;
  private padSettleUntil = 0;
  padPressed = new Set<number>();
  padHeld = new Set<number>();
  moveX = 0;
  moveY = 0;
  lookX = 0;
  lookY = 0;

  constructor(private el: HTMLElement, settings: Settings) {
    this.settings = settings;
    this.map = keymap(settings.scheme);
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.down.clear());
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.el;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
      this.lastDevice = 'kbm';
    });
    this.el.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      this.lastDevice = 'kbm';
      if (e.button === 0) this.pressedQ.push('interact');
      if (e.button === 2) this.pressedQ.push('edit');
    });
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    // Any real pointer use means mouse + keyboard (also covers clicks on menus before the mouse is locked).
    document.addEventListener('pointerdown', () => (this.lastDevice = 'kbm'), true);
    document.addEventListener('mousemove', (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) this.lastDevice = 'kbm';
    });
    window.addEventListener('gamepadconnected', (e) => {
      if (this.padIndex === null) this.padIndex = (e as GamepadEvent).gamepad.index;
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      if (this.padIndex === (e as GamepadEvent).gamepad.index) this.padIndex = null;
    });
  }

  setScheme(s: Scheme) {
    this.settings.scheme = s;
    this.map = keymap(s);
  }

  keysFor(a: Action) {
    return this.map[a] ?? [];
  }

  private onKey(e: KeyboardEvent, isDown: boolean) {
    if (e.code === 'F1' || (e.code === 'Tab' && this.uiActive())) e.preventDefault();
    if (isDown && this.uiActive() && this.uiKey?.(e)) return;
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
    const tracked = Object.values(this.map).some((ks) => ks.includes(e.code));
    if (!tracked) return;
    if (e.code !== 'F5' && e.code !== 'F12') e.preventDefault();
    if (isDown) {
      if (!this.down.has(e.code)) {
        for (const [a, ks] of Object.entries(this.map)) if (ks.includes(e.code)) this.pressedQ.push(a as Action);
      }
      this.down.add(e.code);
      this.lastDevice = 'kbm';
    } else {
      this.down.delete(e.code);
    }
  }

  held(a: Action) {
    return this.map[a]?.some((k) => this.down.has(k)) ?? false;
  }

  /** Drain discrete presses since last frame. */
  takePresses(): Action[] {
    const q = this.pressedQ;
    this.pressedQ = [];
    return q;
  }

  pollPad() {
    this.padPressed.clear();
    this.padHeld.clear();
    this.moveX = this.moveY = this.lookX = this.lookY = 0;
    const pads = navigator.getGamepads?.() ?? [];
    let pad: Gamepad | null = this.padIndex !== null ? pads[this.padIndex] : null;
    if (!pad) {
      pad = pads.find((p) => p && p.connected) ?? null;
      this.padIndex = pad ? pad.index : null;
    }
    if (!pad) {
      this.padKey = null;
      return;
    }
    // Ignore a controller's first half-second: some report junk axes/buttons while they wake up.
    const key = `${pad.index}:${pad.id}`;
    const now = performance.now();
    if (key !== this.padKey) {
      this.padKey = key;
      this.padSettleUntil = now + 500;
    }
    if (now < this.padSettleUntil) {
      pad.buttons.forEach((b, i) => (this.padPrev[i] = b.pressed || b.value > 0.5));
      return;
    }
    const dz = (v: number) => {
      const a = Math.abs(v);
      if (a < 0.15) return 0;
      return Math.sign(v) * ((a - 0.15) / 0.85);
    };
    const ax = pad.axes;
    let [mx, my, lx, ly] = [dz(ax[0] ?? 0), dz(ax[1] ?? 0), dz(ax[2] ?? 0), dz(ax[3] ?? 0)];
    if (this.settings.southpaw) [mx, my, lx, ly] = [lx, ly, mx, my];
    this.moveX = mx;
    this.moveY = -my;
    this.lookX = lx;
    this.lookY = ly;
    pad.buttons.forEach((b, i) => {
      const p = b.pressed || b.value > 0.5;
      if (p) this.padHeld.add(i);
      if (p && !this.padPrev[i]) this.padPressed.add(i);
      this.padPrev[i] = p;
    });
    if (mx || my || lx || ly || this.padPressed.size) this.lastDevice = 'pad';
  }
}
