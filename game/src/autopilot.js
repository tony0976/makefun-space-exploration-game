// The autopilot: one velocity controller shared by live play and the staged
// screenshots. It flies to a point or a body, scans it, then takes the next
// target in the queue — and detours to the depot when fuel runs low.

import { SCAN, REFUEL, STAR, SHIP } from './config.js';
import { bodyPos, bodyVel, surfaceGap } from './scan.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Queue a route: each target is { x, y } for a bare point, or { body } to
// fly to a body and scan it. The depot detour interrupts, then resumes.
export function setAutopilot(state, targets) {
  state.auto = { queue: targets.slice(), current: null, detour: null };
  advanceQueue(state);
}

export function clearAutopilot(state) {
  state.auto = null;
}

function advanceQueue(state) {
  const auto = state.auto;
  if (!auto) return;
  auto.current = auto.queue.shift() || null;
  if (!auto.current) state.auto = null;
}

function targetPoint(state, target) {
  if (target.body) {
    const p = bodyPos(target.body, state.time);
    return { x: p.x, y: p.y, body: target.body };
  }
  return { x: target.x, y: target.y, body: null };
}

// How close a leg may pass to the star before the autopilot routes around
// it, and how far out the deflection waypoint sits.
const STAR_CLEAR = STAR.r + 70;
const DEFLECT_RADIUS = 330;

// Does the segment from (ax, ay) to (bx, by) pass within d of (cx, cy)?
function segmentPasses(ax, ay, bx, by, cx, cy, d) {
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  let t = len2 === 0 ? 0 : ((cx - ax) * vx + (cy - ay) * vy) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = ax + vx * t;
  const py = ay + vy * t;
  return Math.hypot(px - cx, py - cy) < d;
}

// A waypoint on a circle around the star, on the ship's side of the
// star-to-target line, so the leg after it clears the star.
function deflectPoint(state, tx, ty) {
  const ox = STAR.x;
  const oy = STAR.y;
  const dx = tx - ox;
  const dy = ty - oy;
  const len = Math.hypot(dx, dy) || 1;
  let px = -dy / len;
  let py = dx / len;
  if (px * (state.ship.x - ox) + py * (state.ship.y - oy) < 0) {
    px = -px;
    py = -py;
  }
  return { x: ox + px * DEFLECT_RADIUS, y: oy + py * DEFLECT_RADIUS };
}

// One step: returns the effective input { thrust, turn, brake, scan }.
export function stepAutopilot(state, dt) {
  const idle = { thrust: false, turn: 0, brake: false, scan: false };
  const auto = state.auto;
  if (!auto || !auto.current) return idle;

  const ship = state.ship;

  // Fuel below 35: break off for the depot, then pick the route back up.
  if (ship.fuel < 35 && !auto.detour) {
    const depot = state.system.sites.find((s) => s.kind === 'depot');
    auto.detour = { target: { body: depot }, resume: auto.current };
    auto.current = auto.detour.target;
  }
  if (auto.detour && ship.fuel >= 90) {
    auto.current = auto.detour.resume;
    auto.detour = null;
    auto.deflect = null; // a stale deflection would send the ship back
  }

  // A leg straight through the star is routed around it: hold a waypoint on
  // a circle clear of the star, on the ship's side, then resume the leg.
  const tp0 = targetPoint(state, auto.current);
  if (!auto.deflect && segmentPasses(ship.x, ship.y, tp0.x, tp0.y, STAR.x, STAR.y, STAR_CLEAR)) {
    auto.deflect = { point: deflectPoint(state, tp0.x, tp0.y), resume: auto.current };
  }
  if (auto.deflect) {
    const dp = auto.deflect.point;
    if (Math.hypot(dp.x - ship.x, dp.y - ship.y) < SCAN.arriveRadius) {
      auto.current = auto.deflect.resume;
      auto.deflect = null;
    }
  }
  const target = auto.deflect ? auto.deflect.point : auto.current;
  const tp = targetPoint(state, target);
  const dx = tp.x - ship.x;
  const dy = tp.y - ship.y;
  const dist = Math.hypot(dx, dy);

  // Bare point reached: take the next target.
  if (!tp.body && dist < SCAN.arriveRadius) {
    advanceQueue(state);
    return idle;
  }
  // Body surveyed while flying to it: move on.
  if (tp.body && tp.body.surveyed) {
    if (auto.detour && tp.body.kind === 'depot') {
      auto.current = auto.detour.resume;
      auto.detour = null;
    } else {
      advanceQueue(state);
    }
    return idle;
  }

  let wantSpeed;
  let dirX;
  let dirY;
  if (tp.body) {
    const gap = surfaceGap(state, tp.body);
    // Hold off the surface at the standoff; ease in as the gap closes.
    wantSpeed = clamp((gap - SCAN.standoff) * 0.45, 0, 380);
    dirX = dx / (dist || 1);
    dirY = dy / (dist || 1);
    // Too close for comfort: back away from the surface instead.
    if (gap < 60) {
      wantSpeed = 140;
      dirX = -dirX;
      dirY = -dirY;
    }
  } else {
    wantSpeed = clamp(dist * 0.45, 0, 380);
    dirX = dx / (dist || 1);
    dirY = dy / (dist || 1);
  }

  // The star repels inside 300 — a nudge, not a wall.
  const dStar = Math.hypot(ship.x - STAR.x, ship.y - STAR.y);
  let repX = 0;
  let repY = 0;
  if (dStar < 300 && dStar > 1) {
    const push = (300 - dStar) / 300;
    repX = ((ship.x - STAR.x) / dStar) * 130 * push;
    repY = ((ship.y - STAR.y) / dStar) * 130 * push;
  }

  const dvx = dirX * wantSpeed + repX + (tp.body ? bodyVel(tp.body, state.time).x : 0);
  const dvy = dirY * wantSpeed + repY + (tp.body ? bodyVel(tp.body, state.time).y : 0);
  const ex = dvx - ship.vx;
  const ey = dvy - ship.vy;

  const wantAngle = Math.atan2(ey, ex);
  const diff = wrapAngle(wantAngle - ship.angle);
  const turn = clamp(diff * 3, -1, 1);
  const errMag = Math.hypot(ex, ey);

  // Overshooting the mark: brake instead of thrusting past it.
  const along = ship.vx * dirX + ship.vy * dirY;
  const brake = along > wantSpeed + 40 && !tp.body;
  const thrust = !brake && Math.abs(diff) < 0.9 && errMag > 25;

  // Scan once settled inside scan range of a body.
  let scan = false;
  if (tp.body) {
    const gap = surfaceGap(state, tp.body);
    scan = gap < SCAN.autopilotRange;
  }

  return { thrust, turn, brake, scan };
}

// Where the autopilot is headed, for the HUD hint line.
export function autopilotLabel(state) {
  const auto = state.auto;
  if (!auto || !auto.current) return null;
  if (auto.detour) return 'Autopilot: refuelling at Port Meridian';
  const tp = targetPoint(state, auto.current);
  if (tp.body) return `Autopilot: ${tp.body.name}`;
  return 'Autopilot: waypoint';
}
