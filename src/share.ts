import { BAYS } from './plan';
import type { Design } from './state';
import type { BayState } from './cabinets/bay';
import type { CabinetStyle } from './cabinets/bellmont';

/**
 * Share links: the design (layouts, contents, set-aside items, cabinet spec) as compact JSON,
 * deflate-compressed and base64url-encoded into the URL hash (#d=...). The hash never reaches a server.
 * Bays still at their drawn layout with nothing in them are left out to keep links short.
 */
interface Packed {
  v: 1;
  f?: string;
  /** Door style, pull style, hardware finish, drawer boxes. */
  s?: [string, string, string, string];
  b: Record<string, [string, Record<string, string[]>?, string[]?]>;
}

const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, t: CompressionStream | DecompressionStream) {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(t);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function encodeShare(design: Design, style: CabinetStyle): Promise<string> {
  const b: Packed['b'] = {};
  for (const [id, st] of Object.entries(design.bays)) {
    const spec = BAYS.find((x) => x.id === id);
    const hasItems = Object.values(st.contents).some((l) => l.length) || (st.overflow?.length ?? 0) > 0;
    if (spec && st.config === spec.defaultConfig && !hasItems) continue;
    const entry: Packed['b'][string] = [st.config];
    if (hasItems) entry.push(st.contents);
    if (st.overflow?.length) entry.push(st.overflow);
    b[id] = entry;
  }
  const json = JSON.stringify({ v: 1, f: style.finish, s: [style.door, style.pull, style.hw, style.box], b } satisfies Packed);
  return b64url(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
}

export async function decodeShare(code: string): Promise<{ design: Design; style?: Partial<CabinetStyle> }> {
  const json = new TextDecoder().decode(await pipe(unb64url(code), new DecompressionStream('deflate-raw')));
  const p = JSON.parse(json) as Packed;
  if (p.v !== 1 || typeof p.b !== 'object') throw new Error('unrecognised share link');
  const bays: Record<string, BayState> = {};
  for (const spec of BAYS) {
    const e = p.b[spec.id];
    bays[spec.id] = e
      ? { config: String(e[0]), contents: e[1] ?? {}, ...(e[2]?.length ? { overflow: e[2] } : {}) }
      : { config: spec.defaultConfig, contents: {} };
  }
  const style: Partial<CabinetStyle> = {};
  if (p.f) style.finish = p.f;
  if (Array.isArray(p.s)) [style.door, style.pull, style.hw, style.box] = p.s as [string, CabinetStyle['pull'], string, CabinetStyle['box']];
  return { design: { version: 1, bays }, style };
}

/** The share code in the current URL, if any. */
export function shareCodeInUrl(): string | null {
  const m = location.hash.match(/[#&]d=([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

export function shareUrl(code: string) {
  return `${location.origin}${location.pathname}${location.search}#d=${code}`;
}
