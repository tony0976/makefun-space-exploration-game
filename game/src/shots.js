// The screenshot director: stages the four deterministic scenes the entry
// ships (?shot=start|play|scan|end&seed=7). Each scene plays the real rules
// forward with the autopilot and flags itself ready; main.js exposes that
// flag as window.__shotReady for the capture script.

import { surveyedCount } from './system.js';
import { setAutopilot } from './autopilot.js';

function findBody(state, id) {
  const sys = state.system;
  return [...sys.planets, ...sys.sites, sys.comet].find((b) => b.id === id);
}

export function createDirector(state, mode) {
  state.mode = 'shot';
  state.shot = { mode, t: 0, ready: false, overAt: null };

  if (mode === 'start') {
    // Five seconds of ambient drift with the title over the system.
    state.screen = 'title';
  } else {
    state.screen = 'play';
    if (mode === 'play') {
      // Three surveys, in the order the route serves them.
      setAutopilot(state, ['cinder', 'wayfarer', 'threnody'].map((id) => ({ body: findBody(state, id) })));
    } else if (mode === 'scan') {
      setAutopilot(state, [{ body: findBody(state, 'aurelia') }]);
    } else if (mode === 'end') {
      const route = ['cinder', 'wayfarer', 'threnody', 'vigil', 'bramble', 'aurelia', 'halcyon', 'choir', 'comet'];
      setAutopilot(state, route.map((id) => ({ body: findBody(state, id) })));
    }
  }

  return {
    update(dt) {
      const shot = state.shot;
      if (!shot || shot.ready) return;
      shot.t += dt;

      if (mode === 'start') {
        if (shot.t >= 5) shot.ready = true;
      } else if (mode === 'play') {
        if (surveyedCount(state) >= 3) shot.ready = true;
      } else if (mode === 'scan') {
        const scan = state.scan;
        if (scan.target && scan.progress >= 0.55) {
          scan.frozen = true; // hold the ring at ~55% for the capture
          shot.ready = true;
        }
      } else if (mode === 'end') {
        if (state.screen === 'over' && state.outcome === 'complete') {
          if (shot.overAt === null) shot.overAt = shot.t;
          if (shot.t - shot.overAt > 0.6) shot.ready = true;
        }
      }
    },
  };
}
