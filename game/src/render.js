// render.js — everything the player sees: the parallax starfield, the
// nebula wash, planets that read as places, the survey ship, and the
// telemetry HUD — fuel, Helium-3, relics, clock, minimap and the scrolling
// discovery log. One frame must tell the whole game at a glance.
import { CONFIG } from './config.js';
import { formatClock, missionClock } from './world.js';

const FONT = "'ui-monospace', 'SFMono-Regular', Menlo, Consolas, monospace";

export function cameraFor(state) {
  const x = Math.max(0, Math.min(CONFIG.sectorWidth - CONFIG.viewWidth, state.ship.x - CONFIG.viewWidth / 2));
  const y = Math.max(0, Math.min(CONFIG.sectorHeight - CONFIG.viewHeight, state.ship.y - CONFIG.viewHeight / 2));
  return { x, y };
}

function paintBackground(ctx, cam, state) {
  const g = ctx.createLinearGradient(0, 0, 0, CONFIG.viewHeight);
  g.addColorStop(0, '#040614');
  g.addColorStop(0.55, '#070a24');
  g.addColorStop(1, '#0a0618');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  for (const neb of state.sector.nebulae) {
    const nx = neb.x - cam.x;
    const ny = neb.y - cam.y;
    const rg = ctx.createRadialGradient(nx, ny, 0, nx, ny, neb.r);
    rg.addColorStop(0, `${neb.color}55`);
    rg.addColorStop(1, '#00000000');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(nx, ny, neb.r, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = state.step * CONFIG.stepDt;
  for (const star of state.sector.stars) {
    const par = 0.35 + star.layer * 0.3;
    const sx = (((star.x - cam.x * par) % CONFIG.sectorWidth) + CONFIG.sectorWidth) % CONFIG.sectorWidth;
    const sy = (((star.y - cam.y * par) % CONFIG.sectorHeight) + CONFIG.sectorHeight) % CONFIG.sectorHeight;
    const tw = 0.55 + 0.45 * Math.sin(t * 1.7 + star.phase);
    ctx.globalAlpha = tw * (0.35 + star.layer * 0.3);
    ctx.fillStyle = star.layer === 2 ? '#cfe6ff' : '#ffffff';
    ctx.fillRect(sx, sy, star.size, star.size);
  }
  ctx.globalAlpha = 1;
}

function drawPlanetBody(ctx, body, bx, by) {
  const r = body.radius;
  const g = ctx.createRadialGradient(bx - r * 0.35, by - r * 0.4, r * 0.1, bx, by, r);
  g.addColorStop(0, body.colors[0]);
  g.addColorStop(0.55, body.colors[1]);
  g.addColorStop(1, body.colors[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  if (body.kind === 'planet') {
    ctx.fillStyle = '#00000033';
    for (const c of body.craters) {
      ctx.beginPath();
      ctx.arc(bx + c.x * r, by + c.y * r, Math.max(3, c.r * r), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffffff22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.72, Math.PI * 0.15, Math.PI * 0.7);
    ctx.stroke();
  }
  if (body.ringed) {
    ctx.strokeStyle = '#ffd97a99';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(bx, by, r * 1.55, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff3c455';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(bx, by, r * 1.75, r * 0.5, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (body.kind === 'station') {
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx - r, by);
    ctx.lineTo(bx + r, by);
    ctx.moveTo(bx, by - r * 0.8);
    ctx.lineTo(bx, by + r * 0.8);
    ctx.stroke();
  }
  if (body.kind === 'anomaly') {
    ctx.strokeStyle = '#d9a7ff';
    ctx.lineWidth = 2;
    for (let k = 1; k <= 3; k++) {
      ctx.globalAlpha = 0.7 - k * 0.18;
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.6 + k * 12, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f3e8ff';
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBodyLabel(ctx, body, bx, by) {
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  const label = body.revealed || body.charted ? body.name : '???  UNCHARTED';
  ctx.fillStyle = body.charted ? '#7dffb0' : body.revealed ? '#ffd97a' : '#8fa3c8';
  ctx.fillText(label, bx, by + body.radius + 20);
  if (body.charted) {
    ctx.fillStyle = '#7dffb0';
    ctx.font = `12px ${FONT}`;
    ctx.fillText('✓ CHARTED', bx, by + body.radius + 38);
  } else if (body.revealed) {
    ctx.fillStyle = '#9fd8ff';
    ctx.font = `12px ${FONT}`;
    ctx.fillText(`He-3 ${body.he3}  ·  hold ring to survey`, bx, by + body.radius + 38);
  }
}

function drawAsteroids(ctx, cam, state) {
  ctx.fillStyle = '#8d94a6';
  ctx.strokeStyle = '#5a6274';
  ctx.lineWidth = 1.5;
  for (const rock of state.sector.asteroids) {
    const rx = rock.x - cam.x;
    const ry = rock.y - cam.y;
    if (rx < -60 || rx > CONFIG.viewWidth + 60 || ry < -60 || ry > CONFIG.viewHeight + 60) continue;
    const rot = state.step * CONFIG.stepDt * rock.spin;
    ctx.beginPath();
    rock.corners.forEach((c, i) => {
      const px = rx + (c.x * Math.cos(rot) - c.y * Math.sin(rot)) * rock.r;
      const py = ry + (c.x * Math.sin(rot) + c.y * Math.cos(rot)) * rock.r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawCaches(ctx, cam, state) {
  const t = state.step * CONFIG.stepDt;
  for (const cache of state.sector.caches) {
    if (cache.collected) continue;
    const cx = cache.x - cam.x;
    const cy = cache.y - cam.y + Math.sin(t * 2 + cache.x) * 4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#37f2c8';
    ctx.shadowColor = '#37f2c8';
    ctx.shadowBlur = 14;
    ctx.fillRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#0b2e26';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('He', cx, cy + 4);
    ctx.fillStyle = '#7dffd9';
    ctx.font = `11px ${FONT}`;
    ctx.fillText('HELIUM CACHE', cx, cy + 26);
  }
}

function drawScanPulse(ctx, cam, state) {
  const pulse = state.scan;
  if (!pulse) return;
  const px = pulse.x - cam.x;
  const py = pulse.y - cam.y;
  ctx.strokeStyle = '#54e0ff';
  ctx.lineWidth = 3;
  ctx.globalAlpha = Math.max(0, 1 - pulse.r / pulse.maxR);
  ctx.beginPath();
  ctx.arc(px, py, pulse.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = Math.max(0, 0.5 - pulse.r / pulse.maxR / 2);
  ctx.beginPath();
  ctx.arc(px, py, pulse.r * 0.7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawSurveyRing(ctx, cam, state) {
  const targetId = state.surveyTargetId;
  if (!targetId) return;
  const body = state.sector.bodies.find((b) => b.id === targetId);
  if (!body) return;
  const bx = body.x - cam.x;
  const by = body.y - cam.y;
  const rr = body.radius + CONFIG.surveyRange;
  ctx.strokeStyle = '#ffffff22';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(bx, by, rr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#7dffb0';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(bx, by, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * state.surveyProgress);
  ctx.stroke();
  ctx.fillStyle = '#7dffb0';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`SURVEYING ${body.name} ${Math.floor(state.surveyProgress * 100)}%`, bx, by - rr - 12);
}

function drawShip(ctx, cam, state) {
  const ship = state.ship;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  if (ship.thrusting) {
    const flick = 14 + Math.sin(state.step * 0.9) * 6;
    const fg = ctx.createLinearGradient(0, 12, 0, 12 + flick + 14);
    fg.addColorStop(0, '#fff3a0');
    fg.addColorStop(0.5, '#ff9a3d');
    fg.addColorStop(1, '#ff5a3c00');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + flick + 12);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#e8eef7';
  ctx.strokeStyle = '#54e0ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(13, 12);
  ctx.lineTo(5, 7);
  ctx.lineTo(-5, 7);
  ctx.lineTo(-13, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0b2e4a';
  ctx.beginPath();
  ctx.arc(0, -4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // The ship's name tag only flies during play: on the title and end
  // screens it would sit on top of the big centre text.
  if (state.screen === 'play') {
    ctx.fillStyle = '#54e0ff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SSV MERIDIAN', sx, sy + 34);
  }
}

function drawNavMarker(ctx, cam, state) {
  if (!state.navTarget) return;
  const mx = state.navTarget.x - cam.x;
  const my = state.navTarget.y - cam.y;
  ctx.strokeStyle = '#ffd97a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mx, my, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mx - 18, my);
  ctx.lineTo(mx + 18, my);
  ctx.moveTo(mx, my - 18);
  ctx.lineTo(mx, my + 18);
  ctx.stroke();
}

function drawWorld(ctx, cam, state) {
  paintBackground(ctx, cam, state);
  drawAsteroids(ctx, cam, state);
  drawCaches(ctx, cam, state);
  for (const body of state.sector.bodies) {
    const bx = body.x - cam.x;
    const by = body.y - cam.y;
    if (bx < -220 || bx > CONFIG.viewWidth + 220 || by < -220 || by > CONFIG.viewHeight + 220) continue;
    drawPlanetBody(ctx, body, bx, by);
    drawBodyLabel(ctx, body, bx, by);
  }
  drawSurveyRing(ctx, cam, state);
  drawScanPulse(ctx, cam, state);
  drawNavMarker(ctx, cam, state);
  drawShip(ctx, cam, state);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = '#060a18cc';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#2a3a5f';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawHud(ctx, state) {
  panel(ctx, 0, 0, CONFIG.viewWidth, 46);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd97a';
  ctx.font = `bold 15px ${FONT}`;
  ctx.fillText('STARFALL CARTOGRAPHER', 14, 29);
  const fuelW = 170;
  const fx = 300;
  ctx.fillStyle = '#22304f';
  ctx.fillRect(fx, 14, fuelW, 18);
  const fuelFrac = Math.max(0, state.fuel / CONFIG.fuelMax);
  ctx.fillStyle = fuelFrac > 0.35 ? '#37f2c8' : fuelFrac > 0.15 ? '#ffb347' : '#ff5a3c';
  ctx.fillRect(fx, 14, fuelW * fuelFrac, 18);
  ctx.strokeStyle = '#7dffd9';
  ctx.strokeRect(fx + 0.5, 14.5, fuelW, 18);
  ctx.fillStyle = '#d7fff2';
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText(`FUEL ${Math.ceil(state.fuel)}`, fx + 6, 28);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(`He-3  ${state.he3}`, 520, 29);
  ctx.fillStyle = '#d9a7ff';
  ctx.fillText(`RELICS  ${state.relics}/${state.relicsTotal}`, 660, 29);
  ctx.fillStyle = '#7dffb0';
  ctx.fillText(`CHARTED  ${state.chartedCount}/8`, 810, 29);
  const left = CONFIG.missionSeconds - missionClock(state);
  ctx.fillStyle = left < 120 ? '#ff5a3c' : '#e8eef7';
  ctx.fillText(`T-${formatClock(Math.max(0, left))}`, 980, 29);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = `11px ${FONT}`;
  ctx.fillText('WASD thrust · SPACE scan', 1072, 29);

  // Discovery log, bottom right — the record of what was found.
  const lx = CONFIG.viewWidth - 372;
  const ly = CONFIG.viewHeight - 196;
  panel(ctx, lx, ly, 356, 180);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('— DISCOVERY LOG —', lx + 12, ly + 20);
  ctx.font = `12px ${FONT}`;
  const lines = state.log.slice(-7);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#ffffff' : '#aebadb';
    const clipped = line.text.length > 37 ? `${line.text.slice(0, 37)}…` : line.text;
    ctx.fillText(`${line.t}  ${clipped}`, lx + 12, ly + 42 + i * 19);
  });

  // Minimap, bottom left.
  const mw = 210;
  const mh = 158;
  const mx = 16;
  const my = CONFIG.viewHeight - mh - 16;
  panel(ctx, mx, my, mw, mh);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `bold 11px ${FONT}`;
  ctx.fillText('SECTOR MAP', mx + 10, my + 16);
  const sx = mw / CONFIG.sectorWidth;
  const sy = mh / CONFIG.sectorHeight;
  for (const body of state.sector.bodies) {
    ctx.fillStyle = body.charted ? '#7dffb0' : body.revealed ? '#ffd97a' : '#5a6a8a';
    ctx.beginPath();
    ctx.arc(mx + body.x * sx, my + body.y * sy, body.charted ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const cache of state.sector.caches) {
    if (cache.collected) continue;
    ctx.fillStyle = '#37f2c8';
    ctx.fillRect(mx + cache.x * sx - 2, my + cache.y * sy - 2, 4, 4);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(mx + state.ship.x * sx, my + state.ship.y * sy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#54e0ff';
  ctx.beginPath();
  ctx.arc(mx + state.ship.x * sx, my + state.ship.y * sy, 7, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTitle(ctx, state) {
  const cam = cameraFor(state);
  drawWorld(ctx, cam, state);
  ctx.fillStyle = '#04061499';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a';
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText('STARFALL', CONFIG.viewWidth / 2, 210);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText('CARTOGRAPHER', CONFIG.viewWidth / 2, 272);
  ctx.fillStyle = '#e8eef7';
  ctx.font = `18px ${FONT}`;
  ctx.fillText('One survey ship. Eight uncharted worlds. Tanks that only go so far.', CONFIG.viewWidth / 2, 316);
  ctx.fillStyle = '#7dffb0';
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText('— PRESS ENTER TO LAUNCH —', CONFIG.viewWidth / 2, 372);
  ctx.fillStyle = '#aebadb';
  ctx.font = `15px ${FONT}`;
  ctx.fillText('WASD / arrows — thrust      SPACE — scan pulse (4 fuel)', CONFIG.viewWidth / 2, 420);
  ctx.fillText('CLICK — set a nav marker      Hold the survey ring to chart a world', CONFIG.viewWidth / 2, 446);
  ctx.fillText('Surveys refuel +12 · Helium caches refuel +15 · Relics hide at 2 sites', CONFIG.viewWidth / 2, 472);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = `13px ${FONT}`;
  ctx.fillText('Chart all 8 worlds before the window closes — or drift home on empty tanks.', CONFIG.viewWidth / 2, 512);
  drawHud(ctx, state);
}

function endHeadline(state) {
  if (state.endReason === 'complete') return 'SECTOR CHART COMPLETE';
  if (state.endReason === 'stranded') return 'STRANDED — TANKS DRY';
  return 'SURVEY WINDOW CLOSED';
}

function drawEnd(ctx, state) {
  const cam = cameraFor(state);
  drawWorld(ctx, cam, state);
  ctx.fillStyle = '#040614b8';
  ctx.fillRect(0, 0, CONFIG.viewWidth, CONFIG.viewHeight);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.endReason === 'complete' ? '#7dffb0' : '#ffb347';
  ctx.font = `bold 44px ${FONT}`;
  ctx.fillText(endHeadline(state), CONFIG.viewWidth / 2, 190);
  ctx.fillStyle = '#e8eef7';
  ctx.font = `20px ${FONT}`;
  const sub = state.endReason === 'complete'
    ? 'Every world mapped. The Gate sings your name, Cartographer.'
    : state.endReason === 'stranded'
      ? 'The rescue tug is on its way — with your chart, at least.'
      : 'The Gate recalls the ship. Your chart is what you brought home.';
  ctx.fillText(sub, CONFIG.viewWidth / 2, 232);
  ctx.fillStyle = '#ffd97a';
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText(`SCORE  ${state.score}`, CONFIG.viewWidth / 2, 300);
  ctx.fillStyle = '#9fd8ff';
  ctx.font = `18px ${FONT}`;
  ctx.fillText(`He-3 collected  ${state.he3}      Relics  ${state.relics}/${state.relicsTotal}      Worlds charted  ${state.chartedCount}/8`, CONFIG.viewWidth / 2, 340);
  ctx.fillText(`Survey time  ${formatClock(missionClock(state))}`, CONFIG.viewWidth / 2, 372);
  ctx.fillStyle = '#7dffb0';
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText('— PRESS ENTER TO FLY AGAIN —', CONFIG.viewWidth / 2, 424);
  drawHud(ctx, state);
}

export function drawGame(ctx, state) {
  if (state.screen === 'title') {
    drawTitle(ctx, state);
    return;
  }
  if (state.screen === 'end') {
    drawEnd(ctx, state);
    return;
  }
  const cam = cameraFor(state);
  drawWorld(ctx, cam, state);
  drawHud(ctx, state);
}
