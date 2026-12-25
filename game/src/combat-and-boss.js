// combat-and-boss.js — the wilds bite back. Three enemy kinds den in their
// biomes (bramble wolves, ember imps, tide wraiths): they notice the hero,
// chase, wind up and lunge; sword hits flash, knock back and pop damage
// numbers. At the Ember Spire sleeps Cindermaw, a lava-cored golem whose
// telegraphed slam sends a shockwave across the caldera floor.

import { G, clamp, dist2d, angleLerp, makeRng, TAU } from './game-state.js';
import { SPAWN_ZONES } from './world-atlas.js';
import { heightAt } from './terrain-heightfield.js';
import { C, compose, matMul } from './gl-renderer.js';

export const ENEMY_KINDS = {
  wolf:   { hp: 3, speed: 7.6, damage: 1, aggro: 27, reach: 2.9, name: 'Bramble Wolf' },
  imp:    { hp: 2, speed: 8.6, damage: 1, aggro: 25, reach: 2.5, name: 'Ember Imp' },
  wraith: { hp: 4, speed: 5.6, damage: 1, aggro: 29, reach: 3.1, name: 'Tide Wraith' },
};
const rng = makeRng(424242);

export function spawnEnemies() {
  G.enemies = [];
  for (const zone of SPAWN_ZONES) {
    for (let i = 0; i < zone.count; i++) {
      const a = rng() * TAU, r = rng() * zone.r;
      G.enemies.push(makeEnemy(zone.kind, zone.x + Math.sin(a) * r, zone.z + Math.cos(a) * r, zone));
    }
  }
  G.boss = {
    kind: 'cindermaw', name: 'Cindermaw, Heart of the Caldera',
    x: 166, z: -168, y: heightAt(166, -168), yaw: 2.6,
    hp: 42, maxHp: 42, state: 'sleep', stateT: 0, phase: 0,
    hurtT: 0, summoned: 0, shock: null,
  };
}
function makeEnemy(kind, x, z, zone) {
  const def = ENEMY_KINDS[kind];
  return {
    kind, x, z, y: heightAt(x, z), yaw: rng() * TAU,
    hp: def.hp, maxHp: def.hp, phase: rng() * TAU,
    vx: 0, vz: 0, attackCd: 0, windup: -1, hurtT: 0, dead: 0,
    homeX: x, homeZ: z, zone,
  };
}

