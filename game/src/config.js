// Vesper Reach — all tuning numbers, palette and world data in one place.
// Nothing here touches the DOM; the sim harness imports this file directly.

export const WORLD = { w: 5200, h: 3600 };

export const STAR = { x: 0, y: 0, r: 150, name: 'Vesper' };

// Ship handling: Newtonian drift, capped so a pilot can always recover.
export const SHIP = {
  startX: -350,
  startY: 330,
  startAngle: -Math.PI / 2, // facing "up" on the chart
  radius: 14,
  thrustAccel: 260,
  turnRate: 3.4, // rad / s
  brakeAccel: 170,
  drag: 0.12, // exponential velocity damping, per second
  maxSpeed: 520,
  fuelMax: 100,
  thrustBurn: 5.5, // fuel / s while thrusting
  scanBurn: 0.4, // fuel / s while the scanner runs
  hullMax: 100,
  rockDamage: 12,
  invulnSeconds: 1,
};

// Refuelling: dock slow at the depot, or skim the star's corona.
export const REFUEL = {
  dockRange: 170, // distance to the depot centre
  dockSpeed: 70, // must be slower than this to couple
  depotRate: 26, // fuel / s while docked
  scoopRange: 420, // distance to the star centre
  scoopRate: 4, // fuel / s while scooping
};

// Scanning: hold the beam on a body until the ring closes.
export const SCAN = {
  range: 250, // distance to a body's surface
  holdSeconds: 2.5,
  autopilotRange: 150, // autopilot only starts a scan this close
  standoff: 120, // autopilot holds this far off a body's surface
  arriveRadius: 70, // a bare clicked point counts as reached inside this
};

export const MISSION_SECONDS = 360;

// Planets: position, size, character, what a survey banks.
// `give` is the resource paid on survey; `data` is survey data;
// `credits` follows from data (x2) unless a body states its own payout.
export const PLANETS = [
  { id: 'cinder', name: 'Cinder', x: -700, y: -520, r: 64, kind: 'lava',
    give: { key: 'ferrum', amount: 26, unit: 't' }, data: 100 },
  { id: 'aurelia', name: 'Aurelia', x: 920, y: -760, r: 78, kind: 'ocean',
    give: { key: 'xeno', amount: 18, unit: 'kg' }, data: 120 },
  { id: 'bramble', name: 'Bramble', x: 1520, y: 520, r: 70, kind: 'jungle',
    give: { key: 'biomass', amount: 24, unit: 't' }, data: 110 },
  { id: 'threnody', name: 'Threnody', x: -1520, y: 820, r: 66, kind: 'ice', ringed: true,
    give: { key: 'he3', amount: 22, unit: 'kg' }, data: 110 },
  { id: 'vigil', name: 'Vigil', x: 320, y: 1220, r: 58, kind: 'desert',
    give: { key: 'silicate', amount: 20, unit: 't' }, data: 90 },
  { id: 'halcyon', name: 'Halcyon', x: 2120, y: -1120, r: 84, kind: 'garden', ringed: true,
    give: { key: 'data', amount: 60, unit: 'survey data' }, data: 200 },
];

// Sites that are not planets: the depot, the derelict, the anomaly.
export const SITES = [
  { id: 'port', name: 'Port Meridian', kind: 'depot', x: -350, y: 250, r: 46,
    blurb: 'Refuel depot' },
  { id: 'wayfarer', name: 'Wayfarer-9', kind: 'derelict', x: -1920, y: -1020, r: 40,
    data: 80, credits: 240, bonus: 25, blurb: 'Derelict hauler, salvage +240 cr' },
  { id: 'choir', name: 'The Choir', kind: 'anomaly', x: 2300, y: 1320, r: 34,
    data: 150, credits: 450, bonus: 50, blurb: 'Anomaly, singing in radio' },
];

// The comet rides an ellipse around the star; its survey pays He-3 and data.
export const COMET = {
  id: 'comet', name: 'Long Winter', kind: 'comet',
  a: 1900, b: 1150, period: 240, r: 26,
  data: 60, bonus: 20, give: { key: 'he3', amount: 12, unit: 'kg' },
};

// The belt: rocks orbit the belt centre and never drift free.
export const BELT = {
  cx: -720, cy: 1120, radius: 420,
  rocks: 26, ores: 14,
  oreFerrum: 3, oreCredits: 15,
};

export const RESOURCES = [
  { key: 'ferrum', label: 'Ferrum', unit: 't' },
  { key: 'he3', label: 'Helium-3', unit: 'kg' },
  { key: 'biomass', label: 'Biomass', unit: 't' },
  { key: 'xeno', label: 'Xenocrystals', unit: 'kg' },
  { key: 'silicate', label: 'Silicate', unit: 't' },
];

export const PALETTE = {
  space: '#070a18',
  starCore: '#fff3c4',
  starGlow: '#ffb347',
  ship: '#dfe8ff',
  shipAccent: '#7fd4ff',
  flameA: '#ffd27f',
  flameB: '#ff7a3c',
  hud: '#cfe3ff',
  hudDim: '#8fa3c8',
  hudPanel: 'rgba(8, 14, 32, 0.72)',
  hudLine: 'rgba(140, 170, 220, 0.35)',
  fuel: '#7fe08a',
  hull: '#ff9d6b',
  banner: '#ffe9a8',
  logText: '#b9c8e8',
  scanRing: '#8ef0d2',
  planet: {
    lava: { base: '#b3402a', dark: '#5e1d12', light: '#ff8a4d', glow: 'rgba(255, 110, 50, 0.45)' },
    ocean: { base: '#1d6fb8', dark: '#0d3a66', light: '#7fd4ff', glow: 'rgba(80, 160, 255, 0.4)' },
    jungle: { base: '#2f7d4a', dark: '#173f26', light: '#8fe08a', glow: 'rgba(90, 200, 120, 0.35)' },
    ice: { base: '#bcd8ea', dark: '#6d93ad', light: '#ffffff', glow: 'rgba(180, 220, 255, 0.4)' },
    desert: { base: '#c99a4b', dark: '#7a5a22', light: '#f2d492', glow: 'rgba(230, 190, 90, 0.35)' },
    garden: { base: '#4f9d6e', dark: '#265c3e', light: '#b8f0c8', glow: 'rgba(120, 230, 160, 0.4)' },
  },
};

export const SHOT_SEED = 7;
