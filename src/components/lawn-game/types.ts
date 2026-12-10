export type GamePhase = "playing" | "celebrating" | "cleared";

export type InputMode = "idle" | "keyboard" | "pointer" | "gyro";

export interface MowStats {
  progress: number; // 0..1
  elapsedSeconds: number;
  bladesCut: number;
}

export interface GyroState {
  supported: boolean;
  permissionNeeded: boolean;
  active: boolean;
  denied: boolean;
  tiltX: number; // -1..1
  tiltY: number; // -1..1
}

export const LAWN_WIDTH = 14;
export const LAWN_DEPTH = 10;
export const HALF_LAWN_W = LAWN_WIDTH / 2;
export const HALF_LAWN_D = LAWN_DEPTH / 2;
export const MOW_CUT_RADIUS = 1.15;
export const CLEAR_THRESHOLD = 0.94;
