// The fixed-step update: one tick advances the world, the ship, the scan
// and the mission clock. main.js calls it at 60 Hz; the headless sim calls
// it directly, which is why it takes no DOM and no real input devices.

import { SHIP, MISSION_SECONDS } from './config.js';
import { stepSystem, surveyedCount } from './system.js';
import { stepShip, stepParticles } from './ship.js';
import { stepScan } from './scan.js';
import { stepAutopilot, clearAutopilot } from './autopilot.js';

// `raw` is the frame's input: { thrust, turn, brake, scan, manual }.
export function tick(state, raw, dt) {
  const ship = state.ship;

  // The camera eases onto the ship; render reads it.
  state.camera.x += (ship.x - state.camera.x) * Math.min(1, dt * 3.2);
  state.camera.y += (ship.y - state.camera.y) * Math.min(1, dt * 3.2);

  // A banner fades out on its own clock.
  if (state.banner && state.time > state.banner.until) state.banner = null;

  if (state.screen === 'title') {
    // The title drifts over a living system: comet and belt keep moving.
    stepSystem(state, dt);
    state.time += dt;
    return;
  }
  if (state.screen !== 'play') return;

  state.time += dt;
  state.missionTime += dt;

  // The mission clock runs in free play and in staged shots alike; a staged
  // shot simply never ends on it (see the outcome checks below).
  state.clock = Math.max(0, MISSION_SECONDS - state.missionTime);

  // Manual keys cancel the autopilot — the pilot has taken the stick.
  if (raw.manual && state.auto) clearAutopilot(state);

  // The autopilot, when engaged, replaces the raw input.
  let input = raw;
  if (state.auto) {
    const ap = stepAutopilot(state, dt);
    input = { thrust: ap.thrust, turn: ap.turn, brake: ap.brake, scan: ap.scan, manual: false };
  }

  stepSystem(state, dt);
  stepShip(state, input, dt);
  stepScan(state, input.scan, dt);
  stepParticles(state, dt);

  // Out of fuel and adrift: five seconds of drift, then the rescue tug.
  if (ship.fuel <= 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    state.adrift = speed < 30 ? state.adrift + dt : 0;
  } else {
    state.adrift = 0;
  }

  // Outcomes. In shot mode the clock never ends the mission; the director
  // ends the 'end' shot itself on 9/9.
  const done = surveyedCount(state) >= 9;
  if (done) {
    endMission(state, 'complete');
  } else if (ship.hull <= 0) {
    endMission(state, 'destroyed');
  } else if (state.adrift >= 5) {
    endMission(state, 'rescue');
  } else if (state.clock <= 0 && state.mode !== 'shot') {
    endMission(state, 'timeup');
  }
}

function endMission(state, outcome) {
  state.outcome = outcome;
  state.screen = 'over';
  if (outcome === 'complete') {
    state.timeBonus = Math.round(state.clock) * 2;
    state.score += state.timeBonus;
  }
  const best = Math.max(state.best, state.score);
  state.best = best;
  try {
    localStorage.setItem('vesper-reach-best', String(best));
  } catch {
    // Private mode or no storage: the best score just lives for the session.
  }
}
