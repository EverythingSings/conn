import type { ShipState } from "./runtime";

/** Apply damage through shields first, overflow to hull. */
export function applyDamage(state: ShipState, amount: number): ShipState {
  const shieldsAfter = Math.max(0, state.shields - amount);
  const overflow = Math.max(0, amount - state.shields);
  const hullAfter = Math.max(0, state.hull - overflow);
  return { ...state, shields: shieldsAfter, hull: hullAfter, destroyed: hullAfter <= 0 };
}
