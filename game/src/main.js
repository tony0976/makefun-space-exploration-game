// Vesper Reach — boot, the fixed-step loop, screens and the mission state
// machine. The game itself lives in the modules this file wires together.

import { SHOT_SEED } from './config.js';
import { createGame, scannables } from './system.js';
import { tick } from './tick.js';
import { draw } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createDirector } from './shots.js';
import { setAutopilot, clearAutopilot } from './autopilot.js';
import { bodyPos } from './scan.js';

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : (shotMode ? SHOT_SEED : 1 + Math.floor(Math.random() * 999999));

let state = createGame(seed);
try {
  state.best = Number(localStorage.getItem('vesper-reach-best') || 0) || 0;
} catch {
  state.best = 0;
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = createAudio();

let view = { w: 0, h: 0 };
function resize() {
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = view.w;
  canvas.height = view.h;
}
window.addEventListener('resize', resize);
resize();

// Screen pixels to chart coordinates, through the camera.
function toWorld(sx, sy) {
  return { x: state.camera.x + (sx - view.w / 2), y: state.camera.y + (sy - view.h / 2) };
}

const input = createInput(canvas, toWorld);
let director = null;
if (shotMode) {
  const mode = ['start', 'play', 'scan', 'end'].includes(shotMode) ? shotMode : 'start';
  director = createDirector(state, mode);
  // Staged scenes play the real rules forward; running several fixed steps
  // a frame only makes the capture faster, the frames stay identical.
  state.shotStepsPerFrame = 4;
}

function nearestBody(wx, wy) {
  let best = null;
  let bestD = Infinity;
  for (const b of scannables(state)) {
    const p = bodyPos(b, state.time);
    const d = Math.hypot(wx - p.x, wy - p.y) - b.r;
    if (d < 80 && d < bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

function startMission() {
  audio.unlock();
  audio.click();
  state.screen = 'play';
}

function restartMission() {
  const fresh = Number.isFinite(seedParam) ? seed : 1 + Math.floor(Math.random() * 999999);
  const best = state.best;
  state = createGame(fresh);
  state.best = best;
  if (director) director = createDirector(state, state.shot.mode);
  audio.unlock();
  audio.click();
  state.screen = 'play';
}

// The fixed-step loop: 60 ticks a second, whatever the frame rate.
const STEP = 1 / 60;
let last = performance.now();
let acc = 0;
let statusTimer = 0;

function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += dt;

  const once = input.consumeOnce();
  if (once.mute) {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
  }
  if (once.pause && (state.screen === 'play' || state.screen === 'pause')) {
    state.screen = state.screen === 'play' ? 'pause' : 'play';
    audio.click();
  }
  if (once.start && state.screen === 'title') startMission();
  else if (once.start && state.screen === 'over') restartMission();

  const click = input.takeClick();
  if (click && state.screen === 'play') {
    audio.unlock();
    const body = nearestBody(click.x, click.y);
    if (body) setAutopilot(state, [{ body }]);
    else setAutopilot(state, [{ x: click.x, y: click.y }]);
    audio.click();
  }

  const held = input.held();
  if (state.shotStepsPerFrame) {
    // Staged capture: a fixed number of ticks per frame, so the scene plays
    // the real rules forward faster than wall-clock time.
    for (let i = 0; i < state.shotStepsPerFrame; i++) {
      tick(state, held, STEP);
      if (director) director.update(STEP);
    }
    acc = 0;
  } else {
    let n = 0;
    while (acc >= STEP && n < 8) {
      tick(state, held, STEP);
      if (director) director.update(STEP);
      acc -= STEP;
      n++;
    }
    if (acc > STEP * 8) acc = 0;
  }

  audio.setThrust(state.screen === 'play' && state.ship.thrusting);
  draw(ctx, state, view);

  statusTimer += dt;
  if (statusTimer > 0.5) {
    statusTimer = 0;
    statusEl.textContent =
      state.screen === 'play'
        ? `Vesper Reach: ${state.clock | 0} seconds left, ${state.score} points, fuel ${state.ship.fuel | 0}`
        : state.screen === 'over'
          ? `Mission over: ${state.outcome}, score ${state.score}`
          : 'Vesper Reach: title screen';
  }

  requestAnimationFrame(frame);
}

// What the screenshot capture reads: ready flag plus the scene's numbers.
window.__shotReady = () => Boolean(state.shot && state.shot.ready);
window.__shotInfo = () => JSON.stringify({
  mode: state.shot ? state.shot.mode : null,
  ready: Boolean(state.shot && state.shot.ready),
  screen: state.screen,
  outcome: state.outcome,
  missionTime: Math.round(state.missionTime * 10) / 10,
  clock: Math.round(state.clock),
  surveyed: state.log.filter((e) => e.text.startsWith('Surveyed')).length,
  score: state.score,
  data: state.data,
  credits: state.credits,
  fuel: Math.round(state.ship.fuel * 10) / 10,
  hull: Math.round(state.ship.hull),
  shipX: Math.round(state.ship.x),
  shipY: Math.round(state.ship.y),
  speed: Math.round(Math.hypot(state.ship.vx, state.ship.vy)),
  auto: Boolean(state.auto),
  scanProgress: Math.round((state.scan.progress || 0) * 100) / 100,
});

requestAnimationFrame(frame);
