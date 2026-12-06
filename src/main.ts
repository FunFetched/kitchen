import './ui/styles.css';
import * as THREE from 'three';
import { IN } from './units';
import { buildRoom } from './world/room';
import { Batcher } from './world/batcher';
import { setupLighting } from './world/lighting';
import { createUltraPipeline, type UltraPipeline } from './world/post';
import { MAT, setFinish, setHardware } from './world/materials';
import { STYLE, type CabinetStyle, type DrawerBox, type PullStyle } from './cabinets/bellmont';
import { Interactions, type Interactable } from './interact';
import { Kitchen } from './kitchen';
import { defaultDesign, loadDesign, loadSettings, saveDesignNow, saveSettings, type Design } from './state';
import { Input, PAD, type Action, type Settings } from './input';
import { Player } from './player';
import { SPAWNS } from './plan';
import { Screens, keyHTML } from './ui/screens';
import { Editor } from './ui/editor';
import { SpatialNav } from './ui/nav';
import { configsFor } from './cabinets/configs';
import { ITEM_BY_ID } from './items/catalog';
import { decodeShare, encodeShare, shareCodeInUrl, shareUrl } from './share';
import { loadDone, loadStep, loadTimes, setLoadProgress } from './ui/loader';

const settings = loadSettings();
/** When to re-capture the room for reflections and bounce light (0: not pending). Debounced so rapid finish clicks capture once. */
let envCaptureAt = 0;
/** The scene's shaders need compiling (lights switched, quality or finish changed): done in the background before rendering again. */
let compileWanted = false;
/** Shaders compiling in the background. Rendering holds the last frame until they're ready, instead of freezing on them. */
let compiling: Promise<void> | null = null;
const styleOf = (s: Settings): CabinetStyle => ({ door: s.door, finish: s.finish, pull: s.pull as PullStyle, hw: s.hw, box: s.drawerBox as DrawerBox });
/** Push the settings' cabinet spec into the scene. Fronts and drawers are rebuilt only when their shape changed. Returns whether anything changed. */
function applyStyle(s: Settings, rebuild = true) {
  const reshape = STYLE.door !== s.door || STYLE.pull !== s.pull || STYLE.box !== s.drawerBox;
  const recolor = STYLE.finish !== s.finish || STYLE.hw !== s.hw;
  Object.assign(STYLE, styleOf(s));
  setFinish(s.finish);
  setHardware(s.hw);
  if (reshape && rebuild) kitchen.restyle();
  if ((reshape || recolor) && rebuild) envCaptureAt = performance.now() + 300;
  return reshape || recolor;
}
applyStyle(settings, false); // before the kitchen is built, so it is built in this style
const applyUiScale = (v: number) => (document.documentElement.style.fontSize = `${16 * v}px`);
applyUiScale(settings.uiScale);

// ------------------------------------------------------------------ renderer / scene
const app = document.getElementById('app')!;
const renderer = new THREE.WebGLRenderer({ antialias: settings.quality !== 'low', powerPreference: 'high-performance' });
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.03, 400);
const world = new THREE.Group();
world.scale.setScalar(IN);
scene.add(world);
const lighting = setupLighting(renderer, scene, settings.quality, settings.timeOfDay, { sconces: settings.sconceLights, track: settings.trackLights, shelf: settings.shelfLights, cans: settings.canLights });
/** Draws the world through one batch per material; the meshes under `world` become invisible stand-ins. */
const batcher = new Batcher();
scene.add(batcher.root);

/** Ultra quality renders through a post-processing pipeline (ambient occlusion); made the first time it's needed. */
let ultra: UltraPipeline | null = null;
let quality: Settings['quality'] | null = null;
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  ultra?.setSize(window.innerWidth, window.innerHeight, renderer.getPixelRatio());
}
function applyQuality() {
  const dpr = window.devicePixelRatio || 1;
  renderer.setPixelRatio(settings.quality === 'low' ? Math.min(dpr, 1) * 0.75 : settings.quality === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2));
  lighting.setQuality(settings.quality);
  if (settings.quality === 'ultra' && !ultra) ultra = createUltraPipeline(renderer, scene, camera);
  resize();
  const changed = quality !== settings.quality;
  quality = settings.quality;
  return changed;
}
window.addEventListener('resize', resize);
applyQuality();

