// All drawing: the system, the ship, the HUD, the log, the star chart and
// the title / pause / mission-over screens. One function, draw(), per frame.

import { PALETTE, WORLD, STAR, SHIP, SCAN, BELT, RESOURCES, MISSION_SECONDS } from './config.js';
import { surveyedCount, scannables, rockPos, orePos, cometPosAt } from './system.js';
import { bodyPos, surfaceGap, scanCandidate } from './scan.js';
import { autopilotLabel } from './autopilot.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function draw(ctx, state, view) {
  const { w, h } = view;
  const cam = state.camera;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = PALETTE.space;
  ctx.fillRect(0, 0, w, h);

  drawSky(ctx, state, view);
  ctx.save();
  ctx.translate(w / 2 - cam.x, h / 2 - cam.y);
  drawNebulae(ctx, state, view);
  drawStar(ctx, state);
  drawBelt(ctx, state);
  drawBodies(ctx, state);
  drawShip(ctx, state);
  drawScanFx(ctx, state);
  drawParticles(ctx, state);
  drawLabels(ctx, state, view);
  ctx.restore();

  drawHud(ctx, state, view);
  if (state.banner && state.time < state.banner.until) drawBanner(ctx, state, view);
  if (state.screen === 'title') drawTitle(ctx, state, view);
  else if (state.screen === 'pause') drawPause(ctx, state, view);
  else if (state.screen === 'over') drawOver(ctx, state, view);
}

// ---- sky: parallax starfield, three layers, twinkle by world time ----

