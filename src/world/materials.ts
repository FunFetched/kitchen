import * as THREE from 'three';
import { HW_FINISHES, finishById, materialOf } from '../cabinets/bellmont';

function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Deterministic PRNG so textures are stable between loads.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Grain: near-white so it can tint any wood color. One repeat = 24" (UVs are in inches/24). */
const grainTex = canvasTex(256, (g, s) => {
  const r = rng(7);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, s, s);
  // Seamless: every wobble completes whole periods across the canvas, and lines wrap top/bottom.
  for (let i = 0; i < 90; i++) {
    const y = r() * s;
    const a = 0.02 + r() * 0.045;
    const k = 1 + (i % 3);
    const ph = r() * Math.PI * 2;
    g.strokeStyle = `rgba(60,35,10,${a})`;
    g.lineWidth = 0.5 + r() * 2.2;
    for (const oy of [-s, 0, s]) {
      g.beginPath();
      for (let x = 0; x <= s; x += 8) {
        const yy = y + oy + Math.sin((x / s) * Math.PI * 2 * k + ph) * 3;
        if (x === 0) g.moveTo(x, yy);
        else g.lineTo(x, yy);
      }
      g.stroke();
    }
  }
});

/** Floor planks: 6" wide boards. One repeat = 48" (8 boards). */
const floorTex = canvasTex(512, (g, s) => {
  const r = rng(3);
  const boards = 8;
  const bw = s / boards;
  for (let i = 0; i < boards; i++) {
    let y = -r() * s;
    while (y < s) {
      const len = s * (0.45 + r() * 0.6);
      // Muted, slightly browner oak tone: darker and less saturated than the fir trim.
      const l = 35 + r() * 10;
      g.fillStyle = `hsl(${32 + r() * 4}, ${20 + r() * 6}%, ${l}%)`;
      g.fillRect(i * bw, y, bw, len);
      for (let k = 0; k < 10; k++) {
        g.strokeStyle = `rgba(70,40,15,${0.05 + r() * 0.08})`;
        g.lineWidth = 1;
        const x = i * bw + r() * bw;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 4, y + len);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,22,8,0.35)';
      g.fillRect(i * bw, y, bw, 1.5);
      y += len;
    }
    g.fillStyle = 'rgba(40,22,8,0.35)';
    g.fillRect(i * bw, 0, 1.5, s);
  }
});

// Boards are drawn running along the canvas v axis; rotate so they run east–west (plan X).
floorTex.center.set(0.5, 0.5);
floorTex.rotation = Math.PI / 2;

/** Subway tile 3"x6" with grout: grass green nudged toward blue. One repeat = 12" (2 rows x 2 tiles). */
const tileTex = canvasTex(256, (g, s) => {
  const r = rng(11);
  g.fillStyle = '#e6e6e0';
  g.fillRect(0, 0, s, s);
  const rows = 4;
  const th = s / rows;
  const tw = th * 2;
  for (let row = 0; row < rows; row++) {
    const off = row % 2 ? tw / 2 : 0;
    for (let x = -tw; x < s + tw; x += tw) {
      const l = 80 + r() * 4;
      g.fillStyle = `hsl(${146 + r() * 8}, ${20 + r() * 8}%, ${l}%)`;
      g.fillRect(x + off + 2, row * th + 2, tw - 4, th - 4);
    }
  }
});