// One combat tick: enemy AI, boss states, sword hits, respawns.
// events: { onHeroHurt(dmg), onKill(kind), onBossDown(), floater(x,y,z,text,col) }
export function updateCombat(dt, events) {
  const hero = G.hero;
  // Sword strike lands mid-swing, in an arc in front of the hero.
  if (hero.swingT >= 0.4 && !hero.swingHitDone) {
    hero.swingHitDone = true;
    for (const e of G.enemies) {
      if (e.dead > 0) continue;
      const d = dist2d(hero.x, hero.z, e.x, e.z);
      if (d > 5) continue;
      const toE = Math.atan2(e.x - hero.x, e.z - hero.z);
      let diff = Math.abs(((toE - hero.yaw) % TAU + TAU) % TAU);
      if (diff > Math.PI) diff = TAU - diff;
      if (diff < 1.25) hitEnemy(e, 1, events);
    }
    const b = G.boss;
    if (b && b.state !== 'sleep' && b.state !== 'dead'
        && dist2d(hero.x, hero.z, b.x, b.z) < 9.5) hitBoss(1, events);
  }

  for (const e of G.enemies) {
    if (e.dead > 0) {
      e.dead -= dt;
      if (e.dead <= 0 && dist2d(hero.x, hero.z, e.homeX, e.homeZ) > 70) {
        Object.assign(e, makeEnemy(e.kind, e.homeX, e.homeZ, e.zone));
      }
      continue;
    }
    e.hurtT = Math.max(0, e.hurtT - dt);
    e.attackCd -= dt;
    const def = ENEMY_KINDS[e.kind];
    const dHero = dist2d(hero.x, hero.z, e.x, e.z);
    const aggro = dHero < def.aggro && !hero.vehicle;
    let mx = 0, mz = 0, speed = 0;
    if (e.windup >= 0) {
      e.windup += dt;
      e.yaw = angleLerp(e.yaw, Math.atan2(hero.x - e.x, hero.z - e.z), dt * 6);
      if (e.windup > 0.42) {
        e.windup = -1;
        e.attackCd = 1.15;
        e.vx += Math.sin(e.yaw) * 13; e.vz += Math.cos(e.yaw) * 13; // the lunge
        if (dHero < def.reach + 1.1) events.onHeroHurt(def.damage);
      }
    } else if (aggro && dHero > def.reach * 0.8) {
      e.yaw = angleLerp(e.yaw, Math.atan2(hero.x - e.x, hero.z - e.z), dt * 5);
      mx = Math.sin(e.yaw); mz = Math.cos(e.yaw); speed = def.speed;
    } else if (aggro && e.attackCd <= 0) {
      e.windup = 0;
    } else if (!aggro) {
      // Wander the den.
      e.phase += dt * 0.4;
      const wx = e.homeX + Math.sin(e.phase * 0.7 + e.homeZ) * 14;
      const wz = e.homeZ + Math.cos(e.phase * 0.53 + e.homeX) * 14;
      if (dist2d(wx, wz, e.x, e.z) > 2) {
        e.yaw = angleLerp(e.yaw, Math.atan2(wx - e.x, wz - e.z), dt * 2.5);
        mx = Math.sin(e.yaw); mz = Math.cos(e.yaw); speed = def.speed * 0.32;
      }
    }
    e.x += (mx * speed + e.vx) * dt;
    e.z += (mz * speed + e.vz) * dt;
    e.vx *= Math.pow(0.0015, dt); e.vz *= Math.pow(0.0015, dt);
    e.phase += dt * (speed > 1 ? speed * 1.5 : 2);
    const ground = heightAt(e.x, e.z);
    e.y = e.kind === 'wraith' ? Math.max(ground, 0) + 1.6 + Math.sin(G.time * 2 + e.phase) * 0.35
      : e.kind === 'imp' ? ground + Math.abs(Math.sin(e.phase * 1.6)) * 0.85
      : ground;
  }
  updateBoss(dt, events);
}

function hitEnemy(e, dmg, events) {
  e.hp -= dmg;
  e.hurtT = 0.22;
  const hero = G.hero;
  const a = Math.atan2(e.x - hero.x, e.z - hero.z);
  e.vx += Math.sin(a) * 11; e.vz += Math.cos(a) * 11;
  events.floater(e.x, e.y + 3.4, e.z, `${dmg}`, '#ffe9a8');
  events.onHit?.();
  if (e.hp <= 0) {
    e.dead = 24;
    events.floater(e.x, e.y + 4.2, e.z, ENEMY_KINDS[e.kind].name + ' down', '#ffd98a');
    events.onKill(e.kind, e);
  }
}

