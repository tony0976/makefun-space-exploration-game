// Scanning: hold the beam on a body in range, bank its resource and data,
// write the discovery into the log and raise a banner.

import { SCAN, SHIP, COMET } from './config.js';
import { scannables, cometPosAt } from './system.js';
import { addLog } from './ship.js';

// Where a body is right now (the comet moves; everything else is fixed).
export function bodyPos(body, time) {
  if (body.kind === 'comet') {
    const p = cometPosAt(time);
    return { x: p.x, y: p.y };
  }
  return { x: body.x, y: body.y };
}

// How fast a body is moving right now (only the comet moves: along its
// ellipse, up to ~50 units/s). The autopilot adds this to its desired
// velocity so it can catch a moving target instead of trailing it.
export function bodyVel(body, time) {
  if (body.kind === 'comet') {
    const th = (2 * Math.PI * time) / COMET.period;
    const w = (2 * Math.PI) / COMET.period;
    return { x: -COMET.a * Math.sin(th) * w, y: COMET.b * Math.cos(th) * w };
  }
  return { x: 0, y: 0 };
}

// Distance from the ship's hull to a body's surface.
export function surfaceGap(state, body) {
  const p = bodyPos(body, state.time);
  return Math.hypot(state.ship.x - p.x, state.ship.y - p.y) - body.r;
}

// The nearest unsurveved body whose surface is inside scan range, if any.
export function scanCandidate(state) {
  let best = null;
  let bestGap = Infinity;
  for (const b of scannables(state)) {
    if (b.surveyed) continue;
    const gap = surfaceGap(state, b);
    if (gap < SCAN.range && gap < bestGap) {
      best = b;
      bestGap = gap;
    }
  }
  return best;
}

// One step. `holding` is true while the pilot (or the autopilot) holds E.
export function stepScan(state, holding, dt) {
  const scan = state.scan;
  if (scan.frozen) return; // a staged screenshot holds the ring still

  const target = scanCandidate(state);
  if (holding && target) {
    if (scan.target !== target) scan.target = target;
    scan.progress += dt / SCAN.holdSeconds;
    state.ship.fuel = Math.max(0, state.ship.fuel - SHIP.scanBurn * dt);
    state.scanPulse = (state.scanPulse || 0) + dt;
    if (scan.progress >= 1) {
      scan.progress = 0;
      scan.target = null;
      completeSurvey(state, target);
    }
  } else {
    // Let go or drift out of range: the partial reading bleeds away.
    scan.progress = Math.max(0, scan.progress - dt / (SCAN.holdSeconds * 0.8));
    if (scan.progress === 0) scan.target = null;
  }
}

function completeSurvey(state, body) {
  body.surveyed = true;
  const data = body.data || 0;
  state.data += data;

  // Credits follow the data — double, triple for the anomaly — unless the
  // body states its own salvage payout (the derelict).
  let credits;
  if (body.credits !== undefined) credits = body.credits;
  else if (body.kind === 'anomaly') credits = data * 3;
  else credits = data * 2;
  state.credits += credits;

  if (body.give) {
    if (body.give.key === 'data') {
      state.data += body.give.amount; // Halcyon's extra survey data
    } else {
      state.resources[body.give.key] =
        (state.resources[body.give.key] || 0) + body.give.amount;
    }
  }

  const bonus = body.bonus || 0;
  state.score += data + bonus;

  const paid = body.give && body.give.key !== 'data'
    ? ` · +${body.give.amount}${body.give.unit} ${shortLabel(body.give.key)}`
    : body.give ? ` · +${body.give.amount} survey data` : '';
  addLog(state, `Surveyed ${body.name}: +${data} data · +${credits} cr${paid}`);
  state.banner = {
    title: `${body.name} surveyed`,
    sub: `+${data} data  ·  +${credits} cr${paid}`,
    until: state.time + 4.5,
  };
  state.lastDiscovery = { body: body.id, at: state.time };
}

function shortLabel(key) {
  const names = {
    ferrum: 'Ferrum', he3: 'He-3', biomass: 'Biomass',
    xeno: 'Xeno', silicate: 'Silicate',
  };
  return names[key] || key;
}