// ------------------------------------------------------------------ world
// Each step yields to let the loading bar paint; nothing below the first await runs until the world is built.
await loadStep('Building the room', 0.08);
const ix = new Interactions();
const room = buildRoom(world, ix);
lighting.addSwitchedLights('sconces', room.lights, [MAT.sconceBulb, MAT.sconceInterior]);
lighting.addSwitchedLights('track', room.track, MAT.trackLens);
lighting.addSwitchedLights('shelf', room.shelf, MAT.ledStrip);
lighting.addSwitchedLights('cans', room.cans, MAT.canLens);
await loadStep('Fitting the cabinets', 0.18);
const kitchen = new Kitchen(world, ix, loadDesign() ?? defaultDesign());
if (kitchen.initialDropped.length) console.warn(`Items that did not fit: ${kitchen.initialDropped.join(' | ')}`);
// Batch the freshly built world (its meshes become invisible stand-ins), compile its shaders, then capture it as the environment.
scene.updateMatrixWorld();
batcher.sync(world);
await loadStep('Compiling shaders', 0.3);
await lighting.compile(camera, (f) => setLoadProgress(0.3 + 0.6 * f));
await loadStep('Lighting the room', 0.9);
lighting.captureEnvironment();

const start = SPAWNS[0];
const player = new Player(start.x, start.y, start.yaw, room.solids);
player.setHeight(settings.heightIn);
player.eye = player.standEye;
const input = new Input(renderer.domElement, settings);

// ------------------------------------------------------------------ UI
type Mode = 'start' | 'play' | 'menu' | 'editor';
let mode: Mode = 'start';
let menuOpenedAt = 0;

const nav: SpatialNav = new SpatialNav((): HTMLElement | null =>
  mode === 'editor' ? editor.el : mode === 'menu' ? screens.menu : mode === 'start' ? screens.start : null,
);

const screens = new Screens({
  settings,
  onRendered: () => nav.reacquire(),
  onStart: () => enterPlay(),
  onResume: () => enterPlay(),
  onRefresh: () => {
    saveDesignNow(kitchen.design);
    saveSettings(settings);
    location.reload();
  },
  onSettings: (s) => {
    saveSettings(s);
    input.setScheme(s.scheme);
    const restyled = applyStyle(s);
    player.setHeight(s.heightIn);
    applyUiScale(s.uiScale);
    if (camera.fov !== s.fov) {
      camera.fov = s.fov;
      camera.updateProjectionMatrix();
    }
    const requality = applyQuality();
    // The sun moves at once; the room's bounce light and reflections are re-captured when the slider settles.
    const relit = lighting.setTimeOfDay(s.timeOfDay);
    const switched = [lighting.setLightsOn('track', s.trackLights), lighting.setLightsOn('shelf', s.shelfLights), lighting.setLightsOn('cans', s.canLights),
      lighting.setLightsOn('sconces', s.sconceLights)].some(Boolean);
    if (relit || switched) envCaptureAt = performance.now() + 300;
    // Each switched light, quality level or finish needs its own variant of the shaders.
    if (switched || requality || restyled) compileWanted = true;
  },
  onTeleport: (id) => {
    const sp = SPAWNS.find((x) => x.id === id)!;
    player.teleport(sp.x, sp.y, sp.yaw);
    enterPlay();
  },
  onKitchen: (act) => {
    if (act === 'close') kitchen.closeAll();
    if (act === 'reset') report(kitchen.resetToPlan(), 'Kitchen reset to the drawn layout');
    if (act === 'empty') screens.toast('All storage emptied', { label: 'Undo', fn: () => kitchen.undo() }), kitchen.emptyAll();
    if (act === 'stock') kitchen.stockAll(), screens.toast('Stocked every empty space with typical items', { label: 'Undo', fn: () => kitchen.undo() });
    if (act === 'undo') screens.toast(kitchen.undo() ? 'Undone' : 'Nothing to undo');
    if (act === 'share') copyShareLink();
    if (act === 'export') exportDesign();
    if (act === 'import') importDesign();
  },
  padConnected: () => input.padIndex !== null,
});

const editor: Editor = new Editor(kitchen, ix, (m, a) => screens.toast(m, a), nav, () =>
  input.lastDevice === 'pad'
    ? `<span><kbd class="pad b">B</kbd> close</span><span><kbd>LB</kbd><kbd>RB</kbd> tabs</span><span><kbd class="pad y">Y</kbd> undo</span>`
    : `<span><kbd>Esc</kbd> close</span><span><kbd>Tab</kbd> switch tab</span><span><kbd>Ctrl</kbd>+<kbd>Z</kbd> undo</span>`,
);
editor.onClose = () => {
  if (mode === 'editor') enterPlay();
};