function drawSky(ctx, state, view) {
  const { w, h } = view;
  const cam = state.camera;
  for (const s of state.system.stars) {
    const par = [0.18, 0.45, 0.8][s.layer];
    let sx = (s.x - cam.x * par) % (w + 80);
    let sy = (s.y - cam.y * par) % (h + 80);
    if (sx < -40) sx += w + 80;
    if (sy < -40) sy += h + 80;
    const tw = 0.55 + 0.45 * Math.sin(state.time * 1.4 + s.tw);
    ctx.globalAlpha = (0.35 + 0.4 * par) * tw;
    ctx.fillStyle = s.layer === 2 ? '#e8f0ff' : '#aebfe0';
    ctx.beginPath();
    ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawNebulae(ctx, state, view) {
  const cam = state.camera;
  for (const n of state.system.nebulae) {
    const dx = n.x - cam.x;
    const dy = n.y - cam.y;
    if (Math.abs(dx) > view.w / 2 + n.r || Math.abs(dy) > view.h / 2 + n.r) continue;
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, `hsla(${n.hue}, 70%, 55%, ${n.a})`);
    g.addColorStop(1, `hsla(${n.hue}, 70%, 55%, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- the star, the belt, the bodies ----

function drawStar(ctx, state) {
  const { x, y, r } = state.system.star;
  const pulse = 1 + 0.02 * Math.sin(state.time * 0.8);
  const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 3.2);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
  glow.addColorStop(0.35, 'rgba(255, 150, 60, 0.16)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r * pulse);
  core.addColorStop(0, PALETTE.starCore);
  core.addColorStop(0.7, PALETTE.starGlow);
  core.addColorStop(1, '#ff7a2a');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r * pulse, 0, Math.PI * 2);
  ctx.fill();
}

function drawBelt(ctx, state) {
  const belt = state.system.belt;
  ctx.strokeStyle = 'rgba(160, 170, 200, 0.10)';
  ctx.lineWidth = 90;
  ctx.beginPath();
  ctx.arc(belt.cx, belt.cy, belt.radius * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  for (const rock of belt.rocks) {
    const p = rockPos(rock);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rock.angle * 2 + rock.spin);
    ctx.fillStyle = '#6d6a72';
    ctx.strokeStyle = '#3c3942';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rr = rock.size * rock.jag[i];
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const ore of belt.ores) {
    if (ore.taken) continue;
    const p = orePos(ore);
    const blink = 0.6 + 0.4 * Math.sin(state.time * 3 + ore.angle);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffd27f';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

function drawBodies(ctx, state) {
  for (const p of state.system.planets) drawPlanet(ctx, state, p);
  for (const s of state.system.sites) drawSite(ctx, state, s);
  drawComet(ctx, state);
}

function drawPlanet(ctx, state, p) {
  const pal = PALETTE.planet[p.kind];
  // Lit from the star side: the gradient leans toward Vesper.
  const lx = STAR.x - p.x;
  const ly = STAR.y - p.y;
  const ll = Math.hypot(lx, ly) || 1;
  const gx = p.x + (lx / ll) * p.r * 0.35;
  const gy = p.y + (ly / ll) * p.r * 0.35;
  const g = ctx.createRadialGradient(gx, gy, p.r * 0.1, p.x, p.y, p.r * 1.05);
  g.addColorStop(0, pal.light);
  g.addColorStop(0.55, pal.base);
  g.addColorStop(1, pal.dark);
  ctx.save();
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 26;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Surface marks, seeded per planet.
  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = pal.dark;
  ctx.globalAlpha = 0.55;
  for (const m of p.marks) {
    ctx.beginPath();
    ctx.ellipse(
      p.x + Math.cos(m.a) * p.r * m.d, p.y + Math.sin(m.a) * p.r * m.d,
      p.r * m.r, p.r * m.r * 0.55, m.a, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Night side: shade the half turned away from the star.
  const night = ctx.createLinearGradient(
    p.x + (lx / ll) * p.r, p.y + (ly / ll) * p.r,
    p.x - (lx / ll) * p.r, p.y - (ly / ll) * p.r,
  );
  night.addColorStop(0, 'rgba(0,0,0,0)');
  night.addColorStop(1, 'rgba(0,0,10,0.42)');
  ctx.fillStyle = night;
  ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
  ctx.restore();

  if (p.ringed) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ringTilt);
    ctx.strokeStyle = 'rgba(210, 225, 255, 0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.7, p.r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(210, 225, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.95, p.r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (p.surveyed) {
    ctx.save();
    ctx.strokeStyle = PALETTE.scanRing;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawSite(ctx, state, s) {
  if (s.kind === 'depot') {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = '#2c3d5e';
    ctx.strokeStyle = '#9db8e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7fd4ff';
    ctx.fillRect(-s.r * 0.7, -4, s.r * 1.4, 8);
    ctx.fillRect(-4, -s.r * 0.7, 8, s.r * 1.4);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (s.kind === 'derelict') {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(0.6);
    ctx.fillStyle = '#5a5148';
    ctx.strokeStyle = '#8a7f72';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-34, -10);
    ctx.lineTo(30, -14);
    ctx.lineTo(38, 0);
    ctx.lineTo(28, 12);
    ctx.lineTo(-30, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 190, 90, 0.8)';
    ctx.beginPath();
    ctx.moveTo(-8, -10);
    ctx.lineTo(-14, 10);
    ctx.stroke();
    ctx.restore();
    return;
  }
  // The Choir: a pulsing anomaly.
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.2);
  ctx.save();
  ctx.translate(s.x, s.y);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s.r * 2.2);
  g.addColorStop(0, `rgba(190, 140, 255, ${0.55 + 0.3 * pulse})`);
  g.addColorStop(1, 'rgba(190, 140, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, s.r * 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(220, 190, 255, ${0.5 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, s.r * (0.7 + 0.25 * pulse), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#e8d5ff';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawComet(ctx, state) {
  const c = state.system.comet;
  const p = cometPosAt(state.time);
  const px = p.x, py = p.y;
  // Tail points away from the star.
  const tx = px - STAR.x;
  const ty = py - STAR.y;
  const tl = Math.hypot(tx, ty) || 1;
  const tail = ctx.createLinearGradient(px, py, px + (tx / tl) * 150, py + (ty / tl) * 150);
  tail.addColorStop(0, 'rgba(180, 220, 255, 0.5)');
  tail.addColorStop(1, 'rgba(180, 220, 255, 0)');
  ctx.strokeStyle = tail;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + (tx / tl) * 150, py + (ty / tl) * 150);
  ctx.stroke();
  ctx.fillStyle = '#cfe6ff';
  ctx.beginPath();
  ctx.arc(px, py, c.r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  if (c.surveyed) {
    ctx.strokeStyle = PALETTE.scanRing;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(px, py, c.r + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ---- the ship, the scan effects, the particles ----

function drawShip(ctx, state) {
  const ship = state.ship;
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 0.75 + 0.25 * Math.sin(state.time * 42);
    const fg = ctx.createLinearGradient(-14, 0, -34 * flick, 0);
    fg.addColorStop(0, PALETTE.flameA);
    fg.addColorStop(1, 'rgba(255, 122, 60, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-12, -7);
    ctx.lineTo(-34 * flick, 0);
    ctx.lineTo(-12, 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.ship;
  ctx.strokeStyle = PALETTE.shipAccent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, -10);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath();
  ctx.arc(4, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Brief invulnerability blink.
  if (ship.invuln > 0 && Math.floor(state.time * 12) % 2 === 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 157, 107, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, SHIP.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawScanFx(ctx, state) {
  const scan = state.scan;
  if (!scan.target || scan.progress <= 0) return;
  const body = scan.target;
  const p = bodyPos(body, state.time);
  // Expanding pulse rings answer the beam.
  for (let i = 0; i < 2; i++) {
    const phase = ((state.time * 0.7 + i * 0.5) % 1);
    ctx.strokeStyle = `rgba(142, 240, 210, ${0.55 * (1 - phase)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, body.r + 12 + phase * 60, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Progress arc around the body.
  ctx.strokeStyle = PALETTE.scanRing;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, body.r + 20, -Math.PI / 2, -Math.PI / 2 + scan.progress * Math.PI * 2);
  ctx.stroke();
  // Beam from the ship to the body.
  ctx.strokeStyle = 'rgba(142, 240, 210, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(state.ship.x, state.ship.y);
  ctx.lineTo(p.x, p.y);
  ctx.stroke();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = '#ffb37f';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- labels: screen-space names that stay clear of the HUD ----

function hudRects(view) {
  return [
    { x: 0, y: 0, w: view.w, h: 66 }, // top bar
    { x: view.w - 344, y: 66, w: 344, h: view.h - 250 }, // log panel
    { x: 0, y: view.h - 96, w: view.w, h: 96 }, // bottom bar
  ];
}

function drawLabels(ctx, state, view) {
  const cam = state.camera;
  const rects = hudRects(view);
  const bodies = [...state.system.planets, ...state.system.sites, state.system.comet];
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const b of bodies) {
    const p = bodyPos(b, state.time);
    const sx = p.x - cam.x + view.w / 2;
    const sy = p.y - cam.y + view.h / 2;
    if (sx < -80 || sx > view.w + 80 || sy < -60 || sy > view.h + 60) continue;
    const label = b.surveyed ? `${b.name} ✓` : b.name;
    const ly = sy - b.r - 12;
    const lw = ctx.measureText(label).width + 12;
    const lh = 16;
    const overlaps = rects.some((r) => sx - lw / 2 < r.x + r.w && sx + lw / 2 > r.x && ly - lh / 2 < r.y + r.h && ly + lh / 2 > r.y);
    if (overlaps) continue;
    ctx.fillStyle = 'rgba(6, 10, 24, 0.6)';
    ctx.fillRect(sx - lw / 2, ly - lh / 2, lw, lh);
    ctx.fillStyle = b.surveyed ? PALETTE.scanRing : '#dbe6ff';
    ctx.fillText(label, sx, ly + 4);
  }
}

// ---- HUD ----

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w * clamp(frac, 0, 1), h, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 4, y + h - 4);
}

function drawHud(ctx, state, view) {
  const { w, h } = view;
  const ship = state.ship;

  // Top-left: fuel, hull, credits.
  panel(ctx, 12, 10, 250, 46);
  bar(ctx, 22, 18, 150, 12, ship.fuel / SHIP.fuelMax, PALETTE.fuel, `FUEL ${Math.round(ship.fuel)}`);
  bar(ctx, 22, 36, 150, 12, ship.hull / SHIP.hullMax, PALETTE.hull, `HULL ${Math.round(ship.hull)}`);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`${state.credits} cr`, 250, 40);

  // Top-centre: clock, survey count, score.
  const done = surveyedCount(state);
  panel(ctx, w / 2 - 130, 10, 260, 46);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.clock < 60 ? '#ff9d6b' : PALETTE.hud;
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(fmtClock(state.clock), w / 2 - 78, 38);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(`SURVEY ${done}/9`, w / 2 + 8, 36);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(`${state.score}`, w / 2 + 100, 38);

  // Top-right: data banked.
  panel(ctx, w - 172, 10, 160, 46);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText('DATA BANKED', w - 24, 28);
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`${state.data}`, w - 24, 46);

  // Right: discovery log, newest first, max 8.
  panel(ctx, w - 332, 66, 320, 236);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('DISCOVERY LOG', w - 320, 86);
  ctx.font = '11px system-ui, sans-serif';
  const entries = state.log.slice(0, 8);
  entries.forEach((e, i) => {
    ctx.fillStyle = i === 0 ? '#e8f0ff' : PALETTE.logText;
    ctx.fillText(truncate(ctx, e.text, 296), w - 320, 106 + i * 24);
  });
  if (entries.length === 0) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('Nothing surveyed yet. Fly to a world, hold E.', w - 320, 106);
  }

  // Bottom-left: resource figures.
  panel(ctx, 12, h - 84, 300, 72);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hud;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText('CARGO', 24, h - 62);
  ctx.font = '12px system-ui, sans-serif';
  const parts = RESOURCES.map((r) => `${r.label} ${state.resources[r.key]}${r.unit}`);
  ctx.fillStyle = PALETTE.logText;
  ctx.fillText(parts.slice(0, 3).join('   '), 24, h - 40);
  ctx.fillText(parts.slice(3).join('   '), 24, h - 22);

  // Bottom-right: star chart.
  drawMinimap(ctx, state, view);

  // Bottom-centre: context hint.
  const hint = hintLine(state);
  if (hint) {
    ctx.font = '13px system-ui, sans-serif';
    const tw = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(6, 10, 24, 0.65)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - tw / 2 - 12, h - 40, tw + 24, 26, 13);
    ctx.fill();
    ctx.fillStyle = PALETTE.hud;
    ctx.textAlign = 'center';
    ctx.fillText(hint, w / 2, h - 22);
  }
}

