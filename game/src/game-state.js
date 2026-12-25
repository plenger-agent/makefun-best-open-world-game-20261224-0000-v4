// game-state.js — the one shared game state object every system reads and
// writes, plus the small math helpers they all need. No rendering, no DOM:
// state lives here so world, combat, quests and HUD never import each other
// in a circle.

export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const angleLerp = (a, b, t) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
};

// Deterministic seeded random so the archipelago is the same every visit:
// trees, shards and wildlife scatter identically for every player.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// G is the whole living game: clock, hero, camera, quest progress, actors.
// Systems mutate their own slice; main.js owns the loop that ticks them.
export const G = {
  time: 0,            // seconds since load (frozen in screenshot scenes)
  dayT: 0.30,         // 0..1 through the day: 0.25 dawn, 0.5 noon, 0.75 dusk
  frozen: false,      // screenshot scenes pose the world and stop the clock
  shot: null,         // ?shot= scene name when posing for a screenshot
  started: false,     // first input received (audio may start, title fades)

  hero: {
    x: 0, y: 8, z: 138, yaw: Math.PI, vy: 0,
    speed: 0, walkPhase: 0, swingT: -1, hurtT: 0,
    hearts: 5, maxHearts: 5, stamina: 1, swimming: false,
    vehicle: null,    // 'cart' | 'boat' | null
  },
  camera: { yaw: Math.PI, pitch: 0.34, dist: 15, x: 0, y: 14, z: 154 },

  questIndex: 0,
  questCount: 0,      // progress inside the current quest (kills, shards…)
  shards: 0,
  gold: 0,
  discovered: new Set(),
  toast: null,        // {title, sub, t}
  dialogue: null,     // {name, lines, i}
  boss: null,         // live boss actor while its bar shows
  chartOpen: false,
  won: false,

  enemies: [],
  npcs: [],
  deer: [],
  gulls: [],
  particles: [],
  floaters: [],       // damage numbers / pickup labels in world space
  vehicles: {
    cart: { x: 7, z: 132, yaw: 2.6, speed: 0 },
    boat: { x: 14, z: 186, yaw: 0.4, speed: 0 },
  },
  keys: new Set(),
  prompt: '',         // contextual "E — Talk to Elder Maren" hint
};