function report(dropped: string[], ok: string) {
  if (dropped.length) screens.toast(`${ok}. ${dropped.length} item(s) did not fit: ${dropped.slice(0, 4).join(', ')}${dropped.length > 4 ? '…' : ''}`);
  else screens.toast(ok, { label: 'Undo', fn: () => kitchen.undo() });
}

async function copyShareLink() {
  const url = shareUrl(await encodeShare(kitchen.design, styleOf(settings)));
  try {
    await navigator.clipboard.writeText(url);
    screens.toast(`Share link copied (${url.length.toLocaleString()} characters)`);
  } catch {
    window.prompt('Copy this link to share your design:', url);
  }
}

/** Open a design shared via #d=... (undoable), then tidy the URL so a refresh doesn't re-apply it. */
async function loadSharedFromUrl() {
  const code = shareCodeInUrl();
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const { design, style } = await decodeShare(code);
    const prev = styleOf(settings);
    const setStyle = (st: Partial<CabinetStyle>) => {
      const { box, ...rest } = st;
      Object.assign(settings, rest, box ? { drawerBox: box } : {});
      applyStyle(settings);
      saveSettings(settings);
    };
    const dropped = kitchen.applyDesign(design, true, 'Load shared design');
    if (style) setStyle(style);
    screens.toast(`Loaded a shared design${dropped.length ? ` — ${dropped.length} item(s) set aside` : ''}`, {
      label: 'Undo',
      fn: () => {
        kitchen.undo();
        setStyle(prev);
      },
    });
  } catch (err) {
    screens.toast(`Couldn't read that share link (${(err as Error).message})`);
  }
}

function exportDesign() {
  const blob = new Blob([JSON.stringify(kitchen.design, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'kitchen-design.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function importDesign() {
  const f = document.createElement('input');
  f.type = 'file';
  f.accept = 'application/json,.json';
  f.onchange = async () => {
    const file = f.files?.[0];
    if (!file) return;
    try {
      const d = JSON.parse(await file.text()) as Design;
      if (d.version !== 1 || typeof d.bays !== 'object') throw new Error('not a kitchen design file');
      report(kitchen.applyDesign(d, true, 'Import design'), 'Design imported');
    } catch (err) {
      screens.toast(`Could not import: ${(err as Error).message}`);
    }
  };
  f.click();
}

// ------------------------------------------------------------------ modes
function requestLock() {
  if (input.lastDevice === 'pad' || input.locked) return;
  const el = renderer.domElement;
  const plain = () => {
    try {
      const r = el.requestPointerLock() as unknown as Promise<void> | undefined;
      r?.catch?.(() => {});
    } catch {
      /* not allowed right now — user can click */
    }
  };
  // Prefer raw mouse input (no OS acceleration). Browsers that don't support the
  // option either ignore it or reject with NotSupportedError; fall back to a plain lock then.
  try {
    const r = (el.requestPointerLock as (o?: { unadjustedMovement?: boolean }) => Promise<void> | undefined)
      .call(el, { unadjustedMovement: true });
    r?.catch?.((err: unknown) => {
      if ((err as DOMException)?.name === 'NotSupportedError') plain();
    });
  } catch {
    plain();
  }
}

function enterPlay() {
  mode = 'play';
  screens.showStart(false);
  screens.showMenu(false);
  if (editor.isOpen) editor.close();
  nav.clear();
  requestLock();
}

function openMenu() {
  mode = 'menu';
  menuOpenedAt = performance.now();
  screens.showMenu(true);
  screens.toggleHelp(false);
  if (input.locked) document.exitPointerLock();
}

function openEditor(bayId: string, compKey?: string) {
  mode = 'editor';
  screens.toggleHelp(false);
  if (input.locked) document.exitPointerLock();
  editor.open(bayId, compKey);
}

document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && mode === 'play' && input.lastDevice === 'kbm') openMenu();
});
renderer.domElement.addEventListener('click', () => {
  if (mode === 'play' && !input.locked) requestLock();
});
// Any click in the 3D view beside the customize panel closes it and goes back to walking around.
// The pointer isn't locked yet, so the same click never opens or closes anything in the scene.
renderer.domElement.addEventListener('mousedown', (e) => {
  if (mode !== 'editor') return;
  e.preventDefault();
  editor.close();
});

