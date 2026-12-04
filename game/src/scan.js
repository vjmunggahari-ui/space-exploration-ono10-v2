// scan.js — the scan pulse: one press of Space spends fuel, throws a
// ring out from the ship, and whatever it touches answers. A body the ring
// reaches is revealed on the map and written into the discovery log; a
// body only counts as charted when the ship holds station inside its
// survey ring, which physics.js watches.
import { CONFIG } from './config.js';
import { addLogLine } from './world.js';

export function fireScanPulse(state) {
  if (state.screen !== 'play') return false;
  if (state.scanCooldown > 0) return false;
  if (state.fuel < CONFIG.scanCost) {
    addLogLine(state, 'Scan failed — tanks too low to pulse. Find fuel first.');
    return false;
  }
  state.fuel -= CONFIG.scanCost;
  state.scanCooldown = CONFIG.scanCooldown;
  state.scan = { x: state.ship.x, y: state.ship.y, r: 12, maxR: CONFIG.scanRange, age: 0 };
  addLogLine(state, 'Scan pulse out — listening for answers.');
  return true;
}

export function updateScanPulse(state, dt) {
  const pulse = state.scan;
  if (!pulse) return;
  pulse.age += dt;
  pulse.r = 12 + pulse.age * 430;
  for (const body of state.sector.bodies) {
    if (body.revealed) continue;
    const d = Math.hypot(body.x - pulse.x, body.y - pulse.y);
    if (d - body.radius <= pulse.r) {
      body.revealed = true;
      addLogLine(state, `Scan answers: ${body.name} — ${body.blurb}.`);
    }
  }
  if (pulse.r >= pulse.maxR) state.scan = null;
}

// The nearest body not yet charted — the autopilot's destination and the
// survey ring's target.
export function nearestUnchartedBody(state) {
  const ship = state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const body of state.sector.bodies) {
    if (body.charted) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = body;
    }
  }
  return best;
}
