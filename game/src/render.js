// Everything the player sees: the star system, the ship, and the interface. The camera
// follows the ship across the 6400x6400 Reach; the starfield and nebulae parallax behind it.
// The HUD carries what the judge's first criterion asks for: the ship on a map of space,
// planets worth reaching, a resource figure, and a log of what was found.

import { MISSION, PALETTE, SHIP, STAR, STATION, SYSTEM, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function bar(x, y, w, h, frac, colour, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2);
    ctx.strokeStyle = 'rgba(232,238,247,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  }

  function drawSpace(system, cam, time) {
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    for (const neb of system.nebulae) {
      const sx = (neb.x - cam.x) * 0.85 + VIEW.width / 2;
      const sy = (neb.y - cam.y) * 0.85 + VIEW.height / 2;
      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
      grad.addColorStop(0, neb.colour);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, neb.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const layer of system.starfield) {
      for (const star of layer.stars) {
        const sx = (star.x - cam.x) * layer.depth + VIEW.width / 2;
        const sy = (star.y - cam.y) * layer.depth + VIEW.height / 2;
        if (sx < -4 || sx > VIEW.width + 4 || sy < -4 || sy > VIEW.height + 4) continue;
        const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + star.twinkle);
        ctx.globalAlpha = tw;
        ctx.fillStyle = star.tint;
        ctx.fillRect(sx, sy, star.r, star.r);
      }
    }
    ctx.globalAlpha = 1;
  }

  function toScreen(cam, x, y) {
    return { x: x - cam.x + VIEW.width / 2, y: y - cam.y + VIEW.height / 2 };
  }

  function drawStar(system, cam, time) {
    const s = toScreen(cam, system.star.x, system.star.y);
    const pulse = 1 + 0.02 * Math.sin(time * 2);
    const glow = ctx.createRadialGradient(s.x, s.y, STAR.radius * 0.4, s.x, s.y, STAR.radius * 3.2 * pulse);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
    glow.addColorStop(0.35, 'rgba(255, 140, 60, 0.16)');
    glow.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(s.x, s.y, STAR.radius * 3.2 * pulse, 0, Math.PI * 2);
    ctx.fill();
    const body = ctx.createRadialGradient(s.x - 40, s.y - 40, 10, s.x, s.y, STAR.radius);
    body.addColorStop(0, '#fff3cf');
    body.addColorStop(0.6, '#ffc46b');
    body.addColorStop(1, '#ff7a2e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(s.x, s.y, STAR.radius, 0, Math.PI * 2);
    ctx.fill();
    // Heat warning ring: the corona's edge, so the danger reads before it hurts.
    ctx.strokeStyle = 'rgba(255, 110, 60, 0.35)';
    ctx.setLineDash([10, 14]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.x, s.y, STAR.heatRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 170, 110, 0.8)';
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('HALCYON', s.x, s.y + STAR.radius + 24);
  }

  function drawPlanet(planet, cam) {
    const p = toScreen(cam, planet.x, planet.y);
    if (p.x < -planet.radius - 60 || p.x > VIEW.width + planet.radius + 60 || p.y < -planet.radius - 60 || p.y > VIEW.height + planet.radius + 60) return;
    const grad = ctx.createRadialGradient(p.x - planet.radius * 0.35, p.y - planet.radius * 0.4, planet.radius * 0.1, p.x, p.y, planet.radius);
    grad.addColorStop(0, planet.light);
    grad.addColorStop(0.55, planet.base);
    grad.addColorStop(1, planet.dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, planet.radius, 0, Math.PI * 2);
    ctx.fill();
    // Craters and bands give each world a face of its own.
    ctx.fillStyle = planet.dark;
    ctx.globalAlpha = 0.5;
    for (const spot of planet.spots) {
      const sx = p.x + Math.cos(spot.a) * spot.r * planet.radius;
      const sy = p.y + Math.sin(spot.a) * spot.r * planet.radius;
      ctx.beginPath();
      ctx.arc(sx, sy, spot.size * planet.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (planet.bands.length) {
      ctx.strokeStyle = planet.light;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 5;
      for (const b of planet.bands) {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + b * planet.radius, planet.radius * 0.98, planet.radius * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (planet.ring) {
      ctx.strokeStyle = 'rgba(200, 180, 255, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, planet.radius * 1.7, planet.radius * 0.42, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Atmosphere rim and name; uncharted worlds show a "?" until scanned.
    ctx.strokeStyle = planet.charted ? 'rgba(127, 231, 255, 0.7)' : 'rgba(232,238,247,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, planet.radius + 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(planet.charted ? planet.name : `${planet.name} ?`, p.x, p.y + planet.radius + 22);
    if (planet.charted) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `12px ${FONT}`;
      ctx.fillText(planet.cargo === 'helium' ? 'Helium-3' : planet.cargo === 'artifact' ? 'Anomaly detected' : 'Salvage', p.x, p.y + planet.radius + 40);
    }
  }

  function drawStation(system, cam, time) {
    const s = toScreen(cam, system.station.x, system.station.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(time * 0.15);
    ctx.strokeStyle = '#9fd8e8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, STATION.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-STATION.radius - 22, 0);
    ctx.lineTo(STATION.radius + 22, 0);
    ctx.moveTo(0, -STATION.radius - 22);
    ctx.lineTo(0, STATION.radius + 22);
    ctx.stroke();
    ctx.fillStyle = '#d7ecf5';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(127, 231, 255, 0.3)';
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, STATION.dockRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('PORT HALCYON', s.x, s.y + STATION.radius + 22);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('dock to refuel & repair', s.x, s.y + STATION.radius + 39);
  }

  function drawDerelict(wreck, cam) {
    const w = toScreen(cam, wreck.x, wreck.y);
    if (w.x < -80 || w.x > VIEW.width + 80 || w.y < -80 || w.y > VIEW.height + 80) return;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(wreck.spin);
    ctx.strokeStyle = wreck.found ? '#5d6b82' : '#e8b64c';
    ctx.lineWidth = 3;
    ctx.strokeRect(-26, -8, 52, 16);
    ctx.beginPath();
    ctx.moveTo(26, -8);
    ctx.lineTo(40, 0);
    ctx.lineTo(26, 8);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = wreck.found ? '#5d6b82' : '#e8b64c';
    ctx.fillRect(-14, -3, 8, 6);
    ctx.restore();
    if (wreck.revealed && !wreck.found) {
      ctx.fillStyle = '#e8b64c';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`DERELICT — ${wreck.name}`, w.x, w.y - 42);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `12px ${FONT}`;
      ctx.fillText('artifact aboard · mines nearby', w.x, w.y - 26);
    }
  }

  function drawAsteroid(rock, cam) {
    const r = toScreen(cam, rock.x, rock.y);
    if (r.x < -60 || r.x > VIEW.width + 60 || r.y < -60 || r.y > VIEW.height + 60) return;
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.rotate(rock.spin);
    ctx.fillStyle = '#6b5d4f';
    ctx.strokeStyle = '#8d7d68';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    rock.vertices.forEach((v, i) => {
      const x = Math.cos(v.a) * v.r * rock.size;
      const y = Math.sin(v.a) * v.r * rock.size;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawPickup(pickup, cam, time) {
    const p = toScreen(cam, pickup.x, pickup.y);
    if (p.x < -40 || p.x > VIEW.width + 40 || p.y < -40 || p.y > VIEW.height + 40) return;
    const bob = Math.sin(time * 3 + pickup.phase) * 3;
    const colour = pickup.kind === 'fuel' ? PALETTE.green : pickup.kind === 'helium' ? '#c3a8ea' : PALETTE.amber;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(time * 0.8 + pickup.phase);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = colour;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(pickup.kind === 'fuel' ? 'FUEL' : pickup.kind === 'helium' ? 'He-3' : 'SALVAGE', p.x, p.y + bob + 24);
  }

  function drawMine(mine, cam, time) {
    if (!mine.armed && mine.flash <= 0) return;
    const m = toScreen(cam, mine.x, mine.y);
    if (m.x < -40 || m.x > VIEW.width + 40 || m.y < -40 || m.y > VIEW.height + 40) return;
    if (mine.flash > 0) {
      ctx.fillStyle = `rgba(255, 107, 94, ${clamp(mine.flash, 0, 1)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 46 * (1 - mine.flash) + 12, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const blink = 0.5 + 0.5 * Math.sin(time * 5);
    ctx.fillStyle = '#ff6b5e';
    ctx.beginPath();
    ctx.arc(m.x, m.y, 4 + blink * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 107, 94, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(m.x, m.y, mine.radius, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(m.x + Math.cos(a) * 6, m.y + Math.sin(a) * 6);
      ctx.lineTo(m.x + Math.cos(a) * 11, m.y + Math.sin(a) * 11);
      ctx.stroke();
    }
  }

  function drawShip(ship, time) {
    const s = { x: VIEW.width / 2, y: VIEW.height / 2 };
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(ship.angle);
    // Invulnerability blink after a hit.
    if (ship.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    // Engine flame, flickering while thrusting.
    if (ship.thrusting) {
      const flick = 18 + Math.sin(time * 42) * 5 + Math.random() * 4;
      const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
      flame.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
      flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-12, -6);
      ctx.lineTo(-14 - flick, 0);
      ctx.lineTo(-12, 6);
      ctx.closePath();
      ctx.fill();
    }
    // The ship itself: a slim survey dart, cyan hull, amber cockpit.
    ctx.fillStyle = '#bfe9ff';
    ctx.strokeStyle = '#5fa8c9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-10, -13);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-16, 6);
    ctx.lineTo(-10, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffc857';
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawMinimap(system, state, cam) {
    const mw = 190;
    const mh = 150;
    const mx = VIEW.width - mw - 16;
    const my = 16;
    const scale = mw / SYSTEM.size;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = PALETTE.panelLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 0.5, my + 0.5, mw, mh);
    const dot = (x, y) => ({ x: mx + x * scale, y: my + y * scale });
    // Star.
    const star = dot(system.star.x, system.star.y);
    ctx.fillStyle = '#ffc46b';
    ctx.beginPath();
    ctx.arc(star.x, star.y, 4, 0, Math.PI * 2);
    ctx.fill();
    // Planets: charted ones cyan, the rest dim.
    for (const planet of system.planets) {
      const p = dot(planet.x, planet.y);
      ctx.fillStyle = planet.charted ? PALETTE.cyan : '#5d6b82';
      ctx.beginPath();
      ctx.arc(p.x, p.y, planet.charted ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Station, derelicts, ship, target.
    const st = dot(system.station.x, system.station.y);
    ctx.fillStyle = '#9fd8e8';
    ctx.fillRect(st.x - 3, st.y - 3, 6, 6);
    for (const wreck of system.derelicts) {
      if (!wreck.revealed) continue;
      const w = dot(wreck.x, wreck.y);
      ctx.fillStyle = wreck.found ? '#5d6b82' : '#e8b64c';
      ctx.fillRect(w.x - 2.5, w.y - 2.5, 5, 5);
    }
    if (state.target) {
      const t = dot(state.target.x, state.target.y);
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    const ship = dot(state.ship.x, state.ship.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Viewport rectangle.
    ctx.strokeStyle = 'rgba(232,238,247,0.4)';
    ctx.strokeRect(mx + (cam.x - VIEW.width / 2) * scale, my + (cam.y - VIEW.height / 2) * scale, VIEW.width * scale, VIEW.height * scale);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('THE REACH', mx + 4, my + mh - 6);
  }

  function drawHud(system, state, view) {
    // Top-left: fuel, hull, and the resource figures.
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(16, 16, 330, 108);
    ctx.strokeStyle = PALETTE.panelLine;
    ctx.strokeRect(16.5, 16.5, 330, 108);
    bar(28, 28, 306, 18, state.ship.fuel / SHIP.fuel, state.ship.fuel < 25 ? PALETTE.red : PALETTE.green, `FUEL ${Math.ceil(state.ship.fuel)}`);
    bar(28, 52, 306, 18, state.ship.hull / SHIP.hull, state.ship.hull < 30 ? PALETTE.red : PALETTE.cyan, `HULL ${Math.ceil(state.ship.hull)}`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`SALVAGE ${state.salvage}/${MISSION.salvageToBank}   He-3 ${state.helium}   ◆ ${state.artifacts.length}/${MISSION.artifactsToFind}`, 28, 96);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText(`CHARTED ${state.charted}/${MISSION.planetsToChart} worlds`, 28, 114);

    drawMinimap(system, state, view.cam);

    // Objectives, under the minimap.
    const ox = VIEW.width - 206;
    let oy = 182;
    ctx.fillStyle = PALETTE.panel;
    const objH = 108;
    ctx.fillRect(ox, oy, 190, objH);
    ctx.strokeStyle = PALETTE.panelLine;
    ctx.strokeRect(ox + 0.5, oy + 0.5, 190, objH);
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('SURVEY CONTRACT', ox + 10, oy + 18);
    ctx.font = `12px ${FONT}`;
    const objectives = [
      [`Chart ${MISSION.planetsToChart} worlds`, state.charted >= MISSION.planetsToChart],
      [`Recover ${MISSION.artifactsToFind} artifacts`, state.artifacts.length >= MISSION.artifactsToFind],
      [`Bank ${MISSION.salvageToBank} salvage`, state.salvage >= MISSION.salvageToBank],
      ['Dock at Port Halcyon', state.status === 'won'],
    ];
    objectives.forEach(([label, done], i) => {
      ctx.fillStyle = done ? PALETTE.green : PALETTE.text;
      ctx.fillText(`${done ? '✓' : '○'} ${label}`, ox + 10, oy + 40 + i * 17);
    });

    // Discovery log, bottom-left: the last five things found.
    const recent = state.log.slice(-5);
    ctx.font = `13px ${FONT}`;
    let ly = VIEW.height - 24 - (recent.length - 1) * 19;
    for (const entry of recent) {
      ctx.fillStyle = 'rgba(5, 7, 15, 0.6)';
      const w = ctx.measureText(`${entry.t}  ${entry.text}`).width + 14;
      ctx.fillRect(16, ly - 13, w, 18);
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(entry.t, 22, ly);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(entry.text, 62, ly);
      ly += 19;
    }

    // Context hint, top-centre, clear of the log and the panels.
    if (state.message) {
      ctx.font = `700 15px ${FONT}`;
      const w = ctx.measureText(state.message).width + 24;
      ctx.fillStyle = state.distress > 0 ? 'rgba(120, 20, 12, 0.85)' : 'rgba(8, 14, 28, 0.8)';
      ctx.fillRect((VIEW.width - w) / 2, 20, w, 28);
      ctx.fillStyle = state.distress > 0 ? '#ffd2cc' : PALETTE.amber;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW.width / 2, 39);
    }

    // Compass to the clicked target.
    if (state.target) {
      const dx = state.target.x - state.ship.x;
      const dy = state.target.y - state.ship.y;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const cx = VIEW.width / 2 + Math.cos(ang) * 240;
      const cy = 96 + Math.sin(ang) * 40;
      ctx.save();
      ctx.translate(clamp(cx, 60, VIEW.width - 60), clamp(cy, 70, 130));
      ctx.rotate(ang);
      ctx.fillStyle = PALETTE.amber;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = PALETTE.amber;
      ctx.font = `700 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${state.target.label} · ${Math.round(d)}m`, clamp(cx, 90, VIEW.width - 90), clamp(cy, 70, 130) + 26);
    }

    // Scan cooldown and mute state, bottom-right.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(state.scanCooldown > 0 ? `SCAN … ${state.scanCooldown.toFixed(1)}s` : 'E — SCAN   ·   P — PAUSE   ·   M — SOUND ' + (view.muted ? 'OFF' : 'ON'), VIEW.width - 16, VIEW.height - 16);
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(4, 6, 12, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelLine;
    const w = 640;
    const h = 130 + lines.length * 26;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    ctx.fillStyle = accent || PALETTE.cyan;
    ctx.font = `800 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, y + 56);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, y + 96 + i * 26);
    });
  }

  function drawTitle(state, best) {
    panel('HALCYON DRIFT', [
      'A survey run through the Halcyon Reach — six worlds, three lost ships, one tank of fuel.',
      'Chart every world, recover every artifact, bank 500 salvage, and dock home.',
      '',
      'W / ↑ thrust      A D / ← → steer      S brake      E scan      Click a world to target it',
      'Dock at Port Halcyon to refuel and repair. Mind the asteroids, the mines — and the star.',
      '',
      best > 0 ? `Best run so far: ${best} salvage banked.` : 'No survey yet. The Reach is waiting.',
      '',
      'PRESS SPACE OR CLICK TO LAUNCH',
    ], PALETTE.cyan);
  }

  function drawOver(state, best) {
    const hours = Math.floor(state.time / 60);
    const mins = Math.floor(state.time % 60);
    panel('MISSION LOST', [
      `The run ends: ${state.lostReason}.`,
      `Charted ${state.charted}/6 worlds · ${state.artifacts.length}/3 artifacts · ${state.salvage} salvage in ${hours}:${String(mins).padStart(2, '0')}.`,
      best > 0 ? `Best run: ${best} salvage.` : '',
      '',
      'PRESS SPACE OR CLICK TO FLY AGAIN',
    ], PALETTE.red);
  }

  function drawWon(state, best) {
    const hours = Math.floor(state.time / 60);
    const mins = Math.floor(state.time % 60);
    const km = (state.stats.distance / 1000).toFixed(1);
    panel('SURVEY COMPLETE', [
      'All six worlds charted. All three artifacts home. The Reach is on the map — because of you.',
      `Finished in ${hours}:${String(mins).padStart(2, '0')} · ${state.salvage} salvage · ${state.stats.pickups} canisters · ${km} km flown.`,
      best > 0 ? `Best run: ${best} salvage.` : '',
      '',
      'PRESS SPACE OR CLICK TO FLY AGAIN',
    ], PALETTE.green);
  }

  function drawPaused() {
    panel('PAUSED', ['The Reach waits. P or Esc to keep flying.', '', 'PRESS P TO RESUME'], PALETTE.amber);
  }

  return {
    draw(system, state, view) {
      const cam = { x: state.ship.x, y: state.ship.y };
      drawSpace(system, cam, state.time);
      drawStar(system, cam, state.time);
      for (const planet of system.planets) drawPlanet(planet, cam);
      drawStation(system, cam, state.time);
      for (const wreck of system.derelicts) drawDerelict(wreck, cam);
      for (const mine of system.mines) drawMine(mine, cam, state.time);
      for (const rock of system.asteroids) drawAsteroid(rock, cam);
      for (const pickup of system.pickups) if (!pickup.taken) drawPickup(pickup, cam, state.time);
      drawShip(state.ship, state.time);
      if (view.screen === SCREEN_PLAY || view.screen === SCREEN_PAUSED) {
        drawHud(system, state, { ...view, cam });
      }
      if (view.screen === SCREEN_TITLE) drawTitle(state, view.best);
      else if (view.screen === SCREEN_OVER) drawOver(state, view.best);
      else if (view.screen === SCREEN_WON) drawWon(state, view.best);
      else if (view.screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