input.uiActive = () => mode !== 'play';
input.uiKey = (e) => {
  const inField = (e.target as HTMLElement)?.tagName === 'INPUT';
  if (inField) {
    if (e.code === 'Escape') (e.target as HTMLElement).blur();
    return e.code === 'Escape' || !e.code.startsWith('F');
  }
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
    if (mode === 'editor') editor.undo();
    else screens.toast(kitchen.undo() ? 'Undone' : 'Nothing to undo');
    e.preventDefault();
    return true;
  }
  const isMenuKey = input.keysFor('menu').includes(e.code);
  if (mode === 'start') {
    if (e.code === 'Enter' || e.code === 'Space') {
      enterPlay();
      return true;
    }
    return false;
  }
  if (mode === 'menu') {
    if (isMenuKey && performance.now() - menuOpenedAt > 300) {
      enterPlay();
      return true;
    }
  }
  if (mode === 'editor') {
    if (isMenuKey || input.keysFor('edit').includes(e.code)) {
      editor.close();
      e.preventDefault();
      return true;
    }
    if (e.code === 'Tab') {
      editor.switchTab(e.shiftKey ? -1 : 1);
      e.preventDefault();
      return true;
    }
  }
  const dirs: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  if (dirs[e.code]) {
    nav.ensure();
    nav.step(dirs[e.code]);
    e.preventDefault();
    return true;
  }
  if (e.code === 'Enter' && document.querySelector('.gp-focus')) {
    nav.activate();
    e.preventDefault();
    return true;
  }
  return true;
};

// ------------------------------------------------------------------ targeting
interface Target {
  bayId?: string;
  ix?: Interactable;
  compKey?: string;
  itemId?: string;
  mesh: THREE.Mesh;
}
const raycaster = new THREE.Raycaster();
raycaster.far = 5; // metres: how far away you can open, take or place things
const center = new THREE.Vector2(0, 0);
const pickList: THREE.Object3D[] = [];
let target: Target | null = null;

// Polygon offset: the target is drawn by a batch, whose depths can differ from this overlay's by a rounding error.
const hlMat = new THREE.MeshBasicMaterial({
  color: 0xffc46b, transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
});
const hl = new THREE.Mesh(new THREE.BufferGeometry(), hlMat);
hl.renderOrder = 5;