function updateBoss(dt, events) {
  const b = G.boss, hero = G.hero;
  if (!b || b.state === 'dead') return;
  b.hurtT = Math.max(0, b.hurtT - dt);
  b.stateT += dt;
  const dHero = dist2d(hero.x, hero.z, b.x, b.z);
  if (b.state === 'sleep') {
    if (dHero < 46) { b.state = 'wake'; b.stateT = 0; events.onBossWake?.(); }
    return;
  }
  if (b.state === 'wake' && b.stateT > 1.6) { b.state = 'chase'; b.stateT = 0; }
  if (b.state === 'chase') {
    b.yaw = angleLerp(b.yaw, Math.atan2(hero.x - b.x, hero.z - b.z), dt * 1.6);
    if (dHero > 10.5) {
      b.x += Math.sin(b.yaw) * 4.6 * dt;
      b.z += Math.cos(b.yaw) * 4.6 * dt;
      b.phase += dt * 3.4;
    } else if (b.stateT > 1.1) { b.state = 'telegraph'; b.stateT = 0; }
    b.y = heightAt(b.x, b.z);
  } else if (b.state === 'telegraph') {
    if (b.stateT > 0.95) {
      b.state = 'slam'; b.stateT = 0;
      b.shock = { r: 2, hit: false };
      events.onSlam?.();
    }
  } else if (b.state === 'slam') {
    if (b.shock) {
      b.shock.r += dt * 26;
      if (!b.shock.hit && Math.abs(dHero - b.shock.r) < 3.2 && !hero.vehicle) {
        b.shock.hit = true;
        events.onHeroHurt(1);
      }
      if (b.shock.r > 34) b.shock = null;
    }
    if (b.stateT > 1.5) { b.state = 'chase'; b.stateT = 0; }
  }
  // Phase summons: imps crawl from the lava at 2/3 and 1/3 health.
  const frac = b.hp / b.maxHp;
  if ((frac < 0.66 && b.summoned < 1) || (frac < 0.33 && b.summoned < 2)) {
    b.summoned++;
    for (let i = 0; i < 3; i++) {
      const a = rng() * TAU;
      G.enemies.push(makeEnemy('imp', b.x + Math.sin(a) * 16, b.z + Math.cos(a) * 16, null));
    }
    events.floater(b.x, b.y + 15, b.z, 'Cindermaw calls the imps!', '#ffab66');
  }
}
function hitBoss(dmg, events) {
  const b = G.boss;
  b.hp -= dmg;
  b.hurtT = 0.2;
  events.floater(b.x, b.y + 13.5, b.z, `${dmg}`, '#ffe9a8');
  events.onHit?.();
  if (b.hp <= 0) {
    b.state = 'dead';
    events.onBossDown();
  }
}