/** Tongue-and-groove fir ceiling: 6" boards with V-grooves and staggered butt joints. One repeat = 48". */
const ceilTex = canvasTex(512, (g, s) => {
  const r = rng(21);
  const boards = 8;
  const bw = s / boards;
  for (let i = 0; i < boards; i++) {
    let y = -r() * s;
    while (y < s) {
      const len = s * (0.6 + r() * 0.8);
      g.fillStyle = `hsl(${26 + r() * 5}, ${44 + r() * 8}%, ${62 + r() * 8}%)`;
      g.fillRect(i * bw, y, bw, len);
      for (let k = 0; k < 12; k++) {
        g.strokeStyle = `rgba(110,55,20,${0.06 + r() * 0.1})`;
        g.lineWidth = 0.6 + r() * 1.4;
        const x = i * bw + 3 + r() * (bw - 6);
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + (r() - 0.5) * 6, y + len * 0.33, x + (r() - 0.5) * 6, y + len * 0.66, x + (r() - 0.5) * 4, y + len);
        g.stroke();
      }
      g.fillStyle = 'rgba(70,35,12,0.3)';
      g.fillRect(i * bw, y, bw, 1.2);
      y += len;
    }
    g.fillStyle = 'rgba(55,28,10,0.6)';
    g.fillRect(i * bw, 0, 2.2, s);
    g.fillStyle = 'rgba(255,235,200,0.25)';
    g.fillRect(i * bw + 2.2, 0, 1, s);
  }
});
// Boards are drawn along the canvas v axis, which the ceiling maps to plan Y (across the room); rotate them a quarter
// turn so they run the length of the room (plan X), parallel to the floorboards and the track rails.
ceilTex.center.set(0.5, 0.5);
ceilTex.rotation = Math.PI / 2;

