// Builds the Halcyon Reach star system from a seed: one star, six planets on slow orbits,
// the home station, three lost derelicts ringed by mines, two asteroid belts and the salvage
// and fuel canisters scattered between them. Everything is placed once, at boot; the world
// module moves the planets along their orbits from here.

import { STAR, STATION, SYSTEM } from './config.js';
import { pick, range } from './random.js';

/** The six worlds of the Reach, each with its own look and its own cargo. */
const PLANET_DEFS = [
  { name: 'Vireo', kind: 'rocky', orbit: 1050, radius: 74, base: '#5fae62', dark: '#2c5e33', light: '#a8dc9a', cargo: 'salvage', blurb: 'a green rocky world, old wrecks in its dust' },
  { name: 'Kestrel', kind: 'desert', orbit: 1450, radius: 88, base: '#d98a3d', dark: '#8a4d1c', light: '#f2c184', cargo: 'helium', blurb: 'a rust-red desert, helium in its thin air' },
  { name: 'Nadir', kind: 'ice', orbit: 1850, radius: 66, base: '#a8c8e8', dark: '#5d7ea6', light: '#e2f0ff', cargo: 'salvage', blurb: 'a pale ice world, quiet under its glaciers' },
  { name: 'Brume', kind: 'gas', orbit: 2300, radius: 132, base: '#8a6fc0', dark: '#4c3578', light: '#c3a8ea', cargo: 'helium', ring: true, blurb: 'a ringed gas giant, rich in helium-3' },
  { name: 'Cinder', kind: 'volcanic', orbit: 2650, radius: 80, base: '#c0392b', dark: '#6e1a12', light: '#ff9a7a', cargo: 'artifact', blurb: 'a volcanic world, something buried in the ash' },
  { name: 'Thale', kind: 'ocean', orbit: 2950, radius: 96, base: '#2e86ab', dark: '#14455e', light: '#8fd4e8', cargo: 'salvage', blurb: 'an ocean world, wrecks on its shallow reefs' },
];

const DERELICT_DEFS = [
  { name: 'SS Meridian', x: 2050, y: 2350, artifact: 'Meridian black box' },
  { name: 'Kestrel’s Folly', x: 4400, y: 4100, artifact: 'Folly star charts' },
  { name: 'The Pale Envoy', x: 1450, y: 4700, artifact: 'Envoy signal core' },
];

const BELTS = [
  { orbit: 1650, count: 46, sizeMin: 12, sizeMax: 30 },
  { orbit: 2500, count: 58, sizeMin: 14, sizeMax: 34 },
];

export function createSystem(random) {
  const planets = PLANET_DEFS.map((def, index) => {
    const angle = (index / PLANET_DEFS.length) * Math.PI * 2 + random() * 0.9;
    return {
      ...def,
      angle,
      // Outer planets drift slower, so the map stays readable for a whole run.
      angularSpeed: (0.011 / Math.sqrt(def.orbit / 1000)) * (random() < 0.5 ? 1 : -1) * 0.6,
      x: SYSTEM.centre + Math.cos(angle) * def.orbit,
      y: SYSTEM.centre + Math.sin(angle) * def.orbit,
      charted: false,
      // Craters and bands are fixed per planet, so a world always looks like itself.
      spots: Array.from({ length: 7 }, () => ({
        a: random() * Math.PI * 2,
        r: random() * 0.62,
        size: range(random, 0.08, 0.22),
      })),
      bands: def.kind === 'gas' ? Array.from({ length: 4 }, () => range(random, -0.7, 0.7)) : [],
    };
  });

  const derelicts = DERELICT_DEFS.map((def) => ({
    ...def,
    found: false,
    revealed: false,
    spin: random() * Math.PI * 2,
  }));

  const mines = [];
  for (const wreck of derelicts) {
    const count = 5 + Math.floor(random() * 3);
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const d = range(random, 170, 320);
      mines.push({ x: wreck.x + Math.cos(a) * d, y: wreck.y + Math.sin(a) * d, radius: 9, armed: true, flash: 0 });
    }
  }

  const asteroids = [];
  for (const belt of BELTS) {
    for (let i = 0; i < belt.count; i += 1) {
      // Keep the launch lane clear: no rock within 420px of Port Halcyon or the spawn.
      let angle = 0;
      let ax = 0;
      let ay = 0;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        angle = random() * Math.PI * 2;
        const orbit = belt.orbit + range(random, -90, 90);
        ax = SYSTEM.centre + Math.cos(angle) * orbit;
        ay = SYSTEM.centre + Math.sin(angle) * orbit;
        if (Math.hypot(ax - STATION.x, ay - STATION.y) > 420) break;
      }
      const orbit = Math.hypot(ax - SYSTEM.centre, ay - SYSTEM.centre);
      asteroids.push({
        orbit,
        angle,
        angularSpeed: (0.02 / Math.sqrt(orbit / 1000)) * (random() < 0.5 ? 1 : -1),
        size: range(random, belt.sizeMin, belt.sizeMax),
        spin: random() * Math.PI * 2,
        spinSpeed: range(random, -0.4, 0.4),
        x: ax,
        y: ay,
        vertices: Array.from({ length: 8 }, (_, k) => {
          const a = (k / 8) * Math.PI * 2;
          return { a, r: range(random, 0.72, 1.08) };
        }),
      });
    }
  }

  const pickups = [];
  function scatter(kind, count, amount) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const d = range(random, 700, 3000);
      pickups.push({
        kind,
        amount,
        x: SYSTEM.centre + Math.cos(a) * d,
        y: SYSTEM.centre + Math.sin(a) * d,
        phase: random() * Math.PI * 2,
        taken: false,
      });
    }
  }
  scatter('salvage', 26, 25);
  scatter('fuel', 14, 40);
  scatter('helium', 10, 15);
  // A few canisters drift near each planet, so every world pays a visit.
  for (const planet of planets) {
    for (let i = 0; i < 3; i += 1) {
      const a = random() * Math.PI * 2;
      const d = planet.radius + range(random, 90, 260);
      pickups.push({
        kind: planet.cargo === 'helium' ? 'helium' : 'salvage',
        amount: planet.cargo === 'helium' ? 15 : 25,
        x: planet.x + Math.cos(a) * d,
        y: planet.y + Math.sin(a) * d,
        phase: random() * Math.PI * 2,
        taken: false,
      });
    }
  }

  // Three layers of background stars, each with its own parallax depth.
  const starfield = [0.25, 0.5, 0.85].map((depth) => ({
    depth,
    stars: Array.from({ length: 220 }, () => ({
      x: random() * SYSTEM.size,
      y: random() * SYSTEM.size,
      r: range(random, 0.9, 2.6) * (0.5 + depth),
      twinkle: random() * Math.PI * 2,
      tint: pick(random, ['#ffffff', '#cfe4ff', '#ffe9c4', '#ffb3a0']),
    })),
  }));

  const nebulae = Array.from({ length: 12 }, () => ({
    x: random() * SYSTEM.size,
    y: random() * SYSTEM.size,
    r: range(random, 650, 1300),
    colour: pick(random, ['#24386b', '#4a2560', '#16424a', '#33245e']),
  }));

  return {
    star: { ...STAR },
    station: { ...STATION },
    planets,
    derelicts,
    mines,
    asteroids,
    pickups,
    starfield,
    nebulae,
  };
}
