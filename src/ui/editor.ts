import type { Kitchen } from '../kitchen';
import type { Interactions } from '../interact';
import { Bay, type Compartment } from '../cabinets/bay';
import { bandHeight, configsFor, type CabConfig } from '../cabinets/configs';
import { COMP_KIND_LABEL, compPrep } from '../cabinets/types';
import { CATEGORIES, ITEMS, ITEM_BY_ID, type CategoryId } from '../items/catalog';
import { canAdd, usage } from '../items/pack';
import { fmtIn } from '../units';
import type { SpatialNav } from './nav';

type Toast = (msg: string, action?: { label: string; fn: () => void }) => void;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const catColor = (id: string) => CATEGORIES.find((c) => c.id === id)?.color ?? '#888';

export class Editor {
  readonly el: HTMLElement;
  bayId: string | null = null;
  tab: 'layout' | 'contents' = 'contents';
  compKey: string | null = null;
  cat: CategoryId | 'all' = 'all';
  search = '';
  showAll = false;
  onClose?: () => void;

  constructor(private kitchen: Kitchen, private ix: Interactions, private toast: Toast, private nav: SpatialNav, private hints: () => string) {
    this.el = document.createElement('aside');
    this.el.id = 'editor';
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this.onClick(e));
    this.el.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.classList.contains('search')) {
        this.search = t.value;
        this.renderCatalog();
      }
    });
  }

  get isOpen() {
    return this.bayId !== null;
  }

  get bay(): Bay | undefined {
    return this.bayId ? this.kitchen.bays.get(this.bayId) : undefined;
  }

  get comp(): Compartment | undefined {
    return this.bay?.compartments.find((c) => c.key === this.compKey);
  }

  open(bayId: string, compKey?: string, tab?: 'layout' | 'contents') {
    this.bayId = bayId;
    const bay = this.bay!;
    this.compKey = compKey && bay.compartments.some((c) => c.key === compKey) ? compKey : bay.compartments[0]?.key ?? null;
    this.tab = tab ?? (configsFor(bay.spec).length > 1 && !compKey ? 'layout' : 'contents');
    if (!bay.compartments.length) this.tab = 'layout';
    this.search = '';
    this.el.classList.add('open');
    this.render();
    this.revealSelected();
    this.nav.clear();
  }

  close() {
    if (!this.isOpen) return;
    this.bayId = null;
    this.el.classList.remove('open');
    this.nav.clear();
    this.onClose?.();
  }

  switchTab(dir: number) {
    const tabs = this.availableTabs();
    const i = tabs.indexOf(this.tab);
    this.tab = tabs[(i + dir + tabs.length) % tabs.length];
    this.render();
  }

  private availableTabs(): ('layout' | 'contents')[] {
    const bay = this.bay;
    if (!bay) return ['contents'];
    const t: ('layout' | 'contents')[] = [];
    if (configsFor(bay.spec).length > 1) t.push('layout');
    if (bay.compartments.length) t.push('contents');
    return t.length ? t : ['layout'];
  }

  private revealSelected() {
    const c = this.comp;
    if (!c) return;
    for (const r of c.reveal) this.ix.setOpen(r, true);
  }

  private onClick(e: MouseEvent) {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn || !this.bayId) return;
    const act = btn.dataset.act!;
    const v = btn.dataset.v ?? '';
    const bayId = this.bayId;
    const focusKey = btn.dataset.key ?? null;
    switch (act) {
      case 'close':
        return this.close();
      case 'tab':
        this.tab = v as 'layout' | 'contents';
        break;
      case 'cfg': {
        const before = this.bay!.config;
        const dropped = this.kitchen.setConfig(bayId, v);
        const cfg = this.bay!.config;
        this.compKey = this.bay!.compartments[0]?.key ?? null;
        if (before.id !== cfg.id) {
          if (dropped.length) {
            this.toast(`${cfg.name}: ${dropped.length} item${dropped.length > 1 ? 's' : ''} set aside — they return when a layout has room`, {
              label: 'Undo', fn: () => this.undo(),
            });
          } else this.toast(`${this.bay!.spec.id} → ${cfg.name}`);
        }
        break;
      }
      case 'comp':
        this.compKey = v;
        this.revealSelected();
        break;
      case 'add': {
        const ok = this.kitchen.addItem(bayId, this.compKey!, v);
        if (!ok) this.toast('That no longer fits.');
        this.revealSelected();
        break;
      }
      case 'place': {
        const id = this.bay!.overflow[Number(v)];
        if (id && !this.kitchen.addItem(bayId, this.compKey!, id, true)) this.toast("It doesn't fit there.");
        this.revealSelected();
        break;
      }
      case 'discard':
        this.kitchen.discardOverflow(bayId);
        break;
      case 'rm':
        this.kitchen.removeItem(bayId, this.compKey!, Number(v));
        break;
      case 'up':
      case 'down':
        this.kitchen.moveItem(bayId, this.compKey!, Number(v), act === 'up' ? -1 : 1);
        break;
      case 'fill': {
        const n = this.kitchen.fillTypical(bayId, this.compKey!);
        this.toast(n ? `Added ${n} typical item${n > 1 ? 's' : ''}` : 'Nothing typical fits here');
        this.revealSelected();
        break;
      }
      case 'empty':
        this.kitchen.emptyComp(bayId, this.compKey!);
        break;
      case 'undo':
        this.undo();
        return;
      case 'cat':
        this.cat = v as CategoryId | 'all';
        break;
      case 'showall':
        this.showAll = !this.showAll;
        break;
      default:
        return;
    }
    this.render();
    if (focusKey) this.nav.restore(focusKey);
  }

  undo() {
    const label = this.kitchen.undo();
    if (label) this.toast(`Undid: ${label}`);
    if (this.bay && !this.bay.compartments.some((c) => c.key === this.compKey)) this.compKey = this.bay.compartments[0]?.key ?? null;
    if (this.isOpen) this.render();
  }

  /** Re-render if something changed elsewhere (e.g. quick-swap while open). */
  refresh() {
    if (!this.isOpen) return;
    if (!this.bay!.compartments.some((c) => c.key === this.compKey)) this.compKey = this.bay!.compartments[0]?.key ?? null;
    const k = this.nav.key;
    this.render();
    this.nav.restore(k);
  }

  // ------------------------------------------------------------------ rendering

  render() {
    const bay = this.bay;
    if (!bay) return;
    const scroll = this.el.querySelector('.body')?.scrollTop ?? 0;
    const tabs = this.availableTabs();
    if (!tabs.includes(this.tab)) this.tab = tabs[0];
    const spec = bay.spec;
    const sub = `${fmtIn(bay.W)} W × ${fmtIn(bay.D)} D · ${bay.kindLabel.toLowerCase()}${spec.kind !== 'shelf' && spec.kind !== 'counter' ? ` · ${bay.config.name}` : ''}`;
    this.el.innerHTML = `
      <header>
        <div class="title"><h3>${esc(spec.label)}</h3><button data-act="close" data-key="close" title="Close">✕</button></div>
        <div class="sub">${esc(sub)}${spec.note ? `<br>${esc(spec.note)}` : ''}</div>
        ${tabs.length > 1 ? `<div class="tabs">${tabs
          .map((t) => `<button data-act="tab" data-v="${t}" data-key="tab:${t}" class="${t === this.tab ? 'on' : ''}">${t === 'layout' ? 'Layout' : 'Contents'}</button>`)
          .join('')}</div>` : ''}
      </header>
      <div class="body">${this.tab === 'layout' ? this.layoutHTML(bay) : this.contentsHTML(bay)}</div>
      <footer>${this.hints()}${this.kitchen.canUndo ? ` <button data-act="undo" data-key="undo" style="margin-left:auto;padding:0.125rem 0.5625rem">Undo</button>` : ''}</footer>`;
    const body = this.el.querySelector('.body');
    if (body) body.scrollTop = scroll;
    if (this.tab === 'contents') this.renderCatalog();
  }

  private layoutHTML(bay: Bay) {
    const cfgs = configsFor(bay.spec);
    if (cfgs.length <= 1) {
      return `<p class="muted">This is a fixed appliance — its layout is set by the drawings. Use <b>Contents</b> to stock its drawer.</p>`;
    }
    const intro =
      bay.spec.kind === 'table'
        ? 'The island is owner-furnished and open underneath — no cabinets. Choose whether it gets a lower shelf.'
        : bay.spec.tags?.includes('corner')
          ? `This ${fmtIn(bay.W)} opening sits beside a ${fmtIn(bay.spec.blind ?? 0)} dead corner. Corner layouts reach into it; the others leave it sealed.`
          : `Configurations that fit this ${fmtIn(bay.W)} opening.`;
    return `<p class="muted">${intro} Items are re-homed automatically when the layout changes.</p>
      <div class="cfg-grid">${cfgs
        .map((c) => `<button class="cfg ${c.id === bay.config.id ? 'on' : ''}" data-act="cfg" data-v="${c.id}" data-key="cfg:${c.id}" ${c.id === bay.config.id ? 'data-autofocus' : ''}>
          ${configSVG(bay, c)}
          <span class="n">${esc(c.name)}</span>
          ${c.id === bay.config.id ? '<span class="cur">● Current</span>' : ''}
          ${c.acc ? `<span class="acc">Bellmont · ${esc(c.acc)}</span>` : ''}
          <span class="b">${esc(c.blurb)}</span></button>`)
        .join('')}</div>`;
  }

  private contentsHTML(bay: Bay) {
    const comps = bay.compartments;
    if (!comps.length) return '<p class="muted">No storage here.</p>';
    const c = this.comp ?? comps[0];
    this.compKey = c.key;
    const list = comps
      .map((x) => {
        const u = Math.round(usage(x.space, x.placed) * 100);
        return `<button class="comp ${x.key === c.key ? 'on' : ''}" data-act="comp" data-v="${x.key}" data-key="comp:${x.key}" ${x.key === c.key ? 'data-autofocus' : ''}>
          <span class="l">${esc(x.label)}</span><span class="n">${x.items.length} item${x.items.length === 1 ? '' : 's'}</span>
          <span class="d">${COMP_KIND_LABEL[x.space.kind]} · ${Bay.describe(x)}</span>
          <span class="bar"><i style="width:${u}%"></i></span></button>`;
      })
      .join('');
    const items = c.items
      .map((id, i) => {
        const it = ITEM_BY_ID.get(id)!;
        return `<div class="item-in"><span class="dot" style="background:${catColor(it.cat)}"></span><span>${esc(it.name)}</span>
          <button data-act="up" data-v="${i}" data-key="up:${i}" ${i === 0 ? 'disabled' : ''} title="Move earlier">▲</button>
          <button data-act="down" data-v="${i}" data-key="down:${i}" ${i === c.items.length - 1 ? 'disabled' : ''} title="Move later">▼</button>
          <button data-act="rm" data-v="${i}" data-key="rm:${i}" title="Remove">✕</button></div>`;
      })
      .join('');
    const aside = bay.overflow.length
      ? `<div class="section-h"><span>Set aside — didn't fit this layout</span><button data-act="discard" data-key="discard">Discard</button></div>
        <div class="items-in">${bay.overflow
          .map((id, i) => {
            const it = ITEM_BY_ID.get(id)!;
            const st = canAdd(c.space, c.items, id);
            return `<div class="item-in" style="grid-template-columns:0.625rem 1fr auto"><span class="dot" style="background:${catColor(it.cat)}"></span><span>${esc(it.name)}</span>
              <button data-act="place" data-v="${i}" data-key="place:${i}" ${st.ok ? '' : `disabled title="${esc(st.msg)}"`}>Put in ${esc(c.label.toLowerCase())}</button></div>`;
          })
          .join('')}</div>`
      : '';
    return `
      <div class="comp-list">${list}</div>${aside}
      <div class="section-h"><span>${compPrep(c.space.kind) === 'on' ? 'On' : 'In'} the ${esc(c.label.toLowerCase())}</span>
        <span class="row"><button data-act="fill" data-key="fill">Fill typical</button><button data-act="empty" data-key="empty" ${c.items.length ? '' : 'disabled'}>Empty</button></span></div>
      <div class="items-in">${items || '<span class="muted">Empty. Pick items below — only things that suit this space are listed.</span>'}</div>
      <div class="section-h"><span>${compPrep(c.space.kind) === 'on' ? 'Set out on' : 'Add to'} this ${COMP_KIND_LABEL[c.space.kind]}</span></div>
      <input class="search" data-key="search" placeholder="Search items…" value="${esc(this.search)}" />
      <div class="chips">
        <button data-act="cat" data-v="all" data-key="cat:all" class="${this.cat === 'all' ? 'on' : ''}">All</button>
        ${CATEGORIES.map((k) => `<button data-act="cat" data-v="${k.id}" data-key="cat:${k.id}" class="${this.cat === k.id ? 'on' : ''}">${esc(k.name)}</button>`).join('')}
      </div>
      <label class="check"><button data-act="showall" data-key="showall" style="padding:0.0625rem 0.4375rem">${this.showAll ? '☑' : '☐'}</button> Also show items that don't belong ${compPrep(c.space.kind)} a ${COMP_KIND_LABEL[c.space.kind]}</label>
      <div class="catalog"></div>`;
  }

  private renderCatalog() {
    const host = this.el.querySelector('.catalog');
    const c = this.comp;
    if (!host || !c) return;
    const q = this.search.trim().toLowerCase();
    const rows: string[] = [];
    let hidden = 0;
    const sorted = ITEMS.filter((it) => (this.cat === 'all' || it.cat === this.cat) && (!q || it.name.toLowerCase().includes(q)))
      .map((it) => ({ it, st: canAdd(c.space, c.items, it.id) }))
      .sort((a, b) => Number(b.st.ok) - Number(a.st.ok));
    for (const { it, st } of sorted) {
      if (!st.ok && st.reason === 'kind' && !this.showAll) {
        hidden++;
        continue;
      }
      const dims = `${fmtIn(it.w)}×${fmtIn(it.d)}×${fmtIn(it.h)}`;
      rows.push(`<button class="cat-item ${st.ok ? '' : 'no'}" data-act="add" data-v="${it.id}" data-key="item:${it.id}" ${st.ok ? '' : 'disabled'}>
        <span class="dot" style="background:${catColor(it.cat)}"></span>
        <span>${esc(it.name)} <span class="dims">${dims}</span></span>
        <span class="add">${st.ok ? '+' : ''}</span>
        ${st.ok ? '' : `<span class="why">${esc(st.msg)}</span>`}</button>`);
    }
    host.innerHTML =
      (rows.join('') || '<span class="muted">Nothing in this category belongs here.</span>') +
      (hidden ? `<span class="muted" style="margin-top:0.375rem">${hidden} item${hidden > 1 ? 's' : ''} hidden — they don't belong ${compPrep(c.space.kind)} a ${COMP_KIND_LABEL[c.space.kind]}.</span>` : '');
  }
}