/** Quartz: soft off-white with faint speckle. */
const quartzTex = canvasTex(256, (g, s) => {
  const r = rng(5);
  g.fillStyle = '#f3f1ec';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(120,115,105,${r() * 0.22})`;
    g.fillRect(r() * s, r() * s, 1 + r() * 1.5, 1 + r() * 1.5);
  }
});

const slateTex = canvasTex(256, (g, s) => {
  const r = rng(9);
  const n = 2;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      g.fillStyle = `hsl(210, 6%, ${26 + r() * 8}%)`;
      g.fillRect((i * s) / n + 2, (j * s) / n + 2, s / n - 4, s / n - 4);
    }
});

// Dithering hides 8-bit banding in smooth gradients such as the sconces' light pools on the walls.
const std = (color: number, rough = 0.8, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, dithering: true, ...extra });

export const MAT = {
  finish: std(0xc79461, 0.6, 0, { map: grainTex }),
  /** Same finish with the grain forced to run horizontally (Terra, Modena). */
  finishH: std(0xc79461, 0.6, 0, { map: grainTex }),
  /** Glaze / shadow line in a door's profile. */
  finishDeep: std(0x9a7048, 0.7),
  /** Metal-sided (LEGRA-style) drawer boxes. */
  boxMetal: std(0x8d8f91, 0.45, 0.55),
  interior: std(0xe9e1d2, 0.75),
  edge: std(0xd8cdb8, 0.8),
  metal: std(0x2b2724, 0.35, 0.8), // bronze/black pulls
  /** Steel Lighting Co. Hawthorne sconces: dome, gooseneck and backplate powder-coated in the cabinet finish's
   *  colour (no grain; set with the finish in setFinish)… */
  sconce: std(0xc79461, 0.5, 0.05),
  /** …and a brass interior. */
  sconceInterior: std(0xc9a063, 0.35, 1),
  counter: std(0xffffff, 0.35, 0, { map: quartzTex }),
  dark: std(0x1d1d1f, 0.7),
  steel: std(0xc4c7ca, 0.32, 0.85),
  /** Satin (brushed) stainless for the sink: less mirror-like than `steel`, so its walls, floor and divider
   * read by their shading instead of all reflecting the same room. */
  sinkSteel: std(0xb7babd, 0.42, 0.55),
  steelDark: std(0x8e9296, 0.4, 0.7),
  blackGlass: std(0x0b0c0e, 0.12, 0.2),
  glass: new THREE.MeshStandardMaterial({
    color: 0xcfe6f2, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false,
  }),
  fir: std(0xcd935c, 0.6, 0, { map: grainTex }),
  butcher: std(0xc9955e, 0.55, 0, { map: grainTex }),
  wall: std(0xf1eee8, 0.92),
  ceiling: std(0xffffff, 0.7, 0, { map: ceilTex }),
  floor: std(0xffffff, 0.7, 0, { map: floorTex }),
  tile: std(0xffffff, 0.28, 0, { map: tileTex }),
  slate: std(0xffffff, 0.8, 0, { map: slateTex }),
  white: std(0xf4f4f2, 0.5),
  frame: std(0x2d2a27, 0.6, 0.2), // dark window/door frames
  doorPaint: std(0xe8e4dc, 0.7),
  fabric: std(0x8c8f94, 0.95),
  fabric2: std(0x7b7f86, 0.95),
  leather: std(0x7a4b2d, 0.6),
  rug: std(0xb9a98f, 1.0),
  wood: std(0x8a5f3c, 0.6, 0, { map: grainTex }),
  iron: std(0x262626, 0.6, 0.4),
  ground: std(0x6f8f4e, 1.0),
  foliage: std(0x3f6a35, 1.0),
  bark: std(0x5a4330, 1.0),
  liner: std(0xf2f4f5, 0.4),
  emissive: new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffe2b0, emissiveIntensity: 1.2 }),
  /** Flames and embers in the wood stove. */
  fire: new THREE.MeshStandardMaterial({ color: 0x1a0800, emissive: 0xff5a12, emissiveIntensity: 0.85 }),
  /** The wood stove's door glass: lightly smoked, so the fire shows through it. */
  stoveGlass: new THREE.MeshStandardMaterial({
    color: 0x18130f, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false,
  }),
  /** Sconce bulbs: their glow follows the Sconces setting (see lighting.ts). */
  sconceBulb: new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffe2b0, emissiveIntensity: 1.2 }),
  /** Track-light lenses: their glow follows the Track lights setting (see lighting.ts). */
  trackLens: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, emissive: 0xffe4c0, emissiveIntensity: 1.6, roughness: 0.3 }),
  /** Can-light lenses in the soffit over the fir shelves: their glow follows the Can lights setting. */
  canLens: new THREE.MeshStandardMaterial({ color: 0xf4f1ea, emissive: 0xffdcb4, emissiveIntensity: 1.8, roughness: 0.3 }),
  /** Under-shelf LED strip diffusers: their glow follows the Shelf LEDs setting. */
  ledStrip: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe6c8, emissiveIntensity: 2.2, roughness: 0.4 }),
  item: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 }),
  /** Vertex-coloured and fully matte, for animals (the deer outside). */
  fur: std(0xffffff, 0.95, 0, { vertexColors: true }),
};
export type MatKey = keyof typeof MAT;
for (const [k, m] of Object.entries(MAT)) m.name = k;

/** Apply a Bellmont finish (id, or a legacy finish id) to the cabinet fronts. */
export function setFinish(id: string) {
  const f = finishById(id);
  const m = materialOf(f);
  const want = m.grain ? grainTex : null;
  // The wall sconces are powder-coated to match the cabinets' colour.
  MAT.sconce.color.setHex(f.color);
  for (const mat of [MAT.finish, MAT.finishH]) {
    mat.color.setHex(f.color);
    mat.roughness = m.roughness;
    if (mat.map !== want) {
      mat.map = want;
      mat.needsUpdate = true;
    }
  }
  // Glazed finishes settle the glaze into the profile; others get a slightly darker shadow line.
  if (f.glaze !== undefined) MAT.finishDeep.color.setHex(f.glaze);
  else MAT.finishDeep.color.setHex(f.color).multiplyScalar(0.78);
  MAT.finishDeep.roughness = Math.max(0.5, m.roughness);
}

/** Pulls and knobs. */
export function setHardware(id: string) {
  const h = HW_FINISHES.find((x) => x.id === id) ?? HW_FINISHES[0];
  MAT.metal.color.setHex(h.color);
  MAT.metal.roughness = h.rough;
  MAT.metal.metalness = h.metal;
}

/** Materials whose texture is wood grain: UVs follow each piece's long axis. */
export const GRAIN = new Set<MatKey>(['finish', 'finishH', 'fir', 'butcher', 'wood']);
/** Grain materials whose grain always runs along x (horizontally across a front). */
export const GRAIN_X = new Set<MatKey>(['finishH']);

/** UV scale (inches per texture repeat) for each textured material. */
export const UV_SCALE: Partial<Record<MatKey, number>> = {
  finish: 30,
  finishH: 30,
  fir: 30,
  butcher: 30,
  wood: 30,
  floor: 48,
  ceiling: 48,
  tile: 12,
  counter: 40,
  slate: 24,
};
