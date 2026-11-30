import * as THREE from 'three';

/** Meters per inch. The whole world is modelled in inches inside a group scaled by IN. */
export const IN = 0.0254;

/**
 * Plan coordinates, in inches (taken from sheet A2.1 / A7.1):
 *   X: east, measured from the living room's west interior wall face
 *   Y: north, measured from the living room's south interior wall face
 *   Z: up, from finished floor
 * Three.js (world group, inches): x = X, y = Z, z = -Y
 */
export const P = (X: number, Y: number, Z = 0) => new THREE.Vector3(X, Z, -Y);

/** Shed roof: ~12'-5" at the south wall sloping to ~10'-6" at the north partition (A7.1, elev. 1). */
export const CEIL_SOUTH = 149;
export const CEIL_SLOPE = 0.124;
export const ceilingZ = (Y: number) => CEIL_SOUTH - CEIL_SLOPE * Y;

export const fmtIn = (v: number) => {
  const r = Math.round(v * 4) / 4;
  const whole = Math.floor(r);
  const frac = r - whole;
  const f = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : '';
  return `${whole}${f}″`;
};
