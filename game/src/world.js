// The simulation: one ship, one star system, and the survey contract. The ship flies with
// real drift — thrust turns into velocity, velocity into distance — and every decision costs
// something: thrust burns fuel, scans cost fuel, the star burns hull, and the only free lunch
// is the station's dock. Win by charting all six worlds, recovering the three lost artifacts
// and banking 500 salvage, then docking home at Port Halcyon.

import { ASTEROID, DISTRESS_SECONDS, MINE, MISSION, PICKUP, SCAN, SHIP, STAR, STATION, STEP, SYSTEM } from './config.js';
import { createSystem } from './system.js';

export const EVENT_PICKUP = 1;
export const EVENT_CHART = 2;
export const EVENT_ARTIFACT = 4;
export const EVENT_HIT = 8;
export const EVENT_WIN = 16;
export const EVENT_OVER = 32;
export const EVENT_REFUEL = 64;
export const EVENT_SCAN = 128;
export const EVENT_MINE = 256;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createWorld(random) {
  let system = null;

  const state = {
    time: 0,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, hull: SHIP.hull, fuel: SHIP.fuel, invulnerable: 0, thrusting: false },
    salvage: 0,
    helium: 0,
    artifacts: [],
    charted: 0,
    log: [],
    status: 'playing', // playing | won | lost
    lostReason: '',
    distress: 0,
    scanCooldown: 0,
    docked: false,
    target: null,
    message: '',
    stats: { scans: 0, pickups: 0, hits: 0, distance: 0 },
  };

  function addLog(text) {
    state.log.push({ t: clock(state.time), text });
    if (state.log.length > 40) state.log.shift();
  }

  function reset() {
    system = createSystem(random);
    state.time = 0;
    state.ship = { x: STATION.x, y: STATION.y + 190, vx: 0, vy: 0, angle: -Math.PI / 2, hull: SHIP.hull, fuel: SHIP.fuel, invulnerable: 0, thrusting: false };
    state.salvage = 0;
    state.helium = 0;
    state.artifacts = [];
    state.charted = 0;
    state.log = [];
    state.status = 'playing';
    state.lostReason = '';
    state.distress = 0;
    state.scanCooldown = 0;
    state.docked = false;
    state.target = null;
    state.message = '';
    state.stats = { scans: 0, pickups: 0, hits: 0, distance: 0 };
    addLog('Launched from Port Halcyon. Survey the Reach: chart 6 worlds, find 3 artifacts, bank 500 salvage.');
    addLog('Tip: W thrusts, A/D steer, E scans. Dock at the station to refuel and repair.');
  }

  function damage(amount, cause) {
    if (state.ship.invulnerable > 0 || state.status !== 'playing') return 0;
    state.ship.hull = Math.max(0, state.ship.hull - amount);
    state.ship.invulnerable = 0.9;
    state.stats.hits += 1;
    if (state.ship.hull <= 0) {
      state.status = 'lost';
      state.lostReason = cause;
      addLog(`Hull failure — ${cause}.`);
      return EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function scan() {
    if (state.scanCooldown > 0 || state.status !== 'playing') return 0;
    if (state.ship.fuel < SHIP.scanCost) {
      addLog('Scan failed: not enough fuel.');
      return 0;
    }
    state.ship.fuel -= SHIP.scanCost;
    state.scanCooldown = SCAN.cooldown;
    state.stats.scans += 1;
    let best = null;
    let bestD = Infinity;
    for (const planet of system.planets) {
      if (planet.charted) continue;
      const d = distance(state.ship.x, state.ship.y, planet.x, planet.y);
      if (d < SCAN.range && d < bestD) { best = planet; bestD = d; }
    }
    if (best) {
      best.charted = true;
      state.charted += 1;
      addLog(`Charted ${best.name} — ${best.blurb}. (${state.charted}/6 worlds)`);
      return EVENT_CHART | EVENT_SCAN;
    }
    let wreck = null;
    let wreckD = Infinity;
    for (const derelict of system.derelicts) {
      if (derelict.revealed) continue;
      const d = distance(state.ship.x, state.ship.y, derelict.x, derelict.y);
      if (d < SCAN.derelictRange && d < wreckD) { wreck = derelict; wreckD = d; }
    }
    if (wreck) {
      wreck.revealed = true;
      addLog(`Scan contact: derelict ${wreck.name} drifting nearby. Something is aboard.`);
      return EVENT_SCAN;
    }
    addLog('Scan: nothing new in range. Fly closer to a world or a wreck.');
    return EVENT_SCAN;
  }

  function step(dt, controls, attract) {
    const ship = state.ship;
    state.time += dt;
    if (state.scanCooldown > 0) state.scanCooldown -= dt;
    if (ship.invulnerable > 0) ship.invulnerable -= dt;

    // The worlds and the belt keep turning whether anyone watches or not.
    for (const planet of system.planets) {
      planet.angle += planet.angularSpeed * dt;
      planet.x = SYSTEM.centre + Math.cos(planet.angle) * planet.orbit;
      planet.y = SYSTEM.centre + Math.sin(planet.angle) * planet.orbit;
    }
    for (const rock of system.asteroids) {
      rock.angle += rock.angularSpeed * dt;
      rock.spin += rock.spinSpeed * dt;
      rock.x = SYSTEM.centre + Math.cos(rock.angle) * rock.orbit;
      rock.y = SYSTEM.centre + Math.sin(rock.angle) * rock.orbit;
    }
    for (const wreck of system.derelicts) wreck.spin += dt * 0.05;
    for (const mine of system.mines) if (mine.flash > 0) mine.flash -= dt;

    if (attract) {
      // Title-screen drift: the ship holds station near Port Halcyon, engines idling.
      const dx = STATION.x - ship.x;
      const dy = STATION.y + 190 - ship.y;
      ship.vx += dx * 0.02 * dt * 60 * 0.016;
      ship.vy += dy * 0.02 * dt * 60 * 0.016;
      ship.vx *= 0.98;
      ship.vy *= 0.98;
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      ship.angle += dt * 0.12;
      return 0;
    }
    if (state.status !== 'playing') return 0;

    let events = 0;
    ship.thrusting = false;

    // Steering and thrust.
    ship.angle += (controls.turn || 0) * SHIP.turn * dt;
    if (controls.thrust && ship.fuel > 0) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
      ship.thrusting = true;
    }
    if (controls.brake) {
      ship.vx *= Math.pow(SHIP.brake, dt * 60);
      ship.vy *= Math.pow(SHIP.brake, dt * 60);
    }
    const drag = Math.pow(1 - SHIP.drag, dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    state.stats.distance += speed * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    // The Reach has an edge: bounce off it gently rather than sailing into the void.
    if (ship.x < 60) { ship.x = 60; ship.vx = Math.abs(ship.vx) * 0.5; }
    if (ship.x > SYSTEM.size - 60) { ship.x = SYSTEM.size - 60; ship.vx = -Math.abs(ship.vx) * 0.5; }
    if (ship.y < 60) { ship.y = 60; ship.vy = Math.abs(ship.vy) * 0.5; }
    if (ship.y > SYSTEM.size - 60) { ship.y = SYSTEM.size - 60; ship.vy = -Math.abs(ship.vy) * 0.5; }

    if (controls.scan) events |= scan();

    // Docking: near the station the tanks fill and the hull knits itself.
    const stationD = distance(ship.x, ship.y, STATION.x, STATION.y);
    const wasDocked = state.docked;
    state.docked = stationD < STATION.dockRadius;
    if (state.docked) {
      const before = ship.fuel;
      ship.fuel = Math.min(SHIP.fuel, ship.fuel + STATION.refuelRate * dt);
      ship.hull = Math.min(SHIP.hull, ship.hull + STATION.repairRate * dt);
      if (ship.fuel > before) events |= EVENT_REFUEL;
      if (!wasDocked && (ship.fuel < 90 || ship.hull < 90)) addLog('Docked at Port Halcyon — refuelling and repairs underway.');
      if (state.distress > 0) {
        state.distress = 0;
        const cost = Math.min(50, state.salvage);
        state.salvage -= cost;
        ship.fuel = Math.max(ship.fuel, 30);
        addLog(`Emergency refuel: the tug topped you up for ${cost} salvage. Do not run dry again.`);
      }
      if (state.charted >= MISSION.planetsToChart && state.artifacts.length >= MISSION.artifactsToFind && state.salvage >= MISSION.salvageToBank) {
        state.status = 'won';
        addLog('Survey complete. Port Halcyon signs off the run — the Reach is charted.');
        return events | EVENT_WIN;
      }
    }

    // The star burns: drift too close and the hull cooks. Touch it and the run is over.
    const starD = distance(ship.x, ship.y, STAR.x, STAR.y);
    if (starD < STAR.radius + SHIP.radius) {
      state.status = 'lost';
      state.lostReason = 'flew into the star';
      addLog('The ship touched the star. The Reach keeps another crew.');
      return events | EVENT_OVER;
    }
    if (starD < STAR.heatRadius) {
      const heat = 1 - (starD - STAR.radius) / (STAR.heatRadius - STAR.radius);
      events |= damage(STAR.heatDamage * clamp(heat, 0, 1) * dt, 'caught in the star’s corona');
      if (state.status !== 'playing') return events;
    }

    // Planets are solid: bounce off, do not pass through. Port Halcyon is solid too.
    const solids = [
      ...system.planets.map((p) => ({ x: p.x, y: p.y, radius: p.radius, name: p.name, damage: 6, cause: `clipped ${p.name}’s surface` })),
      { x: STATION.x, y: STATION.y, radius: STATION.radius, name: 'Port Halcyon', damage: 0, cause: '' },
    ];
    for (const solid of solids) {
      const d = distance(ship.x, ship.y, solid.x, solid.y);
      const min = solid.radius + SHIP.radius;
      if (d < min && d > 0) {
        const nx = (ship.x - solid.x) / d;
        const ny = (ship.y - solid.y) / d;
        ship.x = solid.x + nx * min;
        ship.y = solid.y + ny * min;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= 1.6 * into * nx;
          ship.vy -= 1.6 * into * ny;
        }
        if (solid.damage > 0 && speed > 260) events |= damage(solid.damage, solid.cause);
      }
    }

    // Asteroids: a hard knock, a bounce, and a dented hull.
    for (const rock of system.asteroids) {
      const d = distance(ship.x, ship.y, rock.x, rock.y);
      const min = rock.size + SHIP.radius;
      if (d < min && d > 0) {
        const nx = (ship.x - rock.x) / d;
        const ny = (ship.y - rock.y) / d;
        ship.x = rock.x + nx * min;
        ship.y = rock.y + ny * min;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= (1 + ASTEROID.bounce) * into * nx;
          ship.vy -= (1 + ASTEROID.bounce) * into * ny;
        }
        events |= damage(ASTEROID.hitDamage, 'asteroid strike');
        if (state.status !== 'playing') return events;
      }
    }

    // Mines guard the wrecks: trip one and it goes up.
    for (const mine of system.mines) {
      if (!mine.armed) continue;
      if (distance(ship.x, ship.y, mine.x, mine.y) < MINE.triggerRadius) {
        mine.armed = false;
        mine.flash = 0.6;
        events |= damage(MINE.damage, 'mine detonation near a derelict');
        addLog('Mine detonation! The wrecks are guarded — approach slowly.');
        if (state.status !== 'playing') return events | EVENT_MINE;
        events |= EVENT_MINE;
      }
    }

    // Derelicts: drift close and the artifact comes aboard.
    for (const wreck of system.derelicts) {
      if (wreck.found) continue;
      if (distance(ship.x, ship.y, wreck.x, wreck.y) < 95) {
        wreck.found = true;
        wreck.revealed = true;
        state.artifacts.push(wreck.artifact);
        addLog(`Artifact recovered from ${wreck.name}: ${wreck.artifact}. (${state.artifacts.length}/3)`);
        events |= EVENT_ARTIFACT;
      }
    }

    // Pickups: a magnet pull when close, a catch when closer.
    for (const pickup of system.pickups) {
      if (pickup.taken) continue;
      const d = distance(ship.x, ship.y, pickup.x, pickup.y);
      if (d < PICKUP.magnetRadius && d > 1) {
        const pull = 90 * dt;
        pickup.x += ((ship.x - pickup.x) / d) * pull;
        pickup.y += ((ship.y - pickup.y) / d) * pull;
      }
      if (d < PICKUP.radius + SHIP.radius) {
        pickup.taken = true;
        state.stats.pickups += 1;
        if (pickup.kind === 'salvage') {
          state.salvage += pickup.amount;
          addLog(`Salvaged +${pickup.amount} (banked ${state.salvage}/${MISSION.salvageToBank}).`);
        } else if (pickup.kind === 'fuel') {
          ship.fuel = Math.min(SHIP.fuel, ship.fuel + pickup.amount);
          addLog(`Fuel canister +${pickup.amount}.`);
        } else {
          state.helium += pickup.amount;
          state.salvage += Math.floor(pickup.amount / 2);
          addLog(`Helium-3 +${pickup.amount} — sold on for ${Math.floor(pickup.amount / 2)} salvage.`);
        }
        events |= EVENT_PICKUP;
      }
    }

    // Out of fuel: ten seconds of distress, then the dark keeps the ship.
    if (ship.fuel <= 0 && state.distress <= 0) {
      state.distress = DISTRESS_SECONDS;
      addLog('Fuel empty! Distress beacon on — reach Port Halcyon before it runs out.');
    }
    if (state.distress > 0) {
      state.distress -= dt;
      if (state.distress <= 0 && !state.docked) {
        state.status = 'lost';
        state.lostReason = 'ran out of fuel, adrift in the dark';
        addLog('Distress beacon faded. The Reach keeps another ship.');
        return events | EVENT_OVER;
      }
    }

    // The context hint the HUD shows under the ship.
    if (state.docked) state.message = 'DOCKED — refuelling & repairs';
    else if (state.distress > 0) state.message = `DISTRESS — reach Port Halcyon! ${Math.ceil(state.distress)}s`;
    else if (starD < STAR.heatRadius + 120) state.message = 'WARNING — stellar corona ahead';
    else state.message = '';

    return events;
  }

  reset();

  return { state, system: () => system, reset, step, addLog, clock };
}

export { STEP };
