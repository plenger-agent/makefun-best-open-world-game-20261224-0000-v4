// quests-and-route.js — the warden's road: the 12-quest chain that walks
// the whole archipelago, landmark discovery with toast and gold ink, the 36
// sun shards, and the gold dotted route that leads over hill and water to
// the current objective. Interactables (talk, ride, light, rest) resolve here.

import { G, clamp, dist2d, TAU } from './game-state.js';
import { LANDMARKS, QUESTS, SHARD_SPOTS, landmarkById } from './world-atlas.js';
import { heightAt } from './terrain-heightfield.js';
import { C, compose } from './gl-renderer.js';

export const currentQuest = () => QUESTS[G.questIndex] ?? null;

export function initQuests() {
  G.shardTaken = new Set();
  G.shrineLit = false;
  G.spireLit = false;
}

// Per-frame quest checks: discovery, shard pickup, reach objectives.
export function updateQuests(dt, events) {
  const hero = G.hero;
  for (const lm of LANDMARKS) {
    if (!G.discovered.has(lm.id) && dist2d(hero.x, hero.z, lm.x, lm.z) < 36) {
      G.discovered.add(lm.id);
      G.gold += 10;
      events.toast(lm.name, lm.lore);
      events.onDiscover?.(lm);
    }
  }
  for (let i = 0; i < SHARD_SPOTS.length; i++) {
    if (G.shardTaken.has(i)) continue;
    const [sx, sz] = SHARD_SPOTS[i];
    if (dist2d(hero.x, hero.z, sx, sz) < 3.4 && Math.abs(hero.y - heightAt(sx, sz)) < 6) {
      G.shardTaken.add(i);
      G.shards++;
      events.floater(sx, heightAt(sx, sz) + 3.4, sz, 'Sun Shard ' + G.shards + '/36', '#ffd98a');
      events.onShard?.();
      const q = currentQuest();
      if (q?.kind === 'collect') { G.questCount++; checkCountQuest(events); }
    }
  }
  const q = currentQuest();
  if (q?.kind === 'reach' && dist2d(hero.x, hero.z, q.x, q.z) < 30) {
    advanceQuest(events);
  }
  void dt;
}

function checkCountQuest(events) {
  const q = currentQuest();
  if (q && (q.kind === 'collect' || q.kind === 'slay') && G.questCount >= q.need) {
    advanceQuest(events);
  }
}
export function questKill(kind, events) {
  const q = currentQuest();
  if (q?.kind === 'slay' && q.target === kind) {
    G.questCount++;
    checkCountQuest(events);
  }
}
export function questTalked(name, events) {
  const q = currentQuest();
  if (q?.kind === 'talk' && q.target === name) advanceQuest(events);
}
export function questBossDown(events) {
  const q = currentQuest();
  if (q?.kind === 'boss') advanceQuest(events);
  G.spireLit = true;
  G.won = true;
}

function advanceQuest(events) {
  const q = currentQuest();
  if (!q) return;
  G.questIndex++;
  G.questCount = 0;
  G.gold += 25;
  if (q.title === 'Light the Moonshrine') G.hero.hearts = G.hero.maxHearts;
  const next = currentQuest();
  events.toast('Quest complete — ' + q.title,
    'Reward: ' + q.reward + (next ? '  ·  Next: ' + next.title : '  ·  The archipelago is safe.'));
  events.onQuestDone?.(q, next);
}

// What pressing E does right now, nearest first; main.js executes it and
// hud-and-chart.js shows the prompt.
export function nearestInteractable() {
  const hero = G.hero;
  if (hero.vehicle) return { label: 'E — Step off', action: 'dismount' };
  let best = null, bestD = 7;
  for (const npc of G.npcs) {
    const d = dist2d(hero.x, hero.z, npc.x, npc.z);
    if (d < bestD) { bestD = d; best = { label: 'E — Talk to ' + npc.name, action: 'talk', npc }; }
  }
  const cart = G.vehicles.cart, boat = G.vehicles.boat;
  if (dist2d(hero.x, hero.z, cart.x, cart.z) < 7) {
    best = { label: 'E — Ride the sail-cart', action: 'cart' };
  }
  if (dist2d(hero.x, hero.z, boat.x, boat.z) < 9) {
    best = { label: 'E — Sail the tide-boat', action: 'boat' };
  }
  if (dist2d(hero.x, hero.z, -55, -39.5) < 8) {
    best = G.shrineLit
      ? { label: 'E — Rest at the Moonshrine', action: 'rest' }
      : { label: 'E — Light the Moonshrine', action: 'shrine' };
  }
  return best;
}
export function lightShrine(events) {
  G.shrineLit = true;
  G.hero.hearts = G.hero.maxHearts;
  const q = currentQuest();
  if (q?.kind === 'light') advanceQuest(events);
  else events.toast('Moonshrine', 'The lantern catches. Hearts mended.');
}

// The gold route: bobbing discs stepping from the hero toward the objective,
// a light beam on the target, and a marker over quest NPCs. Sun shards spin
// above their spots with a soft glow so trails read from the road.
export function drawRouteAndShards(geo, alpha) {
  const hero = G.hero, t = G.time;
  for (let i = 0; i < SHARD_SPOTS.length; i++) {
    if (G.shardTaken.has(i)) continue;
    const [sx, sz] = SHARD_SPOTS[i];
    if (dist2d(hero.x, hero.z, sx, sz) > 190) continue;
    const sy = Math.max(heightAt(sx, sz), 0) + 2.1 + Math.sin(t * 2.2 + i) * 0.35;
    geo.octa(compose(sx, sy, sz, t * 1.8 + i, 0, 0, 0.62, 1.5, 0.62), 0.95, C(0xffc95e));
    alpha.sphere(compose(sx, sy, sz), 1.7, [1, 0.8, 0.4, 0.22], 8, 5);
  }
  const q = currentQuest();
  if (!q) return;
  const dx = q.x - hero.x, dz = q.z - hero.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 14) {
    const ux = dx / dist, uz = dz / dist;
    const steps = Math.min(16, Math.floor(dist / 7));
    for (let i = 1; i <= steps; i++) {
      const px = hero.x + ux * i * 7, pz = hero.z + uz * i * 7;
      const py = Math.max(heightAt(px, pz), 0) + 0.85 + Math.sin(t * 3.4 - i * 0.9) * 0.3;
      const fade = 1 - i / (steps + 2);
      geo.disc(px, py, pz, 1.35, C(0xffc93c), 10);
      alpha.disc(px, py - 0.12, pz, 2.1, [1, 0.8, 0.35, 0.34 * fade], 10);
    }
  }
  if (dist < 320) { // objective beam + floating marker
    const ty = Math.max(heightAt(q.x, q.z), 0);
    alpha.cyl(compose(q.x, ty, q.z), 1.5, 2.6, 46, 10, [1, 0.84, 0.42, 0.13]);
    geo.octa(compose(q.x, ty + 9.5 + Math.sin(t * 2.4) * 0.7, q.z, t * 2, 0, 0, 0.7, 1.5, 0.7),
      1.35, C(0xffd98a));
  }
  if (q.kind === 'talk') {
    const npc = G.npcs.find((n) => n.name === q.target);
    if (npc) {
      geo.octa(compose(npc.x, npc.y + 5.4 + Math.sin(t * 3) * 0.4, npc.z, t * 2.4, 0, 0, 0.6, 1.4, 0.6),
        0.85, C(0xffd98a));
    }
  }
  void clamp; void TAU; void landmarkById;
}
