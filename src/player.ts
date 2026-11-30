import type { AABB } from './world/room';

const RADIUS = 9; // inches
/** Eye level ≈ 93.6% of standing height (adult anthropometric average). */
export const eyeFromHeight = (heightIn: number) => heightIn * 0.936;

/** First-person walker in plan inches with circle-vs-AABB collision. */
export class Player {
  x: number;
  y: number;
  yaw: number; // 0 = facing north (+Y)
  pitch = -0.08;
  standEye = eyeFromHeight(67);
  crouchEye = 40;
  eye = this.standEye;
  crouching = false;
  private vx = 0;
  private vy = 0;

  setHeight(heightIn: number) {
    this.standEye = eyeFromHeight(heightIn);
    this.crouchEye = Math.round(this.standEye * 0.64);
  }

  constructor(x: number, y: number, yaw: number, private solids: AABB[]) {
    this.x = x;
    this.y = y;
    this.yaw = yaw;
  }

  teleport(x: number, y: number, yaw: number) {
    this.x = x;
    this.y = y;
    this.yaw = yaw;
    this.pitch = -0.08;
    this.vx = this.vy = 0;
  }

  /** mx: strafe (+right), my: forward. Values in [-1, 1]. */
  update(dt: number, mx: number, my: number, sprint: boolean) {
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const speed = this.crouching ? 30 : sprint ? 150 : 85; // in/s
    // forward (plan) = (-sin yaw, cos yaw); right = (cos yaw, sin yaw)
    const fx = -Math.sin(this.yaw);
    const fy = Math.cos(this.yaw);
    const rx = Math.cos(this.yaw);
    const ry = Math.sin(this.yaw);
    const tx = (fx * my + rx * mx) * speed;
    const ty = (fy * my + ry * mx) * speed;
    const k = 1 - Math.exp(-dt * 14);
    this.vx += (tx - this.vx) * k;
    this.vy += (ty - this.vy) * k;
    // sub-step for robustness
    const steps = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt) / 4));
    for (let s = 0; s < steps; s++) {
      this.x += (this.vx * dt) / steps;
      this.y += (this.vy * dt) / steps;
      this.resolve();
    }
    const targetEye = this.crouching ? this.crouchEye : this.standEye;
    this.eye += (targetEye - this.eye) * (1 - Math.exp(-dt * 10));
  }

  private resolve() {
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const [x0, y0, x1, y1] of this.solids) {
        const cx = Math.max(x0, Math.min(this.x, x1));
        const cy = Math.max(y0, Math.min(this.y, y1));
        let dx = this.x - cx;
        let dy = this.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= RADIUS * RADIUS) continue;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = RADIUS - d;
          this.x += (dx / d) * push;
          this.y += (dy / d) * push;
        } else {
          // center inside the box: push out along the shallowest axis
          const pens = [this.x - x0 + RADIUS, x1 - this.x + RADIUS, this.y - y0 + RADIUS, y1 - this.y + RADIUS];
          const m = Math.min(...pens);
          if (m === pens[0]) this.x = x0 - RADIUS;
          else if (m === pens[1]) this.x = x1 + RADIUS;
          else if (m === pens[2]) this.y = y0 - RADIUS;
          else this.y = y1 + RADIUS;
          dx = dy = 0;
        }
        moved = true;
      }
      if (!moved) break;
    }
  }
}