// ---- drawing ----
export function drawEnemies(geo, alpha) {
  for (const e of G.enemies) {
    if (e.dead > 0) continue;
    if (dist2d(G.hero.x, G.hero.z, e.x, e.z) > 230) continue;
    if (e.kind === 'wolf') drawWolf(geo, e);
    else if (e.kind === 'imp') drawImp(geo, e);
    else drawWraith(geo, alpha, e);
    if (e.hp < e.maxHp) { // slim health pip over wounded enemies
      const w = 1.7 * (e.hp / e.maxHp);
      geo.box(compose(e.x, e.y + (e.kind === 'wolf' ? 3.3 : 3.9), e.z, G.camera.yaw),
        w, 0.22, 0.1, C(0xe84a3c));
    }
  }
  drawBoss(geo, alpha);
}
function drawWolf(geo, e) {
  const flash = e.hurtT > 0;
  const fur = flash ? C(0xf2f2f2) : C(0x5d5648);
  const base = compose(e.x, e.y, e.z, e.yaw);
  const run = Math.sin(e.phase * 2.2);
  geo.box(matMul(base, compose(0, 1.55, 0)), 1.05, 1.1, 2.7, fur);
  geo.box(matMul(base, compose(0, 2.05, 1.6)), 0.85, 0.85, 1.1, fur);
  geo.cone(matMul(base, compose(0, 1.9, 2.55, 0, Math.PI / 2)), 0.34, 1.0, 5, C(0x4a4438));
  for (const s of [-1, 1]) {
    geo.cone(matMul(base, compose(s * 0.32, 2.75, 1.35)), 0.24, 0.7, 4, fur);
    geo.box(matMul(base, compose(s * 0.24, 2.2, 2.12)), 0.17, 0.17, 0.1, C(0xff4438));
    for (const f of [-1, 1]) {
      const leg = matMul(base, matMul(compose(s * 0.38, 1.15, f * 1.0, 0, run * s * f * 0.7), compose(0, -0.55, 0)));
      geo.box(leg, 0.32, 1.2, 0.36, fur);
    }
  }
  geo.box(matMul(base, compose(0, 1.95, -1.7, 0, 0.7)), 0.4, 1.5, 0.4, fur); // tail
}
function drawImp(geo, e) {
  const flash = e.hurtT > 0;
  const skin = flash ? C(0xffffff) : C(0xe86a2e);
  const base = compose(e.x, e.y, e.z, e.yaw);
  geo.sphere(matMul(base, compose(0, 1.25, 0, 0, 0, 0, 1, 1.15, 1)), 0.85, skin, 8, 6);
  geo.sphere(matMul(base, compose(0, 2.45, 0)), 0.68, skin, 8, 6);
  for (const s of [-1, 1]) {
    geo.cone(matMul(base, compose(s * 0.52, 3.15, 0, 0, 0, -s * 0.5)), 0.22, 1.05, 5, C(0x3a2a1c));
    geo.box(matMul(base, compose(s * 0.26, 2.55, 0.6)), 0.2, 0.24, 0.12, C(0xffe95e));
    const arm = matMul(base, matMul(compose(s * 0.9, 1.8, 0, 0, Math.sin(e.phase * 3 + s) * 0.9, s * 0.5), compose(0, -0.5, 0)));
    geo.box(arm, 0.34, 1.15, 0.38, skin);
    geo.cone(matMul(base, compose(s * 0.4, 0.35, 0, 0, Math.PI)), 0.3, 0.8, 5, C(0xc74a1e));
  }
  geo.octa(matMul(base, compose(0, 1.35, 0.72, 0, 0, 0, 0.7, 1.2, 0.4)), 0.42, C(0xffb36b)); // ember heart
}
function drawWraith(geo, alpha, e) {
  const flash = e.hurtT > 0;
  const robe = flash ? [1, 1, 1, 0.85] : [0.55, 0.45, 0.85, 0.72];
  const base = compose(e.x, e.y, e.z, e.yaw);
  alpha.cyl(matMul(base, compose(0, 0, 0)), 1.05, 0.5, 2.9, 8, robe);
  alpha.sphere(matMul(base, compose(0, 3.35, 0)), 0.58, [0.88, 0.9, 0.98, 0.9], 8, 6);
  for (const s of [-1, 1]) {
    geo.box(matMul(base, compose(s * 0.22, 3.45, 0.5)), 0.16, 0.22, 0.1, C(0x9ae8ff));
    const arm = matMul(base, matMul(compose(s * 0.75, 2.7, 0.2, 0, -0.9 + Math.sin(e.phase + s) * 0.25, s * 0.4), compose(0, -0.55, 0)));
    alpha.box(arm, 0.34, 1.3, 0.38, robe);
  }
  alpha.disc(e.x, Math.max(heightAt(e.x, e.z), 0) + 0.16, e.z, 1.7, [0.6, 0.5, 0.95, 0.3], 14);
}

