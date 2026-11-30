import type * as THREE from 'three';

export type InteractKind = 'drawer' | 'door' | 'rollout' | 'flap' | 'rack' | 'spin';

export interface Interactable {
  id: string;
  /** Short noun phrase, e.g. "top drawer", "left door". */
  label: string;
  bayId: string;
  kind: InteractKind;
  t: number;
  target: number;
  /** Seconds for a full open or close. */
  duration: number;
  apply: (e: number) => void;
  pick: THREE.Object3D[];
  /** Must be (mostly) open before this one moves out (e.g. the door in front of a roll-out). */
  requires: Interactable[];
  /** Closed first whenever this one closes (e.g. roll-outs behind a door). */
  dependents: Interactable[];
  /** How far `requires` must be open before this one starts moving (default 0.55). */
  waitFor?: number;
}

const ease = (t: number) => t * t * (3 - 2 * t);

export class Interactions {
  readonly all = new Map<string, Interactable>();
  /** Fires whenever anything starts moving (used to wake the renderer / UI). */
  onChange?: () => void;

  add(i: Interactable) {
    this.all.set(i.id, i);
    i.apply(ease(i.t));
    for (const o of i.pick) o.userData.interactableId = i.id;
  }

  removeWhere(pred: (i: Interactable) => boolean) {
    for (const [id, i] of this.all) if (pred(i)) this.all.delete(id);
  }

  get(id: string | undefined) {
    return id ? this.all.get(id) : undefined;
  }

  isOpen(i: Interactable) {
    return i.kind !== 'spin' && i.target > 0.5;
  }

  /** Spinners (lazy susans) advance a quarter turn per activation instead of opening/closing. */
  spin(i: Interactable) {
    for (const r of i.requires) this.setOpen(r, true);
    i.target = Math.round(i.target) + 1;
    this.onChange?.();
  }

  setOpen(i: Interactable, open: boolean) {
    if (i.kind === 'spin') {
      if (open) for (const r of i.requires) this.setOpen(r, true);
      return;
    }
    if (open) {
      for (const r of i.requires) this.setOpen(r, true);
      i.target = 1;
    } else {
      for (const d of i.dependents) this.setOpen(d, false);
      i.target = 0;
    }
    this.onChange?.();
  }

  toggle(i: Interactable) {
    if (i.kind === 'spin') this.spin(i);
    else this.setOpen(i, !this.isOpen(i));
  }

  /** Returns true while anything is still moving. */
  update(dt: number): boolean {
    let moving = false;
    for (const i of this.all.values()) {
      if (i.t === i.target) continue;
      // Sequencing: wait for the door before sliding out, wait for the roll-out before closing.
      if (i.target > i.t && i.requires.some((r) => r.t < (i.waitFor ?? 0.55))) {
        moving = true;
        continue;
      }
      if (i.target < i.t && i.dependents.some((d) => d.t > 0.35)) {
        moving = true;
        continue;
      }
      const step = dt / i.duration;
      i.t = i.target > i.t ? Math.min(i.target, i.t + step) : Math.max(i.target, i.t - step);
      if (i.kind === 'spin') {
        const k = Math.floor(i.t);
        i.apply(k + ease(i.t - k));
      } else i.apply(ease(i.t));
      moving = true;
    }
    return moving;
  }
}
