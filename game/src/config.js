// Every tuning number and colour for Halcyon Drift lives here. The playfield is a fixed
// 6400x6400 star system; the camera follows the ship, so no rule below depends on the screen.

export const SYSTEM = { size: 6400, centre: 3200 };

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 16,
  turn: 3.4, // radians per second
  thrust: 300, // px per second squared
  brake: 0.86, // velocity kept per second while braking
  drag: 0.12, // gentle velocity decay per second, so drift settles
  maxSpeed: 430,
  hull: 100,
  fuel: 120,
  fuelBurn: 3.0, // per second of thrust
  scanCost: 2,
};

export const STAR = { x: 3200, y: 3200, radius: 260, heatRadius: 760, heatDamage: 9 };

export const STATION = { x: 3200, y: 1500, radius: 46, dockRadius: 150, refuelRate: 26, repairRate: 6 };

/** What a full survey run needs before Port Halcyon will sign it off. */
export const MISSION = { planetsToChart: 6, artifactsToFind: 3, salvageToBank: 500 };

export const SCAN = { range: 950, derelictRange: 1500, cooldown: 1.5, chartRadius: 240 };

export const PICKUP = { radius: 30, magnetRadius: 130 };

export const ASTEROID = { hitDamage: 12, bounce: 0.55 };

export const MINE = { triggerRadius: 95, damage: 26 };

export const DISTRESS_SECONDS = 10;

export const PALETTE = {
  space: '#05070f',
  nebulaA: '#1b2a52',
  nebulaB: '#3a1f4d',
  nebulaC: '#12333a',
  star: '#ffd9a0',
  text: '#e8eef7',
  muted: '#93a1b8',
  dim: '#5d6b82',
  cyan: '#7fe7ff',
  amber: '#ffc857',
  green: '#8fe388',
  red: '#ff6b5e',
  panel: 'rgba(8, 14, 28, 0.78)',
  panelLine: 'rgba(127, 231, 255, 0.25)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'halcyon-drift.best-salvage';
