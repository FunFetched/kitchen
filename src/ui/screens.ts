import { keyLabel, keymap, type Action, type Scheme, type Settings } from '../input';
import {
  DOOR_BY_ID, DOOR_STYLES, DRAWER_BOXES, FINISHES, HW_FINISHES, MATERIALS, PROFILE_LABEL, PULLS,
  compatible, finishById, styleSummary, type DoorStyle, type Profile,
} from '../cabinets/bellmont';
import { SPAWNS } from '../plan';

const RIGHT_PRIMARY: Partial<Record<Action, string>> = { interact: 'KeyE', edit: 'KeyF', prevLayout: 'KeyQ', nextLayout: 'KeyR', crouch: 'KeyC' };
const LEFT_PRIMARY: Partial<Record<Action, string>> = { interact: 'KeyU', edit: 'KeyH', prevLayout: 'KeyO', nextLayout: 'KeyY', crouch: 'KeyM' };
const PAD_GLYPH: Partial<Record<Action, string>> = {
  interact: '<kbd class="pad a">A</kbd>',
  edit: '<kbd class="pad x">X</kbd>',
  prevLayout: '<kbd>LB</kbd>',
  nextLayout: '<kbd>RB</kbd>',
  crouch: '<kbd class="pad b">B</kbd>',
  menu: '<kbd>Start</kbd>',
  help: '<kbd>View</kbd>',
};

export function keyHTML(scheme: Scheme, device: 'kbm' | 'pad', a: Action) {
  if (device === 'pad') return PAD_GLYPH[a] ?? '';
  const keys: string[] = [];
  if (scheme !== 'left' && RIGHT_PRIMARY[a]) keys.push(RIGHT_PRIMARY[a]!);
  if (scheme !== 'right' && LEFT_PRIMARY[a]) keys.push(LEFT_PRIMARY[a]!);
  if (!keys.length) keys.push(keymap(scheme)[a]?.[0] ?? '');
  return keys.map((k) => `<kbd>${keyLabel(k)}</kbd>`).join('<span style="opacity:.5">/</span>');
}

const kb = (...k: string[]) => k.map((x) => `<kbd>${x}</kbd>`).join(' ');

export function controlsTable(scheme: Scheme) {
  const showR = scheme !== 'left';
  const showL = scheme !== 'right';
  const rows: [string, string, string, string][] = [
    ['Move', kb('W', 'A', 'S', 'D'), `${kb('I', 'J', 'K', 'L')} or arrows / numpad`, 'Left stick'],
    ['Look', 'Mouse', 'Mouse', 'Right stick'],
    ['Open / close', `${kb('E')} ${kb('Space')} or left-click`, `${kb('U')} ${kb('Enter')} or left-click`, `${kb('A')} or ${kb('RT')}`],
    ['Customize cabinet', `${kb('F')} or right-click`, `${kb('H')} or right-click`, kb('X')],
    ['Prev / next layout', kb('Q', 'R'), kb('O', 'Y'), kb('LB', 'RB')],
    ['Crouch', `${kb('C')} ${kb('L-Ctrl')}`, `${kb('M')} ${kb('R-Ctrl')}`, kb('B')],
    ['Sprint (hold)', kb('L-Shift'), `${kb('R-Shift')} ${kb(';')}`, `${kb('LT')} or ${kb('L3')}`],
    ['Help', `${kb('?')} ${kb('F1')}`, `${kb('?')} ${kb('F1')}`, `${kb('View')} or ${kb('Y')}`],
    ['Menu / back', `${kb('Esc')} ${kb('P')}`, `${kb('Esc')} ${kb('P')}`, `${kb('Start')} · ${kb('B')} closes panels`],
  ];
  const head = `<tr><td></td>${showR ? '<td><b>Right-handed</b></td>' : ''}${showL ? '<td><b>Left-handed</b></td>' : ''}<td><b>Controller</b></td></tr>`;
  return `<table class="keys">${head}${rows
    .map(([a, r, l, p]) => `<tr><td>${a}</td>${showR ? `<td>${r}</td>` : ''}${showL ? `<td>${l}</td>` : ''}<td>${p}</td></tr>`)
    .join('')}</table>`;
}