function visible(o: THREE.Object3D | null) {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

function pick(): Target | null {
  pickList.length = 0;
  pickList.push(room.occluder, ...room.pickables);
  for (const bay of kitchen.bays.values()) {
    for (const p of bay.pickables) pickList.push(p);
    for (const c of bay.compartments) if (c.group.visible) for (const ch of c.group.children) pickList.push(ch);
  }
  raycaster.setFromCamera(center, camera);
  for (const h of raycaster.intersectObjects(pickList, false)) {
    const o = h.object as THREE.Mesh;
    if (!visible(o)) continue;
    if (o === room.occluder) return null;
    const ud = o.userData;
    let it = ix.get(ud.interactableId);
    const bayId: string | undefined = ud.bayId ?? it?.bayId;
    const bay = bayId ? kitchen.bays.get(bayId) : undefined;
    let compKey: string | undefined = ud.compKey;
    if (bay && compKey && !it) it = bay.compartments.find((c) => c.key === compKey)?.openers[0];
    if (bay && !compKey && it) compKey = bay.compartments.find((c) => c.carrier === it || c.reveal.includes(it!) || c.openers.includes(it!))?.key;
    return { bayId, ix: it, compKey, itemId: ud.itemId, mesh: o };
  }
  return null;
}

function setHighlight(m: THREE.Mesh | null) {
  if (hl.parent !== m) {
    hl.removeFromParent();
    if (m) {
      hl.geometry = m.geometry;
      m.add(hl);
    }
  }
}

function cycleLayout(bayId: string, dir: number) {
  const bay = kitchen.bays.get(bayId);
  if (!bay) return;
  const list = configsFor(bay.spec);
  if (list.length < 2) return;
  const i = list.findIndex((c) => c.id === bay.config.id);
  const next = list[(i + dir + list.length) % list.length];
  const dropped = kitchen.setConfig(bayId, next.id);
  const note = dropped.length ? ` — ${dropped.length} item(s) set aside until a layout has room` : '';
  screens.toast(`${bay.spec.id}: ${next.name} (${(i + dir + list.length) % list.length + 1}/${list.length})${note}`, {
    label: 'Undo', fn: () => kitchen.undo(),
  });
  editor.refresh();
}

function updatePrompt() {
  const dev = input.lastDevice;
  const sch = settings.scheme;
  if (mode !== 'play' || !target) {
    screens.prompt.innerHTML = '';
    screens.crosshair.classList.remove('on');
    return;
  }
  screens.crosshair.classList.add('on');
  const bay = target.bayId ? kitchen.bays.get(target.bayId) : undefined;
  const parts: string[] = [];
  let what = '';
  if (target.itemId) what = `${ITEM_BY_ID.get(target.itemId)?.name}`;
  else if (bay) what = bay.spec.kind === 'counter' ? bay.spec.label : `${bay.spec.id}${bay.spec.kind !== 'shelf' ? ` · ${bay.config.name}` : ''}`;
  else if (target.bayId === 'REF') what = 'Refrigerator';
  if (target.ix) {
    const verb = target.ix.kind === 'spin' ? 'Spin' : ix.isOpen(target.ix) ? 'Close' : 'Open';
    parts.push(`<span>${keyHTML(sch, dev, 'interact')} ${verb} ${target.ix.label}</span>`);
  }
  if (bay) {
    const n = configsFor(bay.spec).length;
    parts.push(`<span>${keyHTML(sch, dev, 'edit')} ${bay.spec.kind === 'shelf' ? 'Edit shelf' : bay.spec.kind === 'counter' ? 'Set out items' : n > 1 ? 'Customize' : 'Contents'}</span>`);
    if (n > 1) parts.push(`<span>${keyHTML(sch, dev, 'prevLayout')} ${keyHTML(sch, dev, 'nextLayout')} Swap layout</span>`);
  }
  screens.prompt.innerHTML = `${what ? `<span class="what">${what}</span>` : ''}${parts.join('')}`;
}

// ------------------------------------------------------------------ actions
function doAction(a: Action) {
  if (a === 'help') return screens.toggleHelp();
  if (a === 'menu') {
    if (mode === 'play' && performance.now() - menuOpenedAt > 300) openMenu();
    return;
  }
  if (mode !== 'play') return;
  if (a === 'crouch' && settings.crouchToggle) player.crouching = !player.crouching;
  if (!target) return;
  if (a === 'interact' && target.ix) ix.toggle(target.ix);
  if (a === 'edit' && target.bayId && kitchen.bays.has(target.bayId)) openEditor(target.bayId, target.compKey);
  if ((a === 'prevLayout' || a === 'nextLayout') && target.bayId) cycleLayout(target.bayId, a === 'nextLayout' ? 1 : -1);
}

function handlePad(now: number) {
  const p = input.padPressed;
  const held = input.padHeld;
  if (input.padIndex === null) return;
  if (mode === 'play') {
    if (p.has(PAD.A) || p.has(PAD.RT)) doAction('interact');
    if (p.has(PAD.X)) doAction('edit');
    if (p.has(PAD.LB)) doAction('prevLayout');
    if (p.has(PAD.RB)) doAction('nextLayout');
    if (p.has(PAD.B) && settings.crouchToggle) player.crouching = !player.crouching;
    if (p.has(PAD.Y) || p.has(PAD.BACK)) screens.toggleHelp();
    if (p.has(PAD.START)) openMenu();
    return;
  }
  // UI navigation
  if (input.lastDevice === 'pad') nav.ensure();
  const ly = input.moveY;
  const lx = input.moveX;
  nav.move('up', now, held.has(PAD.UP) || ly > 0.6);
  nav.move('down', now, held.has(PAD.DOWN) || ly < -0.6);
  nav.move('left', now, held.has(PAD.LEFT) || lx < -0.6);
  nav.move('right', now, held.has(PAD.RIGHT) || lx > 0.6);
  if (input.lookY) {
    const body = (mode === 'editor' ? editor.el.querySelector('.body') : screens.menu.querySelector('.card')) as HTMLElement | null;
    body?.scrollBy(0, input.lookY * 14);
  }
  if (p.has(PAD.A)) {
    if (mode === 'start' && !document.querySelector('.gp-focus')) enterPlay();
    else nav.activate();
  }
  if (p.has(PAD.B)) {
    if (mode === 'editor') editor.close();
    else if (mode === 'menu') enterPlay();
  }
  if (p.has(PAD.START)) {
    if (mode === 'editor') editor.close();
    else enterPlay();
  }
  if (mode === 'editor') {
    if (p.has(PAD.LB)) editor.switchTab(-1);
    if (p.has(PAD.RB)) editor.switchTab(1);
    if (p.has(PAD.Y)) editor.undo();
  }
}

kitchen.onChange = () => {
  if (mode !== 'editor') editor.refresh();
};

// ------------------------------------------------------------------ loop
let last = performance.now();
let frames = 0;
let fpsT = 0;
let viewShift = 0;

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  input.pollPad();

  for (const a of input.takePresses()) doAction(a);
  handlePad(now);

  if (mode === 'play') {
    const inv = settings.invertY ? -1 : 1;
    const curve = (v: number) => Math.sign(v) * Math.abs(v) ** 1.6;
    player.yaw -= input.mouseDX * 0.0022 * settings.mouseSens;
    player.pitch -= input.mouseDY * 0.0022 * settings.mouseSens * inv;
    player.yaw -= curve(input.lookX) * 2.8 * dt * settings.padLookSens;
    player.pitch -= curve(input.lookY) * 2.1 * dt * settings.padLookSens * inv;
    player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch));
    let mx = input.moveX;
    let my = input.moveY;
    if (input.held('forward')) my += 1;
    if (input.held('back')) my -= 1;
    if (input.held('right')) mx += 1;
    if (input.held('left')) mx -= 1;
    if (!settings.crouchToggle) player.crouching = input.held('crouch') || input.padHeld.has(PAD.B);
    const sprint = input.held('sprint') || input.padHeld.has(PAD.LT) || input.padHeld.has(PAD.L3);
    player.update(dt, mx, my, sprint);
  } else {
    player.update(dt, 0, 0, false);
  }
  input.mouseDX = input.mouseDY = 0;

  camera.position.set(player.x * IN, player.eye * IN, -player.y * IN);
  camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');

  // Keep the edited cabinet visible beside the side panel.
  const panelW = editor.isOpen ? editor.el.getBoundingClientRect().width : 0;
  const want = panelW && window.innerWidth - panelW > 240 ? panelW / 2 : 0;
  viewShift += (want - viewShift) * (1 - Math.exp(-dt * 10));
  if (viewShift > 0.5) camera.setViewOffset(window.innerWidth, window.innerHeight, viewShift, 0, window.innerWidth, window.innerHeight);
  else if (camera.view) camera.clearViewOffset();

  const moving = ix.update(dt);
  kitchen.updateVisibility();
  scene.updateMatrixWorld();
  // Shadows are rendered only when something changed: a door or drawer moving, or a batch rebuilt.
  if (batcher.sync(world) || moving) lighting.invalidateShadows();
  // New shaders compile in the background (after the batches above, so theirs are included) while the last frame stays up.
  if (compileWanted && !compiling) {
    compileWanted = false;
    compiling = lighting.compile(camera).then(() => {
      compiling = null;
    });
  }
  const holding = compiling !== null;
  if (envCaptureAt && now > envCaptureAt && !holding) {
    envCaptureAt = 0;
    lighting.captureEnvironment();
  }
  screens.setBusy(holding || compileWanted || envCaptureAt !== 0);

  if (mode === 'play') {
    target = pick();
    setHighlight(target ? target.mesh : null);
  } else {
    target = null;
    setHighlight(null);
  }
  updatePrompt();
  screens.resume.hidden = !(mode === 'play' && !input.locked && input.lastDevice === 'kbm');
  screens.hint.innerHTML =
    mode === 'play'
      ? `${keyHTML(settings.scheme, input.lastDevice, 'help')} help · ${input.lastDevice === 'pad' ? '<kbd>Start</kbd>' : '<kbd>Esc</kbd>'} menu${player.crouching ? ' · crouching' : ''}`
      : '';

  // Count a whole frame's draws (Ultra makes several renders per frame; three would reset the counts on each).
  renderer.info.autoReset = false;
  renderer.info.reset();
  if (holding) {
    /* keep showing the last frame */
  } else if (settings.quality === 'ultra' && ultra) ultra.render();
  else renderer.render(scene, camera);

  frames++;
  fpsT += dt;
  if (fpsT > 0.5) {
    screens.fps.textContent = `${Math.round(frames / fpsT)} fps · ${renderer.info.render.calls} draws`;
    frames = 0;
    fpsT = 0;
  }
  requestAnimationFrame(frame);
}

// Handy for debugging from the console.
Object.assign(window, { __app: { kitchen, player, ix, camera, scene, renderer, editor, batcher, lighting, world, screens, enterPlay, openEditor, configsFor, nav, input, applyStyle, encodeShare, decodeShare, loadTimes } });

await loadStep('Rendering', 0.95);
frame(performance.now()); // the first frame, which then keeps the loop going
loadDone();

loadSharedFromUrl();
window.addEventListener('hashchange', loadSharedFromUrl);