/** Front-elevation sketch of a configuration, in inches. */
export function configSVG(bay: Bay, cfg: CabConfig): string {
  const isCorner = cfg.rows.some((r) => r.t === 'corner');
  const W = isCorner ? bay.W + (bay.spec.blind ?? 0) : bay.W;
  const H = bandHeight(bay.spec);
  const pad = 1.5;
  const fixed = cfg.rows.reduce((s, r) => s + (r.h === 'rest' ? 0 : r.h), 0);
  const nRest = cfg.rows.filter((r) => r.h === 'rest').length || 1;
  const restH = (H - fixed) / nRest;
  const sw = Math.max(W, H) / 110;
  const out: string[] = [];
  const rect = (x: number, y: number, w: number, h: number, fill = 'rgba(240,182,90,0.18)', dash = '') =>
    out.push(`<rect x="${x + pad}" y="${y + pad}" width="${w}" height="${h}" fill="${fill}" stroke="#d8d4cc" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ''} rx="${sw}"/>`);
  const line = (x1: number, y1: number, x2: number, y2: number, color = '#d8d4cc', dash = '', w = sw) =>
    out.push(`<line x1="${x1 + pad}" y1="${y1 + pad}" x2="${x2 + pad}" y2="${y2 + pad}" stroke="${color}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''}/>`);
  const g = 0.4;
  let y = 0;
  const hb = (cx: number, cy: number, len: number) => line(cx - len / 2, cy, cx + len / 2, cy, '#f0b65a', '', sw * 2.2);
  const vb = (cx: number, cy: number, len: number) => line(cx, cy - len / 2, cx, cy + len / 2, '#f0b65a', '', sw * 2.2);
  for (const r of cfg.rows) {
    const h = r.h === 'rest' ? restH : r.h;
    const y0 = y;
    const y1 = y + h;
    const hlen = Math.min(W * 0.4, 12);
    const topHandle = h <= 8 ? (y0 + y1) / 2 : y0 + 2.5;
    switch (r.t) {
      case 'drawer':
      case 'tipout':
        rect(g, y0 + g, W - 2 * g, h - 2 * g);
        hb(W / 2, topHandle, hlen);
        if (r.t === 'drawer' && r.pegs) {
          for (let x = 4; x < W - 2; x += 5) for (const f of [0.55, 0.8]) out.push(`<circle cx="${pad + x}" cy="${pad + y0 + h * f}" r="0.7" fill="#9cc"/>`);
        }
        break;
      case 'false':
        rect(g, y0 + g, W - 2 * g, h - 2 * g, 'rgba(255,255,255,0.06)');
        break;
      case 'waste':
      case 'pullout':
        if (r.t === 'pullout') {
          const units = W > 24 ? 2 : 1;
          const uw = W / units;
          for (let u = 0; u < units; u++) {
            rect(u * uw + g, y0 + g, uw - 2 * g, h - 2 * g);
            if (h > 40) vb(units === 2 ? (u === 0 ? uw - 1.8 : uw + 1.8) : W - 1.8, y0 + h * 0.6, 12);
            else hb(u * uw + uw / 2, y0 + 2.5, Math.min(uw * 0.4, 10));
          }
          for (let k = 1; k < r.levels; k++) line(2, y0 + (h * k) / r.levels, W - 2, y0 + (h * k) / r.levels, '#9aa', '1 1');
        } else {
          rect(g, y0 + g, W - 2 * g, h - 2 * g);
          hb(W / 2, y0 + 2.5, hlen);
          const bins = W >= 18 ? 2 : 1;
          const bw = (W - 6) / bins;
          for (let k = 0; k < bins; k++) rect(3 + k * bw + 0.5, y0 + 6, bw - 1, h - 8, 'rgba(0,0,0,0.25)', '1 1');
        }
        break;
      case 'open': {
        rect(g, y0 + g, W - 2 * g, h - 2 * g, 'rgba(0,0,0,0.25)');
        for (let k = 1; k <= r.shelves; k++) line(1, y0 + (h * k) / (r.shelves + 1), W - 1, y0 + (h * k) / (r.shelves + 1));
        break;
      }
      case 'doors': {
        const midHandle = (y0 + y1) / 2 > H / 2 && cfg.kinds.includes('tall') ? y1 - 5 : y0 + 5;
        const hy = cfg.kinds.includes('wall') ? y1 - 3 : midHandle;
        if (r.lift) {
          rect(g, y0 + g, W - 2 * g, h - 2 * g);
          hb(W / 2, y1 - 2, hlen);
        } else if (W > 24) {
          rect(g, y0 + g, W / 2 - 1.5 * g, h - 2 * g);
          rect(W / 2 + g / 2, y0 + g, W / 2 - 1.5 * g, h - 2 * g);
          vb(W / 2 - 1.6, hy, Math.min(7, h - 3));
          vb(W / 2 + 1.6, hy, Math.min(7, h - 3));
        } else {
          rect(g, y0 + g, W - 2 * g, h - 2 * g);
          vb(bay.spec.hinge === 'right' ? 1.8 : W - 1.8, hy, Math.min(7, h - 3));
        }
        if (r.rollouts) for (let k = 0; k < r.rollouts; k++) line(2.5, y0 + ((k + 0.75) * h) / r.rollouts, W - 2.5, y0 + ((k + 0.75) * h) / r.rollouts, '#9cc', '1.2 0.8');
        if (r.shelves) for (let k = 1; k <= r.shelves; k++) line(2, y0 + (h * k) / (r.shelves + 1), W - 2, y0 + (h * k) / (r.shelves + 1), '#9aa', '1 1');
        if (r.trays) for (let x = 3; x < W - 1; x += 3) line(x, y0 + 2, x, y1 - 2, '#9aa', '1 1');
        if (r.mixer) {
          // Platform stowed low, and where it ends up: above the box, at counter height.
          rect(3, y1 - 4, W - 6, 1, 'rgba(150,200,200,0.25)', '1 0.6');
          rect(5, y1 - 14, W - 10, 10, 'rgba(150,200,200,0.1)', '1 0.6');
          line(W / 2, y1 - 15, W / 2, y0 + 1, '#f0b65a', '1.5 0.8', sw * 1.5);
        }
        break;
      }
      case 'dw': {
        const half = h / 2;
        for (const top of [y0, y0 + half]) {
          rect(g, top + g, W - 2 * g, half - 2 * g, 'rgba(200,203,207,0.22)');
          line(4, top + 1.8, W - 4, top + 1.8, '#1d1d1f', '', sw * 3);
        }
        break;
      }
      case 'corner': {
        const dw = bay.W;
        rect(dw + g, y0 + g, W - dw - 2 * g, h - 2 * g, 'rgba(0,0,0,0.35)', '1.2 0.8');
        rect(g, y0 + g, dw - 2 * g, h - 2 * g);
        vb(r.mode === 'magic' ? 1.8 : bay.spec.hinge === 'right' ? 1.8 : dw - 1.8, y0 + 6, 7);
        if (r.mode === 'door') line(1, y0 + h / 2, W - 1, y0 + h / 2, '#9aa', '1 1');
        if (r.mode === 'susan') {
          for (const f of [0.35, 0.8]) out.push(`<ellipse cx="${pad + 13}" cy="${pad + y0 + h * f}" rx="11.25" ry="1.8" fill="none" stroke="#9cc" stroke-width="${sw}" stroke-dasharray="1.2 0.8"/>`);
          line(13, y0 + 1, 13, y1 - 1, '#9cc', '', sw);
        }
        if (r.mode === 'magic') {
          for (const f of [0.3, 0.72]) {
            rect(2.5, y0 + h * f - 3, dw - 5, 4, 'rgba(150,200,200,0.15)', '1 0.6');
            rect(22, y0 + h * f - 3, 16, 4, 'rgba(150,200,200,0.15)', '1 0.6');
          }
          line(30, y0 + h * 0.5, 9, y0 + h * 0.5, '#f0b65a', '1.5 0.8', sw * 1.5);
        }
        if (r.mode === 'halfmoon') {
          // D-shaped trays seen from slightly above: straight front edge, curved back.
          for (const f of [0.35, 0.8]) {
            const cy = pad + y0 + h * f;
            out.push(`<path d="M ${pad + 1.5} ${cy} A 13.5 2.4 0 0 1 ${pad + 28.5} ${cy} Z" fill="rgba(150,200,200,0.15)" stroke="#9cc" stroke-width="${sw}" stroke-dasharray="1.2 0.8"/>`);
          }
          line(15, y0 + 1, 15, y1 - 1, '#9cc', '', sw);
        }
        if (r.mode === 'optimizer') {
          for (const f of [0.3, 0.72]) {
            rect(2, y0 + h * f - 3, 13.75, 4, 'rgba(150,200,200,0.15)', '1 0.6');
            rect(26.5, y0 + h * f - 3, 15, 4, 'rgba(150,200,200,0.15)', '1 0.6');
          }
          line(34, y0 + h * 0.5, 9, y0 + h * 0.5, '#f0b65a', '1.5 0.8', sw * 1.5);
        }
        break;
      }
      case 'table': {
        const wood = 'rgba(201,149,94,0.45)';
        rect(0, y0, W, 1.5, wood);
        rect(1.25, y0 + 1.5, 2.5, h - 1.5, wood);
        rect(W - 3.75, y0 + 1.5, 2.5, h - 1.5, wood);
        rect(3.75, y0 + 1.5, W - 7.5, 3.5, 'rgba(255,255,255,0.05)');
        if (r.shelf) rect(3.75, y1 - 8.75, W - 7.5, 0.9, wood);
        break;
      }
      case 'range':
        rect(g, y0 + g, W - 2 * g, h - 2 * g, 'rgba(200,200,205,0.15)');
        rect(4, y0 + 7, W - 8, h - 16, 'rgba(0,0,0,0.4)');
        for (let k = 0; k < 6; k++) out.push(`<circle cx="${pad + W / 2 + (k - 2.5) * 3.6}" cy="${pad + y0 + 2.5}" r="0.8" fill="#d8d4cc"/>`);
        break;
    }
    y = y1;
  }
  return `<svg viewBox="0 0 ${W + pad * 2} ${H + pad * 2}" preserveAspectRatio="xMidYMid meet">${out.join('')}</svg>`;
}
