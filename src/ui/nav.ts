/** Spatial focus navigation for gamepad (and arrow keys) inside an open panel. */
export class SpatialNav {
  private current: HTMLElement | null = null;
  private repeatAt = 0;
  private lastDir = '';

  constructor(private getRoot: () => HTMLElement | null) {}

  private focusables(): HTMLElement[] {
    const root = this.getRoot();
    if (!root) return [];
    return [...root.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, [data-nav]')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    });
  }

  clear() {
    this.current?.classList.remove('gp-focus');
    this.current = null;
  }

  /** A re-render replaced the focused element: move focus to its replacement (same data-key). No-op if nothing was focused. */
  reacquire() {
    const key = this.current?.dataset.key;
    if (!key || this.current!.isConnected) return;
    const el = this.focusables().find((e) => e.dataset.key === key);
    if (el) this.set(el);
  }

  ensure() {
    this.reacquire();
    if (this.current?.isConnected && this.current.getClientRects().length) return;
    const els = this.focusables();
    const preferred = els.find((e) => e.dataset.autofocus !== undefined) ?? els.find((e) => e.classList.contains('on')) ?? els[0];
    this.set(preferred ?? null);
  }

  set(el: HTMLElement | null) {
    this.current?.classList.remove('gp-focus');
    this.current = el;
    if (el) {
      el.classList.add('gp-focus');
      el.scrollIntoView({ block: 'nearest' });
    }
  }

  /** Re-acquire focus after a re-render, by matching data-key. */
  restore(key: string | null) {
    if (!key) return this.ensure();
    const el = this.focusables().find((e) => e.dataset.key === key);
    if (el) this.set(el);
    else this.ensure();
  }

  get key() {
    return this.current?.dataset.key ?? null;
  }

  activate() {
    this.ensure();
    const el = this.current;
    if (!el) return;
    if (el instanceof HTMLInputElement && el.type === 'range') return;
    if (el instanceof HTMLInputElement && el.type !== 'checkbox') {
      el.focus();
      return;
    }
    el.click();
  }

  /** Adjust a focused range input (left/right). Returns true if handled. */
  nudge(dir: number) {
    const el = this.current;
    if (el instanceof HTMLInputElement && el.type === 'range') {
      const step = Number(el.step || 1);
      el.value = String(Math.min(Number(el.max), Math.max(Number(el.min), Number(el.value) + dir * step)));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    return false;
  }

  /** dir: 'up' | 'down' | 'left' | 'right'. Call every frame while held; handles key-repeat. */
  move(dir: string, now: number, held: boolean) {
    if (!held) {
      if (this.lastDir === dir) this.lastDir = '';
      return;
    }
    if (this.lastDir === dir && now < this.repeatAt) return;
    this.repeatAt = now + (this.lastDir === dir ? 110 : 380);
    this.lastDir = dir;
    if ((dir === 'left' || dir === 'right') && this.nudge(dir === 'left' ? -1 : 1)) return;
    this.step(dir);
  }

  step(dir: string) {
    const els = this.focusables();
    if (!els.length) return;
    if (!this.current || !els.includes(this.current)) return this.ensure();
    const a = this.current.getBoundingClientRect();
    const vertical = dir === 'up' || dir === 'down';
    let best: HTMLElement | null = null;
    let bestScore = Infinity;
    for (const el of els) {
      if (el === this.current) continue;
      const b = el.getBoundingClientRect();
      // distance along the direction of travel, edge to edge (centers must actually move that way)
      let primary: number;
      let moved: number;
      if (dir === 'down') [primary, moved] = [b.top - a.bottom, b.top + b.height / 2 - (a.top + a.height / 2)];
      else if (dir === 'up') [primary, moved] = [a.top - b.bottom, a.top + a.height / 2 - (b.top + b.height / 2)];
      else if (dir === 'right') [primary, moved] = [b.left - a.right, b.left + b.width / 2 - (a.left + a.width / 2)];
      else [primary, moved] = [a.left - b.right, a.left + a.width / 2 - (b.left + b.width / 2)];
      if (moved <= 2 || primary < -Math.min(a.height, b.height) / 2) continue;
      // sideways gap between the spans (0 when they overlap)
      const gap = vertical
        ? Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right))
        : Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
      const score = Math.max(0, primary) + gap * 3;
      if (score < bestScore) {
        bestScore = score;
        best = el;
      }
    }
    if (best) this.set(best);
  }
}
