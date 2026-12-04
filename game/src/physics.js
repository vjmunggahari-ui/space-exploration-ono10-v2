// physics.js — one fixed step of the game: thrust and drift, fuel burn,
// survey progress, helium caches, rock-belt scrapes, and the three ways a
// run ends. Everything here is a pure function of the state and the step
// count, so the same inputs always replay the same flight.
import { CONFIG } from './config.js';
import { addLogLine, computeScore, finishGame, missionClock } from './world.js';
import { fireScanPulse, nearestUnchartedBody, updateScanPulse } from './scan.js';

export { nearestUnchartedBody };

function applyThrust(state, thrust, dt) {
  const ship = state.ship;
  const mag = Math.hypot(thrust.x, thrust.y);
  ship.thrusting = false;
  if (mag > 0.01 && state.fuel > 0) {
    const nx = thrust.x / Math.max(mag, 1e-6);
    const ny = thrust.y / Math.max(mag, 1e-6);
    const power = Math.min(mag, 1);
    ship.vx += nx * CONFIG.thrustAccel * power * dt;
    ship.vy += ny * CONFIG.thrustAccel * power * dt;
    ship.angle = Math.atan2(ny, nx);
    ship.thrusting = true;
    state.fuel = Math.max(0, state.fuel - CONFIG.thrustBurn * power * dt);
  }
  const damp = Math.exp(-CONFIG.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > CONFIG.sectorWidth - 40) { ship.x = CONFIG.sectorWidth - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > CONFIG.sectorHeight - 40) { ship.y = CONFIG.sectorHeight - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }
}

function tickSurvey(state, dt) {
  const ship = state.ship;
  const target = nearestUnchartedBody(state);
  let inRing = null;
  if (target) {
    const d = Math.hypot(target.x - ship.x, target.y - ship.y);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (d < target.radius + CONFIG.surveyRange && speed < 95) inRing = target;
  }
  if (inRing) {
    if (state.surveyTargetId !== inRing.id) {
      state.surveyTargetId = inRing.id;
      state.surveyProgress = 0;
      addLogLine(state, `Holding survey ring over ${inRing.name} — keep her steady.`);
    }
    state.surveyProgress += dt / CONFIG.surveySeconds;
    if (state.surveyProgress >= 1) {
      inRing.charted = true;
      inRing.revealed = true;
      state.chartedCount++;
      state.he3 += inRing.he3;
      state.fuel = Math.min(CONFIG.fuelMax, state.fuel + CONFIG.refuelOnSurvey);
      if (inRing.relic) {
        state.relics++;
        addLogLine(state, `RELIC recovered at ${inRing.name} — a Precursor shard, still warm.`);
      }
      addLogLine(state, `${inRing.name} charted — +${inRing.he3} He-3, tanks topped +${CONFIG.refuelOnSurvey}.`);
      state.surveyTargetId = null;
      state.surveyProgress = 0;
    }
  } else {
    state.surveyTargetId = null;
    state.surveyProgress = Math.max(0, state.surveyProgress - dt * 0.25);
  }
}

function tickCaches(state) {
  const ship = state.ship;
  for (const cache of state.sector.caches) {
    if (cache.collected) continue;
    const d = Math.hypot(cache.x - ship.x, cache.y - ship.y);
    if (d < 44) {
      cache.collected = true;
      state.fuel = Math.min(CONFIG.fuelMax, state.fuel + CONFIG.cacheFuel);
      state.he3 += CONFIG.cacheHe3;
      addLogLine(state, `Helium cache scooped — +${CONFIG.cacheFuel} fuel, +${CONFIG.cacheHe3} He-3.`);
    }
  }
}

function tickAsteroids(state, dt) {
  const ship = state.ship;
  for (const rock of state.sector.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    if (rock.x < 60 || rock.x > CONFIG.sectorWidth - 60) rock.vx *= -1;
    if (rock.y < 60 || rock.y > CONFIG.sectorHeight - 60) rock.vy *= -1;
  }
  if (state.asteroidCooldown > 0) {
    state.asteroidCooldown -= dt;
    return;
  }
  for (const rock of state.sector.asteroids) {
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < rock.r + 15) {
      state.fuel = Math.max(0, state.fuel - CONFIG.asteroidDamage);
      state.asteroidCooldown = 1;
      const push = Math.hypot(rock.x - ship.x, rock.y - ship.y) || 1;
      ship.vx += ((ship.x - rock.x) / push) * 130;
      ship.vy += ((ship.y - rock.y) / push) * 130;
      addLogLine(state, `Hull scrape in the belt — -${CONFIG.asteroidDamage} fuel. Mind the rocks.`);
      break;
    }
  }
}

export function stepGame(state, thrust, scanRequested, dt) {
  if (state.screen !== 'play') return;
  state.step++;
  if (scanRequested) fireScanPulse(state);
  if (state.scanCooldown > 0) state.scanCooldown -= dt;
  applyThrust(state, thrust, dt);
  updateScanPulse(state, dt);
  tickSurvey(state, dt);
  tickCaches(state);
  tickAsteroids(state, dt);
  state.score = computeScore(state);
  if (state.fuel <= 0) {
    addLogLine(state, 'Tanks dry — the survey ship drifts, stranded among the stars.');
    finishGame(state, 'stranded');
    return;
  }
  if (state.chartedCount >= state.sector.bodies.length) {
    addLogLine(state, 'Sector chart complete — every world mapped, every relic home.');
    finishGame(state, 'complete');
    return;
  }
  if (missionClock(state) >= CONFIG.missionSeconds) {
    addLogLine(state, 'Survey window closed — the Gate recalls the ship with what it found.');
    finishGame(state, 'window');
  }
}
