/** Arcade fixed-wing flight model. Implemented in Prompt 4 (see docs/AGENT_PROMPTS.md). */

export interface AircraftInput {
  /** -1 (throttle down) .. 1 (throttle up). */
  throttle: number;
  /** -1 (bank left) .. 1 (bank right). */
  bank: number;
  /** Doors open while true. */
  drop: boolean;
}

export interface AircraftState {
  x: number;
  y: number;
  /** Radians, 0 = east, clockwise in grid space (+y south). */
  heading: number;
  speed: number;
  /** Gallons remaining. */
  payload: number;
  doorsOpen: boolean;
}
