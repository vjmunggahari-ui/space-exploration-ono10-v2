// main.js — the game loop and the screens. Interactive play runs on
// requestAnimationFrame with fixed 1/60 steps; a ?shot=start|play|end
// query renders one deterministic frame from the autopilot instead, so
// screenshots reproduce exactly from the same seed.
import { CONFIG } from './config.js';
import { createGame } from './world.js';
import { stepGame } from './physics.js';
import { drawGame, cameraFor } from './render.js';
import { createInput } from './input.js';
import { playChartSound, playEndSound, playRelicSound, playScanSound, playScrapeSound, unlockAudio } from './audio.js';
import { buildShotState } from './shots.js';

function readQuery() {
  if (typeof window === 'undefined') return new URLSearchParams('');
  return new URLSearchParams(window.location.search);
}

function startInteractive(canvas, ctx, state) {
  const input = createInput(canvas, {
    onEnter: () => {
      unlockAudio();
      if (state.screen === 'title' || state.screen === 'end') {
        const fresh = createGame(CONFIG.seed);
        fresh.screen = 'play';
        Object.keys(state).forEach((k) => delete state[k]);
        Object.assign(state, fresh);
      }
    },
    onNavClick: (vx, vy) => {
      const cam = cameraFor(state);
      state.navTarget = { x: vx + cam.x, y: vy + cam.y };
    },
  });
  let lastCharted = 0;
  let lastRelics = 0;
  let lastFuel = state.fuel;
  let lastScreen = state.screen;
  let acc = 0;
  let prev = performance.now();
  function frame(now) {
    const elapsed = Math.min(100, now - prev);
    prev = now;
    acc += elapsed / 1000;
    while (acc >= CONFIG.stepDt) {
      acc -= CONFIG.stepDt;
      if (state.screen === 'play') {
        const scan = input.consumeScan();
        stepGame(state, input.thrustVector(), scan, CONFIG.stepDt);
        if (scan) playScanSound();
        if (state.chartedCount > lastCharted) playChartSound();
        if (state.relics > lastRelics) playRelicSound();
        if (state.fuel < lastFuel - 5) playScrapeSound();
        lastCharted = state.chartedCount;
        lastRelics = state.relics;
        lastFuel = state.fuel;
        if (state.screen === 'end' && lastScreen !== 'end') {
          playEndSound(state.endReason === 'complete');
        }
        lastScreen = state.screen;
      }
    }
    drawGame(ctx, state);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

export function startGame(canvas) {
  const ctx = canvas.getContext('2d');
  const query = readQuery();
  const seed = Number(query.get('seed') ?? CONFIG.seed) || CONFIG.seed;
  const shot = query.get('shot');
  if (shot === 'start' || shot === 'play' || shot === 'end') {
    // Screenshot mode: one deterministic frame, no loop, no input.
    const state = buildShotState(shot, seed);
    drawGame(ctx, state);
    return state;
  }
  const state = createGame(seed);
  startInteractive(canvas, ctx, state);
  return state;
}

if (typeof document !== 'undefined') {
  const canvas = document.getElementById('game-canvas');
  if (canvas) startGame(canvas);
}
