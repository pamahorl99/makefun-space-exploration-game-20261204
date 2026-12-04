// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot (turn toward the nearest
// uncharted world, thrust when lined up, scan when in range), so every frame is what a real
// game looks like and the same seed always gives the same frame.

import { SCAN, STEP } from './config.js';
import { EVENT_ARTIFACT, EVENT_CHART, EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 90;
const DISCOVERY_LIMIT_SECONDS = 300;
const END_LIMIT_SECONDS = 600;

/** True when any planet is close enough to read as a place in one frame. */
function nearPlanet(state, system, maxD) {
  for (const planet of system.planets) {
    if (Math.hypot(planet.x - state.ship.x, planet.y - state.ship.y) < maxD) return true;
  }
  return false;
}

/** Smallest signed turn from `from` to `to`, in radians. */
function angleTo(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Steer toward a point: turn toward it, thrust once roughly lined up and below cruise speed. */
function steerToward(state, x, y) {
  const ship = state.ship;
  const want = Math.atan2(y - ship.y, x - ship.x);
  const diff = angleTo(ship.angle, want);
  const speed = Math.hypot(ship.vx, ship.vy);
  return {
    turn: diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0,
    // Coast at cruise speed: burning fuel the whole way across the Reach runs the tank dry.
    thrust: Math.abs(diff) < 0.7 && ship.fuel > 5 && speed < 340,
    brake: false,
    scan: false,
  };
}

/** The play autopilot: nearest uncharted world, with a scan when close enough. */
function autopilot(state, system) {
  const ship = state.ship;
  // Low on fuel: head home. Docked and still filling: sit tight until the tank is full.
  if (state.docked && ship.fuel < 90) return { turn: 0, thrust: false, brake: true, scan: false };
  if (ship.fuel < 30) {
    const controls = steerToward(state, system.station.x, system.station.y);
    return { ...controls, scan: false };
  }
  // Mines guard the wrecks: if one is close ahead, swing away from it first.
  let nearestMine = null;
  let mineD = 280;
  for (const mine of system.mines) {
    if (!mine.armed) continue;
    const d = Math.hypot(mine.x - ship.x, mine.y - ship.y);
    if (d < mineD) { nearestMine = mine; mineD = d; }
  }
  if (nearestMine) {
    const away = Math.atan2(ship.y - nearestMine.y, ship.x - nearestMine.x);
    const diff = angleTo(ship.angle, away);
    return { turn: diff > 0 ? 1 : -1, thrust: true, brake: false, scan: false };
  }
  // Do not cook: if the star is close ahead, swing away from it.
  const starDx = system.star.x - ship.x;
  const starDy = system.star.y - ship.y;
  const starD = Math.hypot(starDx, starDy);
  const headingToStar = Math.abs(angleTo(ship.angle, Math.atan2(starDy, starDx))) < 0.9;
  if (starD < system.star.heatRadius + 350 && headingToStar) {
    const away = Math.atan2(-starDy, -starDx);
    const diff = angleTo(ship.angle, away);
    return { turn: diff > 0 ? 1 : -1, thrust: true, brake: false, scan: false };
  }
  let target = null;
  let targetD = Infinity;
  for (const planet of system.planets) {
    if (planet.charted) continue;
    const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    if (d < targetD) { target = planet; targetD = d; }
  }
  // No world left to chart: chase the nearest salvage canister instead.
  if (!target) {
    for (const pickup of system.pickups) {
      if (pickup.taken || pickup.kind !== 'salvage') continue;
      const d = Math.hypot(pickup.x - ship.x, pickup.y - ship.y);
      if (d < targetD) { target = pickup; targetD = d; }
    }
  }
  if (!target) return { turn: 0, thrust: false, brake: true, scan: false };
  const controls = steerToward(state, target.x, target.y);
  if (targetD < SCAN.range * 0.9 && state.scanCooldown <= 0 && !target.charted) controls.scan = true;
  // Brake when arriving fast, so the ship settles near its target instead of overshooting.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (targetD < 220 && speed > 160) controls.brake = true;
  return controls;
}

/** The end autopilot: fly straight at the star, full thrust, no fear. */
function reckless(state, system) {
  return { ...steerToward(state, system.star.x, system.star.y), thrust: true, brake: false, scan: false };
}

/**
 * Set `world` to the named scene (start, play, discovery or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const system = world.system();
  const state = world.state;
  if (name !== 'play' && name !== 'discovery' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, {}, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Fly until three worlds are charted and one of them fills the frame.
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, autopilot(state, system), false);
      if (events & (EVENT_OVER | EVENT_WIN)) break;
      if (state.charted >= 3 && nearPlanet(state, system, 430)) break;
    }
    return { screen: state.status === 'won' ? SCREEN_WON : state.status === 'lost' ? SCREEN_OVER : SCREEN_PLAY, best: state.salvage };
  }
  if (name === 'discovery') {
    for (let i = 0; i < DISCOVERY_LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, autopilot(state, system), false);
      if (events & (EVENT_CHART | EVENT_ARTIFACT)) {
        // Linger until the charted world (or the wreck) is in frame, so the log line
        // and the discovery are both visible.
        for (let j = 0; j < 12 / STEP; j += 1) {
          world.step(STEP, autopilot(state, system), false);
          if (nearPlanet(state, system, 430)) break;
        }
        break;
      }
      if (events & (EVENT_OVER | EVENT_WIN)) break;
    }
    return { screen: state.status === 'won' ? SCREEN_WON : state.status === 'lost' ? SCREEN_OVER : SCREEN_PLAY, best: state.salvage };
  }
  // end: burn into the star until the hull gives out.
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, reckless(state, system), false);
    if (events & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: state.salvage };
}