function truncate(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 4 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

function hintLine(state) {
  if (state.screen !== 'play') return null;
  if (state.docked) return 'Docked at Port Meridian — refuelling…';
  if (state.scooping) return 'Scooping fuel from the corona…';
  const ap = autopilotLabel(state);
  if (ap) return ap;
  const cand = scanCandidate(state);
  if (cand) return `Hold E to scan ${cand.name}`;
  if (state.ship.fuel < 35) return 'Fuel low — click Port Meridian to refuel';
  return 'W thrust · A/D steer · S brake · E scan · click to autopilot';
}

function drawMinimap(ctx, state, view) {
  const { w, h } = view;
  const mw = 200;
  const mh = 140;
  const mx = w - mw - 12;
  const my = h - mh - 12;
  panel(ctx, mx, my, mw, mh);
  const sx = mw / WORLD.w;
  const sy = mh / WORLD.h;
  const toMap = (x, y) => [mx + (x + WORLD.w / 2) * sx, my + (y + WORLD.h / 2) * sy];

  ctx.fillStyle = '#ffb347';
  const [stx, sty] = toMap(STAR.x, STAR.y);
  ctx.beginPath();
  ctx.arc(stx, sty, 4, 0, Math.PI * 2);
  ctx.fill();

  for (const p of state.system.planets) {
    const [px, py] = toMap(p.x, p.y);
    ctx.fillStyle = p.surveyed ? PALETTE.scanRing : '#dbe6ff';
    ctx.beginPath();
    ctx.arc(px, py, p.surveyed ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of state.system.sites) {
    const [px, py] = toMap(s.x, s.y);
    ctx.fillStyle = s.kind === 'depot' ? '#7fd4ff' : s.kind === 'anomaly' ? '#c99aff' : '#c9a86a';
    ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
  }
  const cp = cometPosAt(state.time);
  const [cx, cy] = toMap(cp.x, cp.y);
  ctx.fillStyle = '#cfe6ff';
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // The ship, and the viewport box around it.
  const [hx, hy] = toMap(state.ship.x, state.ship.y);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(hx, hy, 3, 0, Math.PI * 2);
  ctx.fill();
  const vw = view.w * sx;
  const vh = view.h * sy;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(hx - vw / 2, hy - vh / 2, vw, vh);
}

// ---- banner, title, pause, mission-over ----

function drawBanner(ctx, state, view) {
  const { w } = view;
  const b = state.banner;
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = PALETTE.banner;
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 8;
  ctx.fillText(b.title, w / 2, 108);
  ctx.shadowBlur = 0;
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = '#e8f0ff';
  ctx.fillText(b.sub, w / 2, 132);
}

function dim(ctx, view) {
  ctx.fillStyle = 'rgba(4, 7, 18, 0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
}

function drawTitle(ctx, state, view) {
  const { w, h } = view;
  dim(ctx, view);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f6ff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('VESPER REACH', w / 2, h / 2 - 96);
  ctx.fillStyle = '#9db8e8';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('A survey expedition across one star system', w / 2, h / 2 - 58);
  ctx.fillStyle = '#dbe6ff';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Pilot the SSV Kestrel. Survey six worlds, the derelict, the anomaly and the comet', w / 2, h / 2 - 8);
  ctx.fillText('before the 360-second mission clock runs out. Fuel makes every route a decision.', w / 2, h / 2 + 18);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('W thrust · A/D steer · S brake · E scan · click a world to fly there · P pause · M mute', w / 2, h / 2 + 58);
  if (state.best > 0) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillText(`Best score: ${state.best}`, w / 2, h / 2 + 88);
  }
  const blink = 0.6 + 0.4 * Math.sin(state.time * 3);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText('Press SPACE or click to launch', w / 2, h / 2 + 128);
  ctx.globalAlpha = 1;
}

function drawPause(ctx, state, view) {
  const { w, h } = view;
  dim(ctx, view);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2f6ff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', w / 2, h / 2 - 10);
  ctx.fillStyle = '#9db8e8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Press P or Escape to resume', w / 2, h / 2 + 28);
}

