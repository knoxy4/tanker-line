/** HUD snapshot only. Game state lives outside React; src/app/loop.ts pushes rounded values at <= 10 Hz. */
import { create } from 'zustand';

export type HudPhase = 'TITLE' | 'ACTIVE' | 'CONTAINED' | 'LOST';

export interface HudSnapshot {
  /** Gallons remaining. */
  payload: number;
  /** Knots. */
  airspeed: number;
  /** Meteorological: direction the wind comes FROM, degrees. */
  windDeg: number;
  windKts: number;
  burnedPct: number;
  timeSec: number;
  phase: HudPhase;
}

interface HudStore extends HudSnapshot {
  setSnapshot(s: Partial<HudSnapshot>): void;
}

export const INITIAL_HUD: HudSnapshot = {
  payload: 0,
  airspeed: 0,
  windDeg: 0,
  windKts: 0,
  burnedPct: 0,
  timeSec: 0,
  phase: 'TITLE',
};

export const useHud = create<HudStore>()((set) => ({
  ...INITIAL_HUD,
  setSnapshot: (s) => set(s),
}));