export interface ScreenHooks {
  settings: Settings;
  onStart: () => void;
  onResume: () => void;
  onRefresh: () => void;
  onSettings: (s: Settings) => void;
  onTeleport: (id: string) => void;
  onKitchen: (act: 'reset' | 'empty' | 'stock' | 'close' | 'export' | 'import' | 'undo' | 'share') => void;
  padConnected: () => boolean;
  /** An overlay was re-rendered in place (its elements were replaced). */
  onRendered?: () => void;
}

export class Screens {
  readonly hud: HTMLElement;
  readonly crosshair: HTMLElement;
  readonly prompt: HTMLElement;
  readonly hint: HTMLElement;
  readonly fps: HTMLElement;
  readonly toastHost: HTMLElement;
  /** "Applying…" with a spinner, while a setting's change is still being worked into the scene. */
  readonly busy: HTMLElement;
  readonly start: HTMLElement;
  readonly menu: HTMLElement;
  readonly help: HTMLElement;
  readonly resume: HTMLElement;

  constructor(private h: ScreenHooks) {
    this.hud = div('hud');
    this.hud.innerHTML = `<div id="crosshair"></div><div id="prompt"></div><div id="hint"></div><div id="fps"></div>
      <div id="helpcard" class="card" hidden style="position:absolute;right:0.875rem;top:2.125rem;width:min(40rem,92vw);pointer-events:auto;padding:0.875rem 1.125rem"></div>
      <div id="resume" hidden style="position:absolute;left:50%;top:58%;transform:translateX(-50%);padding:0.375rem 0.75rem;border-radius:0.5rem;background:rgba(15,16,18,.7);font-size:0.8125rem">Click to look around</div>`;
    document.body.appendChild(this.hud);
    this.crosshair = this.hud.querySelector('#crosshair')!;
    this.prompt = this.hud.querySelector('#prompt')!;
    this.hint = this.hud.querySelector('#hint')!;
    this.fps = this.hud.querySelector('#fps')!;
    this.toastHost = div('toast'); // its own layer so messages show above menus and the start screen
    document.body.appendChild(this.toastHost);
    this.busy = document.createElement('div');
    this.busy.className = 'busy';
    this.busy.setAttribute('role', 'status');
    this.busy.innerHTML = '<i></i>Applying…';
    this.toastHost.appendChild(this.busy);
    this.help = this.hud.querySelector('#helpcard')!;
    this.resume = this.hud.querySelector('#resume')!;

    this.start = div('start', 'overlay');
    document.body.appendChild(this.start);
    this.start.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'go') this.h.onStart();
      if (b.dataset.act === 'scheme') this.setSetting('scheme', b.dataset.v as Scheme);
    });
    this.start.addEventListener('input', (e) => this.onSliderInput(e, this.start));

    this.menu = div('menu', 'overlay');
    this.menu.hidden = true;
    document.body.appendChild(this.menu);
    this.menu.addEventListener('click', (e) => this.onMenuClick(e));
    this.menu.addEventListener('input', (e) => this.onSliderInput(e, this.menu));
    this.renderStart();
  }

  /** A `data-set` range slider moved: apply it live and update its value label, without re-rendering (which would end the drag). */
  private onSliderInput(e: Event, root: HTMLElement) {
    const t = e.target as HTMLInputElement;
    const k = t.dataset.set as keyof Settings | undefined;
    if (!k || t.type !== 'range') return;
    this.setSetting(k, Number(t.value) as never, false);
    const lbl = root.querySelector<HTMLElement>(`[data-val="${k}"]`);
    if (lbl) lbl.textContent = fmtSetting(k, Number(t.value));
  }

  private uiScaleRow() {
    const v = this.h.settings.uiScale;
    return `<label class="set">UI size <span class="row"><span class="muted" data-val="uiScale">${fmtPct(v)}</span><input type="range" min="0.75" max="2.5" step="0.25" value="${v}" data-set="uiScale" data-key="uiScale"></span></label>`;
  }

  private setSetting<K extends keyof Settings>(k: K, v: Settings[K], rerender = true) {
    this.h.settings[k] = v;
    this.h.onSettings(this.h.settings);
    if (rerender) {
      if (!this.start.hidden) this.renderStart();
      if (!this.menu.hidden) this.renderMenu();
      if (!this.help.hidden) this.renderHelp();
    }
  }

  /**
   * Swap an overlay's contents. Its `.card` is the scroll container and a new one starts at the top, so carry the
   * scroll position over — unless the overlay is being opened fresh.
   */
  private fill(host: HTMLElement, html: string, keepScroll: boolean) {
    const top = keepScroll ? (host.querySelector('.card')?.scrollTop ?? 0) : 0;
    host.innerHTML = html;
    const card = host.querySelector('.card');
    if (card && top) card.scrollTop = top;
    this.h.onRendered?.();
  }

  renderStart(keepScroll = true) {
    const s = this.h.settings;
    this.fill(this.start, `<div class="card">
      <h1>Living + Kitchen walkthrough</h1>
      <p>Main house, LIVING 00 — modelled from sheets A2.1 (floor plan) and A7.1 (interior elevations). Walk the room, open every drawer, door and roll-out, swap cabinet layouts in place, and decide what lives where.</p>
      <div class="row" style="margin:0.875rem 0 0.375rem">
        <button class="primary big-start" data-act="go" data-key="go" data-autofocus>Click to walk in</button>
        <span class="muted">${this.h.padConnected() ? 'Controller connected — press <kbd class="pad a">A</kbd> to start' : 'Controller? Press any button on it.'}</span>
      </div>
      <h2>Keyboard</h2>
      <div class="seg">${(['both', 'right', 'left'] as Scheme[])
        .map((v) => `<button data-act="scheme" data-v="${v}" data-key="scheme:${v}" class="${s.scheme === v ? 'on' : ''}">${v === 'both' ? 'Both hands' : v === 'right' ? 'Right-handed (WASD)' : 'Left-handed (IJKL)'}</button>`)
        .join('')}</div>
      <div style="margin-top:0.375rem">${this.uiScaleRow()}</div>
      <div style="margin-top:0.625rem">${controlsTable(s.scheme)}</div>
      <p style="margin-top:0.75rem">Tip: crouch to see into low drawers. Settings, teleports and kitchen reset live in the menu (<kbd>Esc</kbd>).</p>
    </div>`, keepScroll);
  }

  showStart(v: boolean) {
    this.start.hidden = !v;
    if (v) this.renderStart(false);
  }

  showMenu(v: boolean) {
    this.menu.hidden = !v;
    if (v) this.renderMenu(false);
  }

  toggleHelp(force?: boolean) {
    this.help.hidden = force !== undefined ? !force : !this.help.hidden;
    if (!this.help.hidden) this.renderHelp();
  }

  renderHelp() {
    this.help.innerHTML = `<div class="row" style="justify-content:space-between"><b>Controls</b><span class="muted">${keyHTML(this.h.settings.scheme, 'kbm', 'help')} to hide</span></div>${controlsTable(this.h.settings.scheme)}`;
  }

  renderMenu(keepScroll = true) {
    const s = this.h.settings;
    const seg = (key: keyof Settings, opts: [string, string][]) =>
      `<div class="seg">${opts.map(([v, l]) => `<button data-act="set" data-k="${key}" data-v="${v}" data-key="set:${key}:${v}" class="${String(s[key]) === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    this.fill(this.menu, `<div class="card">
      <div class="row" style="justify-content:space-between"><h1>Paused</h1><div class="row"><button data-act="refresh" data-key="refresh" title="Reload the page. Your design and settings are kept.">Refresh</button><button class="primary" data-act="resume" data-key="resume" data-autofocus>Resume</button></div></div>
      <div class="cols">
        <div>
          <h2>Go to</h2>
          <div class="row">${SPAWNS.map((sp) => `<button data-act="tp" data-v="${sp.id}" data-key="tp:${sp.id}">${sp.label}</button>`).join('')}</div>
          <h2>Kitchen</h2>
          <div class="row">
            <button data-act="k" data-v="close" data-key="k:close">Close all doors & drawers</button>
            <button data-act="k" data-v="undo" data-key="k:undo">Undo last change</button>
            <button data-act="k" data-v="stock" data-key="k:stock">Stock empty spaces</button>
            <button data-act="k" data-v="empty" data-key="k:empty">Empty everything</button>
            <button data-act="k" data-v="reset" data-key="k:reset">Reset to plan</button>
            <button data-act="k" data-v="share" data-key="k:share">Copy share link</button>
            <button data-act="k" data-v="export" data-key="k:export">Export design…</button>
            <button data-act="k" data-v="import" data-key="k:import">Import design…</button>
          </div>
        </div>
        <div>
          <h2>Controls</h2>
          <label class="set">Keyboard ${seg('scheme', [['both', 'Both'], ['right', 'Right'], ['left', 'Left']])}</label>
          ${this.uiScaleRow()}
          <label class="set">Your height <span class="row"><span class="muted" data-val="heightIn">${fmtHeight(s.heightIn)}</span><input type="range" min="58" max="78" step="1" value="${s.heightIn}" data-set="heightIn"></span></label>
          <label class="set">Field of view <span class="row"><span class="muted" data-val="fov">${s.fov}°</span><input type="range" min="45" max="80" step="1" value="${s.fov}" data-set="fov"></span></label>
          <label class="set">Mouse sensitivity <input type="range" min="0.2" max="3" step="0.1" value="${s.mouseSens}" data-set="mouseSens"></label>
          <label class="set">Controller look speed <input type="range" min="0.3" max="3" step="0.1" value="${s.padLookSens}" data-set="padLookSens"></label>
          <label class="set">Invert look Y ${seg('invertY', [['false', 'Off'], ['true', 'On']])}</label>
          <label class="set">Swap sticks (southpaw) ${seg('southpaw', [['false', 'Off'], ['true', 'On']])}</label>
          <label class="set">Crouch ${seg('crouchToggle', [['true', 'Toggle'], ['false', 'Hold']])}</label>
          <h2>Light</h2>
          <label class="set">Time of day <span class="row"><span class="muted" data-val="timeOfDay">${fmtTime(s.timeOfDay)}</span><input type="range" min="0" max="23.75" step="0.25" value="${s.timeOfDay}" data-set="timeOfDay" data-key="timeOfDay"></span></label>
          <label class="set">Sconces ${seg('sconceLights', [['false', 'Off'], ['true', 'On']])}</label>
          <label class="set">Track lights ${seg('trackLights', [['false', 'Off'], ['true', 'On']])}</label>
          <label class="set">Shelf LEDs ${seg('shelfLights', [['false', 'Off'], ['true', 'On']])}</label>
          <label class="set">Can lights ${seg('canLights', [['false', 'Off'], ['true', 'On']])}</label>
          <h2>Performance</h2>
          <label class="set">Render quality ${seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']])}</label>
        </div>
      </div>
      ${this.cabinetsHTML()}
      <h2>Controls reference</h2>
      ${controlsTable(s.scheme)}
    </div>`, keepScroll);
  }

  /** Material family shown in the finish picker (defaults to the current finish's). */
  private matTab: string | null = null;

  private cabinetsHTML() {
    const s = this.h.settings;
    const fin = finishById(s.finish);
    const door = DOOR_BY_ID.get(s.door) ?? DOOR_STYLES[0];
    const tab = this.matTab ?? fin.mat;
    const mat = MATERIALS.find((m) => m.id === tab)!;
    const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
    const profiles: Profile[] = ['slab', 'shaker', 'slim', 'bevel', 'raised'];
    const doors = profiles
      .map((pr) => `<div class="door-group"><span class="muted">${PROFILE_LABEL[pr]}</span><div class="doors">${DOOR_STYLES.filter((d) => d.profile === pr)
        .map((d) => {
          const ok = compatible(d, fin);
          return `<button class="door ${d.id === door.id ? 'on' : ''}" data-act="set" data-k="door" data-v="${d.id}" data-key="door:${d.id}" ${ok ? '' : 'disabled title="Laminates only come on slab doors"'}>
            ${doorSVG(d, hex(fin.color), hex(fin.glaze ?? 0x000000), fin.glaze !== undefined)}<span>${d.name}</span></button>`;
        })
        .join('')}</div></div>`)
      .join('');
    const laminateBlocked = mat.kind === 'laminate' && door.profile !== 'slab';
    const finishes = FINISHES.filter((f) => f.mat === tab)
      .map((f) => `<button class="fin ${f.id === fin.id ? 'on' : ''}" data-act="set" data-k="finish" data-v="${f.id}" data-key="fin:${f.id}" title="${f.name}" ${laminateBlocked ? 'disabled' : ''}>
        <i style="background:${hex(f.color)}${f.glaze !== undefined ? `;box-shadow:inset 0 0 0 0.25rem ${hex(f.glaze)}` : ''}"></i><span>${f.name}</span></button>`)
      .join('');
    const pull = PULLS.find((p) => p.id === s.pull) ?? PULLS[0];
    const box = DRAWER_BOXES.find((b) => b.id === s.drawerBox) ?? DRAWER_BOXES[0];
    return `<h2>Cabinets · Bellmont 1600 Series</h2>
      <p class="muted" style="margin-top:0">Frameless, full overlay, soft-close full-extension drawers and roll-outs (75 lb). Now: <b>${styleSummary({ door: s.door, finish: s.finish, pull: pull.id, hw: s.hw, box: box.id })}</b></p>
      <h3>Door style</h3>
      <div class="door-groups">${doors}</div>
      <h3>Finish</h3>
      <div class="chips">${MATERIALS.map((m) => `<button data-act="mat" data-v="${m.id}" data-key="mat:${m.id}" class="${m.id === tab ? 'on' : ''}">${m.name}${m.id === fin.mat ? ' ●' : ''}</button>`).join('')}</div>
      ${mat.note || laminateBlocked ? `<p class="muted">${[mat.note, laminateBlocked ? `Laminates only come on slab doors — ${door.name} is ${PROFILE_LABEL[door.profile].toLowerCase()}. Pick a slab style above to use one.` : ''].filter(Boolean).join(' · ')}</p>` : ''}
      <div class="fins">${finishes}</div>
      <p class="muted">Colours are sampled from Bellmont's catalog — check real samples before ordering.</p>
      <div class="cols">
        <div>
          <h3>Pulls</h3>
          <div class="seg wrap">${PULLS.map((p) => `<button data-act="set" data-k="pull" data-v="${p.id}" data-key="pull:${p.id}" class="${p.id === pull.id ? 'on' : ''}" title="${p.blurb}">${p.name}</button>`).join('')}</div>
          <p class="muted">${pull.blurb}. Hardware isn't part of Bellmont's catalog — these are for visualising.</p>
          <div class="swatches">${HW_FINISHES.map((h) => `<button class="swatch ${s.hw === h.id ? 'on' : ''}" title="${h.name}" data-act="set" data-k="hw" data-v="${h.id}" data-key="hw:${h.id}" style="background:${hex(h.color)}" ${pull.id === 'push' ? 'disabled' : ''}></button>`).join('')}</div>
        </div>
        <div>
          <h3>Drawer boxes</h3>
          <div class="seg">${DRAWER_BOXES.map((b) => `<button data-act="set" data-k="drawerBox" data-v="${b.id}" data-key="box:${b.id}" class="${b.id === box.id ? 'on' : ''}">${b.name}</button>`).join('')}</div>
          <p class="muted">${box.blurb}. Layouts and accessories (pull-outs, waste & recycle, mixer lift, pivot trays…) are chosen per cabinet: aim at one and press customize.</p>
        </div>
      </div>`;
  }

  private onMenuClick(e: MouseEvent) {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const v = b.dataset.v ?? '';
    if (act === 'resume') this.h.onResume();
    if (act === 'refresh') this.h.onRefresh();
    if (act === 'tp') this.h.onTeleport(v);
    if (act === 'mat') {
      this.matTab = v;
      this.renderMenu();
      return;
    }
    if (act === 'k') this.h.onKitchen(v as never);
    if (act === 'set') {
      const k = b.dataset.k as keyof Settings;
      const val = v === 'true' ? true : v === 'false' ? false : v;
      this.setSetting(k, val as never);
    }
  }

  toast(msg: string, action?: { label: string; fn: () => void }) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    if (action) {
      const b = document.createElement('button');
      b.textContent = action.label;
      b.style.padding = '0.125rem 0.5625rem';
      b.onclick = () => {
        action.fn();
        t.remove();
      };
      t.appendChild(b);
    }
    this.toastHost.appendChild(t);
    const toasts = this.toastHost.querySelectorAll(':scope > .toast');
    for (let i = 0; i < toasts.length - 3; i++) toasts[i].remove();
    setTimeout(() => t.remove(), action ? 7000 : 3200);
  }

  setBusy(on: boolean) {
    this.busy.classList.toggle('on', on);
  }
}

/** Tiny front elevation of a door style: a drawer over a door, in the finish colour. */
function doorSVG(d: DoorStyle, color: string, glaze: string, glazed: boolean) {
  const line = glazed ? glaze : 'rgba(0,0,0,0.35)';
  const out: string[] = [`<rect x="1" y="1" width="18" height="7" fill="${color}" stroke="rgba(0,0,0,0.3)" stroke-width="0.3"/>`,
    `<rect x="1" y="9" width="18" height="26" fill="${color}" stroke="rgba(0,0,0,0.3)" stroke-width="0.3"/>`];
  if (d.profile !== 'slab') {
    const r = Math.max(1.2, d.rail * 0.9);
    out.push(`<rect x="${1 + r}" y="${9 + r}" width="${18 - 2 * r}" height="${26 - 2 * r}" fill="none" stroke="${line}" stroke-width="0.45"/>`);
    if (d.profile === 'bevel' || d.profile === 'raised')
      out.push(`<rect x="${1 + r + 1.2}" y="${9 + r + 1.2}" width="${18 - 2 * r - 2.4}" height="${26 - 2 * r - 2.4}" fill="none" stroke="${line}" stroke-width="0.3"/>`);
    if (d.drawer === '5pc') out.push(`<rect x="${1 + r * 0.8}" y="${1 + 1.4}" width="${18 - 1.6 * r}" height="${7 - 2.8}" fill="none" stroke="${line}" stroke-width="0.4"/>`);
  } else if (d.grain === 'h') {
    for (const y of [14, 20, 27]) out.push(`<line x1="2" y1="${y}" x2="18" y2="${y + 0.6}" stroke="rgba(0,0,0,0.15)" stroke-width="0.3"/>`);
  }
  return `<svg viewBox="0 0 20 36">${out.join('')}</svg>`;
}

const fmtHeight = (inches: number) => `${Math.floor(inches / 12)}′${inches % 12}″`;
const fmtPct = (v: number) => `${Math.round(v * 100)}%`;
/** 9.5 → "9:30 am". */
function fmtTime(hours: number) {
  const m = Math.round(hours * 60) % (24 * 60);
  const h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
/** Value label shown beside a settings slider. */
function fmtSetting(k: keyof Settings, v: number) {
  if (k === 'heightIn') return fmtHeight(v);
  if (k === 'fov') return `${v}°`;
  if (k === 'uiScale') return fmtPct(v);
  if (k === 'timeOfDay') return fmtTime(v);
  return String(v);
}

function div(id: string, cls = '') {
  const d = document.createElement('div');
  d.id = id;
  if (cls) d.className = cls;
  return d;
}