function drawOver(ctx, state, view) {
  const { w, h } = view;
  dim(ctx, view);
  const titles = {
    complete: 'MISSION COMPLETE',
    destroyed: 'SHIP LOST',
    rescue: 'RESCUED — OUT OF FUEL',
    timeup: 'TIME UP',
  };
  const subs = {
    complete: 'All nine targets surveyed. The Reach is charted.',
    destroyed: 'The Kestrel broke apart in the belt. The log survives.',
    rescue: 'The tug found you adrift. The survey ends here.',
    timeup: 'The mission clock ran out with worlds still uncharted.',
  };
  const done = surveyedCount(state);
  const rows = [
    ['Surveys completed', `${done} / 9`],
    ['Survey data', `${state.data}`],
    ['Credits earned', `${state.credits} cr`],
  ];
  if (state.outcome === 'complete') rows.push(['Time bonus', `+${state.timeBonus}`]);
  rows.push(['Total score', `${state.score}`]);
  if (state.best > 0) rows.push(['Best score', `${state.best}`]);

  // A backing panel keeps the score readable whatever drifts behind it.
  const panelTop = h / 2 - 158;
  const panelBottom = h / 2 - 28 + (rows.length - 1) * 30 + 26;
  panel(ctx, w / 2 - 230, panelTop, 460, panelBottom - panelTop);

  ctx.textAlign = 'center';
  ctx.fillStyle = state.outcome === 'complete' ? PALETTE.banner : '#ff9d6b';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(titles[state.outcome] || 'MISSION OVER', w / 2, h / 2 - 110);
  ctx.fillStyle = '#dbe6ff';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText(subs[state.outcome] || '', w / 2, h / 2 - 74);

  ctx.font = '16px system-ui, sans-serif';
  rows.forEach(([k, v], i) => {
    const y = h / 2 - 28 + i * 30;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#9db8e8';
    ctx.fillText(k, w / 2 - 12, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2f6ff';
    ctx.fillText(v, w / 2 + 12, y);
  });

  const blink = 0.6 + 0.4 * Math.sin(state.time * 3);
  ctx.globalAlpha = blink;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press SPACE or click to fly again', w / 2, h / 2 + 34 + rows.length * 30);
  ctx.globalAlpha = 1;
}
