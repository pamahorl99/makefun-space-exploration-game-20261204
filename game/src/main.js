// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and victory.
// A mouse click on the map sets a navigation target; a click anywhere else is a confirm.
//
// ?seed=N fixes the star system. ?shot=start|play|discovery|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.

import { BEST_KEY, SHIP, STEP, VIEW } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ARTIFACT, EVENT_CHART, EVENT_HIT, EVENT_MINE, EVENT_OVER, EVENT_PICKUP, EVENT_SCAN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_SCAN, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.system(), world.state, { screen: scene.screen, best: scene.best, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Chart six worlds, find three artifacts, bank 500 salvage, and dock home.');
  }

  function endRun() {
    if (world.state.salvage > best) {
      best = world.state.salvage;
      saveBest(best);
    }
    screen = world.state.status === 'won' ? SCREEN_WON : SCREEN_OVER;
    if (world.state.status === 'won') {
      audio.win();
      announce(`Survey complete. ${world.state.salvage} salvage banked.`);
    } else {
      announce(`Mission lost: ${world.state.lostReason}. Salvage ${world.state.salvage}. Best ${best}.`);
    }
  }

  /** A click on the map picks a navigation target: the nearest world, wreck or station. */
  function pickTarget(click) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW.width / rect.width;
    const scaleY = VIEW.height / rect.height;
    const sx = click.x * scaleX;
    const sy = click.y * scaleY;
    const wx = world.state.ship.x + (sx - VIEW.width / 2);
    const wy = world.state.ship.y + (sy - VIEW.height / 2);
    const system = world.system();
    const candidates = [
      ...system.planets.map((p) => ({ x: p.x, y: p.y, label: p.charted ? p.name : `${p.name} (uncharted)`, r: p.radius })),
      ...system.derelicts.filter((w) => w.revealed).map((w) => ({ x: w.x, y: w.y, label: `Derelict ${w.name}`, r: 60 })),
      { x: system.station.x, y: system.station.y, label: 'Port Halcyon', r: 60 },
    ];
    let bestPick = null;
    let bestD = Infinity;
    for (const c of candidates) {
      const d = Math.hypot(c.x - wx, c.y - wy);
      if (d < c.r + 70 && d < bestD) { bestPick = c; bestD = d; }
    }
    if (bestPick) {
      world.state.target = { x: bestPick.x, y: bestPick.y, label: bestPick.label };
      announce(`Target set: ${bestPick.label}.`);
    } else {
      world.state.target = null;
    }
  }

  function handleEvents(events) {
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_CHART) audio.chart();
    if (events & EVENT_ARTIFACT) audio.artifact();
    if (events & (EVENT_HIT | EVENT_MINE)) {
      audio.hit();
      announce(world.state.ship.hull <= 25 ? `Hull critical: ${Math.ceil(world.state.ship.hull)}.` : `Hull hit: ${Math.ceil(world.state.ship.hull)} left.`);
    }
    if (events & EVENT_OVER) endRun();
    else if (events & EVENT_WIN) endRun();
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (click) pickTarget(click);
    if (actions & ACTION_SCAN) {
      // Scan is an edge: step once with the flag so the world spends the fuel.
      const events = world.step(STEP, { turn: 0, thrust: false, brake: false, scan: true }, false);
      handleEvents(events);
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {}, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const controls = {
      turn: input.turn(),
      thrust: input.thrusting(),
      brake: input.braking(),
      scan: false,
    };
    const events = world.step(STEP, controls, false);
    audio.setThrust(world.state.ship.thrusting && screen === SCREEN_PLAY);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      audio.setThrust(false);
    }
    renderer.draw(world.system(), world.state, { screen, best, muted: audio.isMuted() });
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Halcyon Drift. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
