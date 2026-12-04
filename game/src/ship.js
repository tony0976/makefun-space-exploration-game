// The SSV Kestrel: Newtonian thrust and drift, fuel, hull, docking, scooping
// and the asteroid belt. Pure logic — no canvas, no input listeners.

import { SHIP, REFUEL, BELT, STAR } from './config.js';
import { rockPos, orePos } from './system.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// One physics step. `input` is { thrust, turn (-1..1), brake }.
export function stepShip(state, input, dt) {
  const ship = state.ship;
  const sys = state.system;

  if (ship.invuln > 0) ship.invuln -= dt;

  // Steering: turn first, then thrust along the nose.
  ship.angle += input.turn * SHIP.turnRate * dt;
  ship.thrusting = false;
  if (input.thrust && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * SHIP.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.thrustBurn * dt);
    ship.thrusting = true;
    spawnExhaust(state, dt);
  }
  if (input.brake) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 0.01) {
      const cut = Math.min(sp, SHIP.brakeAccel * dt);
      ship.vx -= (ship.vx / sp) * cut;
      ship.vy -= (ship.vy / sp) * cut;
    }
  }

  // Drag and the speed cap keep drift readable instead of endless.
  const damp = Math.exp(-SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // The chart has edges: bounce softly instead of letting the ship leave.
  const hw = 2600, hh = 1800;
  if (ship.x < -hw) { ship.x = -hw; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > hw) { ship.x = hw; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < -hh) { ship.y = -hh; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > hh) { ship.y = hh; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Docking at Port Meridian: slow and close couples the fuel line.
  const depot = sys.sites.find((s) => s.kind === 'depot');
  const dDepot = dist(ship.x, ship.y, depot.x, depot.y);
  const curSpeed = Math.hypot(ship.vx, ship.vy);
  state.docked = dDepot < REFUEL.dockRange && curSpeed < REFUEL.dockSpeed;
  if (state.docked) {
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + REFUEL.depotRate * dt);
  }

  // Skimming the star's corona scoops a little fuel — and the star itself
  // is a hazard the autopilot keeps its distance from.
  const dStar = dist(ship.x, ship.y, STAR.x, STAR.y);
  state.scooping = dStar < REFUEL.scoopRange && dStar > STAR.r + SHIP.radius;
  if (state.scooping) {
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + REFUEL.scoopRate * dt);
  }
  if (dStar < STAR.r + SHIP.radius) {
    // Brushed the photosphere: shove the ship out and scar the hull.
    const push = (STAR.r + SHIP.radius + 4 - dStar);
    const nx = (ship.x - STAR.x) / (dStar || 1);
    const ny = (ship.y - STAR.y) / (dStar || 1);
    ship.x += nx * push;
    ship.y += ny * push;
    ship.vx += nx * 220;
    ship.vy += ny * 220;
    hurtShip(state, 8, 'Solar flare brush');
  }

  // Belt rocks: a hit costs hull, knocks the ship away, then a grace second.
  if (ship.invuln <= 0) {
    for (const rock of sys.belt.rocks) {
      const rp = rockPos(rock);
      const d = dist(ship.x, ship.y, rp.x, rp.y);
      if (d < rock.size + SHIP.radius) {
        const nx = (ship.x - rp.x) / (d || 1);
        const ny = (ship.y - rp.y) / (d || 1);
        ship.x = rp.x + nx * (rock.size + SHIP.radius + 2);
        ship.y = rp.y + ny * (rock.size + SHIP.radius + 2);
        ship.vx += nx * 180;
        ship.vy += ny * 180;
        hurtShip(state, SHIP.rockDamage, 'Asteroid strike');
        break;
      }
    }
  }

  // Ore pickups in the belt pay Ferrum and a few credits.
  for (const ore of sys.belt.ores) {
    if (ore.taken) continue;
    const op = orePos(ore);
    if (dist(ship.x, ship.y, op.x, op.y) < SHIP.radius + 14) {
      ore.taken = true;
      state.resources.ferrum += BELT.oreFerrum;
      state.credits += BELT.oreCredits;
      addLog(state, `Ore recovered: +${BELT.oreFerrum}t Ferrum, +${BELT.oreCredits} cr`);
    }
  }
}

function hurtShip(state, amount, what) {
  const ship = state.ship;
  ship.hull = Math.max(0, ship.hull - amount);
  ship.invuln = SHIP.invulnSeconds;
  addLog(state, `${what}: hull -${amount}`);
  state.lastHit = { what, at: state.time };
}

export function addLog(state, text) {
  state.log.unshift({ text, at: state.time });
  if (state.log.length > 24) state.log.length = 24;
}

function spawnExhaust(state, dt) {
  const ship = state.ship;
  const rng = state.rng;
  // A couple of sparks a step, drifting backwards off the nozzle.
  for (let i = 0; i < 2; i++) {
    const back = ship.angle + Math.PI;
    state.particles.push({
      x: ship.x + Math.cos(back) * 16,
      y: ship.y + Math.sin(back) * 16,
      vx: Math.cos(back + (rng() - 0.5) * 0.7) * 90 + ship.vx * 0.4,
      vy: Math.sin(back + (rng() - 0.5) * 0.7) * 90 + ship.vy * 0.4,
      life: 0.5, max: 0.5,
      size: 2 + rng() * 2,
    });
  }
  if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
}

export function stepParticles(state, dt) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}