// Cindermaw: a 13-unit lava-cored golem. Arms rise through the telegraph
// (red ring on the ground), slam down, and the shockwave ring expands.
export function drawBoss(geo, alpha) {
  const b = G.boss;
  if (!b) return;
  const t = G.time;
  const crouch = b.state === 'sleep' ? 0.62 : b.state === 'telegraph' ? 1.06 : 1;
  const base = compose(b.x, b.y, b.z, b.yaw, 0, 0, 1, crouch, 1);
  const rock = b.hurtT > 0 ? C(0xd8d2cc) : C(0x554a5c);
  const rock2 = C(0x6a5c6e);
  geo.box(matMul(base, compose(0, 6.4, 0)), 6.4, 6.8, 4.6, rock);                 // torso
  geo.box(matMul(base, compose(0, 3.2, 0)), 5.2, 3.4, 4.2, rock2);                // hips
  const corePulse = 0.85 + Math.sin(t * 3.2) * 0.15;
  geo.octa(matMul(base, compose(0, 6.9, 2.45, 0, 0, 0, 1, 1.35, 0.55)), 1.9 * corePulse, C(0xff7a2e));
  geo.octa(matMul(base, compose(0, 6.9, 2.6, 0, 0, 0, 0.62, 0.85, 0.4)), 1.5, C(0xffd98a));
  geo.box(matMul(base, compose(0, 11, 0.3)), 3.1, 2.7, 3, rock);                  // head
  geo.box(matMul(base, compose(0, 10.1, 1.95)), 2.4, 0.9, 0.7, rock2);            // jaw
  for (const s of [-1, 1]) {
    geo.box(matMul(base, compose(s * 0.85, 11.5, 1.85)), 0.55, 0.4, 0.2, C(0xffb36b)); // eyes
    geo.cone(matMul(base, compose(s * 2.1, 12.2, -0.4, 0, -0.5, -s * 0.85)), 0.65, 3.6, 6, C(0x2a2430));
    geo.octa(matMul(base, compose(s * 3.9, 9.6, 0, 0, 0, s * 0.4, 0.8, 1.4, 0.8)), 1.7, rock2); // shoulder spikes
    // Legs stomp with the chase phase.
    const stomp = b.state === 'chase' ? Math.sin(b.phase + (s > 0 ? Math.PI : 0)) * 0.4 : 0;
    const leg = matMul(base, matMul(compose(s * 1.9, 3.4, 0, 0, stomp), compose(0, -1.6, 0)));
    geo.box(leg, 2.1, 3.6, 2.4, rock);
    geo.box(matMul(leg, compose(0, -1.95, 0.5)), 2.5, 0.9, 3.4, rock2);
    // Arms: hang, rear up for the telegraph, crash down on the slam.
    let armPitch = Math.sin(t * 1.4 + s) * 0.12;
    if (b.state === 'telegraph') armPitch = -2.75 * clamp(b.stateT / 0.95, 0, 1);
    else if (b.state === 'slam') armPitch = -2.75 + clamp(b.stateT / 0.16, 0, 1) * 3.1;
    else if (b.state === 'sleep') armPitch = 0.55;
    const arm = matMul(base, matMul(compose(s * 4.3, 9.2, 0, 0, armPitch, s * 0.22), compose(0, -2.6, 0)));
    geo.box(arm, 2.3, 5.6, 2.5, rock);
    geo.box(matMul(arm, compose(0, -3.6, 0.3)), 3.1, 2.2, 3.3, rock2);           // fist
    for (let f = -1; f <= 1; f++) {
      geo.cone(matMul(arm, compose(f * 1.0, -5.1, 0.9, 0, Math.PI)), 0.42, 1.5, 5, C(0x2a2430));
    }
    // Lava cracks down the arms.
    geo.box(matMul(arm, compose(s * 1.18, -1.4, 0)), 0.16, 3.6, 0.7, C(0xff7a2e));
  }
  if (b.state === 'telegraph') {
    const p = clamp(b.stateT / 0.95, 0, 1);
    alpha.ring(b.x, b.y + 0.25, b.z, 8.5 + p * 3, 11 + p * 3.4, [1, 0.3, 0.18, 0.35 + p * 0.45], 36);
    alpha.disc(b.x, b.y + 0.2, b.z, 11 + p * 3.4, [1, 0.35, 0.15, 0.12 + p * 0.14], 30);
  }
  if (b.shock) {
    alpha.ring(b.x, b.y + 0.4, b.z, b.shock.r - 2.4, b.shock.r + 1.2, [1, 0.55, 0.25, 0.75], 40);
    alpha.ring(b.x, b.y + 1.1, b.z, b.shock.r - 1.2, b.shock.r + 0.4, [1, 0.8, 0.5, 0.5], 40);
  }
  alpha.disc(b.x, b.y + 0.16, b.z, 7.5, [1, 0.45, 0.16, 0.2 + Math.sin(t * 3) * 0.06], 24);
}
