// The Vesper Reach star system, generated from a single seed, and the fresh
// mission state that main.js (and the headless sim) starts from.

import {
  WORLD, STAR, SHIP, PLANETS, SITES, COMET, BELT, MISSION_SECONDS,
} from './config.js';
import { mulberry32, range, int } from './random.js';

// Where the comet sits on its ellipse at mission time t (seconds).
export function cometPosAt(t) {
  const th = (2 * Math.PI * t) / COMET.period;
  return { x: COMET.a * Math.cos(th), y: COMET.b * Math.sin(th) };
}

// Build the fixed bodies plus the seeded dressing: starfield, nebulae, belt.
export function buildSystem(seed) {
  const rng = mulberry32(seed);

  const planets = PLANETS.map((p) => ({
    ...p,
    surveyed: false,
    // Surface marks are seeded per planet so they never move between runs.
    marks: Array.from({ length: 7 }, () => ({
      a: rng() * Math.PI * 2,
      d: range(rng, 0.15, 0.8),
      r: range(rng, 0.08, 0.22),
    })),
    ringTilt: p.ringed ? range(rng, -0.5, 0.5) : 0,
  }));

  const sites = SITES.map((s) => ({ ...s, surveyed: false }));

  // Belt rocks orbit the belt centre on fixed circles: their angle advances
  // with mission time, so they can never scatter across the map.
  const rocks = Array.from({ length: BELT.rocks }, (_, i) => ({
    angle: (i / BELT.rocks) * Math.PI * 2 + range(rng, -0.1, 0.1),
    orbit: range(rng, BELT.radius * 0.55, BELT.radius),
    size: range(rng, 10, 22),
    speed: range(rng, 0.02, 0.05) * (rng() < 0.5 ? 1 : -1),
    spin: range(rng, -0.6, 0.6),
    jag: Array.from({ length: 6 }, () => range(rng, 0.75, 1.15)),
  }));

  // Ore pickups ride on rocks: each is glued to one rock's orbit.
  const ores = Array.from({ length: BELT.ores }, () => {
    const rock = rocks[int(rng, 0, rocks.length - 1)];
    return { rock, angle: range(rng, 0, Math.PI * 2), taken: false };
  });

  // Three parallax star layers, denser and dimmer the further back.
  const stars = [];
  for (let layer = 0; layer < 3; layer++) {
    const count = [150, 110, 70][layer];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: range(rng, -WORLD.w / 2, WORLD.w / 2),
        y: range(rng, -WORLD.h / 2, WORLD.h / 2),
        layer,
        size: range(rng, 0.6, 1.6 + layer * 0.5),
        tw: range(rng, 0, Math.PI * 2),
      });
    }
  }

  const nebulae = Array.from({ length: 7 }, () => ({
    x: range(rng, -WORLD.w / 2, WORLD.w / 2),
    y: range(rng, -WORLD.h / 2, WORLD.h / 2),
    r: range(rng, 320, 640),
    hue: pickHue(rng),
    a: range(rng, 0.05, 0.1),
  }));

  return {
    star: { ...STAR },
    planets,
    sites,
    comet: { ...COMET, surveyed: false },
    belt: { ...BELT, rocks, ores },
    stars,
    nebulae,
  };
}

function pickHue(rng) {
  const hues = [222, 265, 190, 310, 20];
  return hues[Math.floor(rng() * hues.length)];
}

// Every scannable body in the system, planets, sites and comet alike.
export function scannables(state) {
  const list = [];
  for (const p of state.system.planets) list.push(p);
  for (const s of state.system.sites) {
    if (s.kind !== 'depot') list.push(s);
  }
  list.push(state.system.comet);
  return list;
}

export function surveyedCount(state) {
  return scannables(state).filter((b) => b.surveyed).length;
}

// A brand-new mission: ship at the depot's shoulder, clock full, log empty.
export function createGame(seed) {
  const system = buildSystem(seed);
  return {
    seed,
    rng: mulberry32((seed ^ 0x9e3779b9) >>> 0), // visual randomness only; never physics
    mode: 'free', // 'free' | 'shot' — shot mode never ends on the clock
    screen: 'title', // title | play | pause | over
    outcome: null, // complete | destroyed | rescue | timeup
    time: 0, // world seconds elapsed (drives the comet, the belt, banners)
    missionTime: 0, // seconds since the mission started (drives the clock)
    clock: MISSION_SECONDS,
    adrift: 0, // seconds spent out of fuel
    system,
    ship: {
      x: SHIP.startX, y: SHIP.startY,
      vx: 0, vy: 0, angle: SHIP.startAngle,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax,
      invuln: 0, thrusting: false,
    },
    resources: { ferrum: 0, he3: 0, biomass: 0, xeno: 0, silicate: 0 },
    data: 0,
    credits: 0,
    score: 0,
    timeBonus: 0,
    log: [], // newest first, render caps at 8
    scan: { target: null, progress: 0, frozen: false },
    banner: null, // { title, sub, until }
    camera: { x: SHIP.startX, y: SHIP.startY },
    particles: [],
    auto: null, // autopilot: { queue: [], current, detour }
    best: 0,
    muted: false,
    shot: null, // shot director state, set by shots.js in ?shot= mode
  };
}

// Advance the moving furniture: comet on its ellipse, rocks on their orbits.
export function stepSystem(state, dt) {
  for (const rock of state.system.belt.rocks) rock.angle += rock.speed * dt;
}

export function rockPos(rock) {
  return {
    x: BELT.cx + Math.cos(rock.angle) * rock.orbit,
    y: BELT.cy + Math.sin(rock.angle) * rock.orbit,
  };
}

export function orePos(ore) {
  const rp = rockPos(ore.rock);
  return { x: rp.x + Math.cos(ore.angle) * 34, y: rp.y + Math.sin(ore.angle) * 34 };
}
