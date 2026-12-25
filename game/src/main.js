// main.js — Tidewarden boot and game loop. Builds the island once (terrain,
// props, chart bake), then each frame: input and hero physics, combat,
// quests, wildlife, weather, and a render pass (sky, terrain, props, water,
// actors, glow) under the HUD. ?shot=cover|boss|voyage|chart poses frozen
// scenes for the entry screenshots — real renders of this same code.

import { G, clamp, dist2d, makeRng, TAU } from './game-state.js';
import { NPC_DEFS, landmarkById } from './world-atlas.js';
import { heightAt, biomeAt, buildTerrainGeo, bakeChartCanvas } from './terrain-heightfield.js';
import {
  initRenderer, uploadStatic, drawStatic, drawDynamic, setSceneUniforms, drawSky,
  Geo, C, compose, matMul, matPerspective, matLookAt,
} from './gl-renderer.js';
import { lightAt, buildWaterGeo, sunViewPos } from './sky-and-sea.js';
import { buildStaticProps, drawLivingProps } from './props-and-landmarks.js';
import { drawHero, drawNpc, drawDeer, drawGull, drawCart, drawBoat } from './hero-and-actors.js';
import { spawnEnemies, updateCombat, drawEnemies } from './combat-and-boss.js';
import {
  initQuests, updateQuests, questKill, questTalked, questBossDown,
  nearestInteractable, lightShrine,
} from './quests-and-route.js';
import { drawRouteAndShards } from './quests-and-route.js';
import { initInput, updateHero, updateCamera } from './input-and-camera.js';
import { initHud, updateHud, showToast } from './hud-and-chart.js';
import { startAudio, sfx } from './synth-audio.js';

const canvas = document.getElementById('game');
const R = initRenderer(canvas);
const terrainMesh = uploadStatic(R, buildTerrainGeo());
const propsMesh = uploadStatic(R, buildStaticProps());
const chartBake = bakeChartCanvas(384);

initQuests();
spawnEnemies();
G.npcs = NPC_DEFS.map((d) => ({ ...d, y: heightAt(d.x, d.z), yaw: 2.8 }));
const rng = makeRng(13579);
G.deer = Array.from({ length: 9 }, (_, i) => {
  const x = -175 + (rng() - 0.5) * 110, z = -40 + (rng() - 0.5) * 110;
  return { x, z, y: heightAt(x, z), yaw: rng() * TAU, speed: 0, phase: rng() * TAU, seed: i };
});
G.gulls = Array.from({ length: 14 }, (_, i) => {
  const centers = [[6, 185], [45, 262], [238, 118], [150, 185], [-70, 278]];
  const [cx, cz] = centers[i % centers.length];
  return { cx, cz, r: 16 + rng() * 26, h: 15 + rng() * 14, a: rng() * TAU,
    speed: 0.14 + rng() * 0.12, seed: i * 1.37, x: cx, y: 20, z: cz, yaw: 0 };
});
G.hero.y = heightAt(G.hero.x, G.hero.z);
G.vehicles.cart.wheelRot = 0;

// ---- events shared by combat and quests ----
const events = {
  toast: (title, sub) => { showToast(title, sub); },
  floater: (x, y, z, text, col) => G.floaters.push({ x, y, z, text, col, t: 0 }),
  onDiscover: () => sfx.discover(),
  onShard: () => sfx.shard(),
  onQuestDone: () => sfx.quest(),
  onHit: () => sfx.hit(),
  onKill: (kind) => questKill(kind, events),
  onBossWake: () => { showToast('Cindermaw wakes', 'The Heart of the Caldera rises. Watch for the raised arms — then run.'); sfx.wake(); },
  onSlam: () => { sfx.slam(); shake = 0.55; },
  onBossDown: () => {
    questBossDown(events);
    showToast('Cindermaw falls', 'The Ember Spire catches light. Dawn comes to the archipelago, warden.');
    sfx.quest();
  },
  onHeroHurt: (dmg) => {
    if (G.hero.hurtT > 0.35 || G.frozen) return;
    G.hero.hearts -= dmg;
    G.hero.hurtT = 0.9;
    shake = Math.max(shake, 0.3);
    sfx.hurt();
    const flash = document.getElementById('hurtflash');
    flash.style.opacity = 1;
    setTimeout(() => { flash.style.opacity = 0; }, 60);
    if (G.hero.hearts <= 0) {
      G.hero.hearts = G.hero.maxHearts;
      G.hero.vehicle = null;
      const shrine = G.shrineLit;
      G.hero.x = shrine ? -55 : 0;
      G.hero.z = shrine ? -28 : 138;
      G.hero.y = heightAt(G.hero.x, G.hero.z);
      showToast('The tide carries you home', shrine ? 'You wake at the Moonshrine, lantern still lit.' : 'You wake in Port Saffron. Elder Maren pretends not to worry.');
    }
  },
};
let shake = 0;

// ---- input wiring ----
let stepAcc = 0;
initInput(canvas, {
  onAnyInput: () => {
    if (!G.started) {
      G.started = true;
      document.getElementById('splash').classList.add('gone');
    }
    startAudio();
  },
  onSwing: () => sfx.swing(),
  onStep: (hero) => {
    stepAcc += hero.speed;
    if (stepAcc > 26) { stepAcc = 0; hero.swimming ? sfx.splash() : sfx.step(); }
  },
  onVehicle: () => {},
  onToggleChart: () => {
    G.chartOpen = !G.chartOpen;
    document.getElementById('chart').classList.toggle('show', G.chartOpen);
  },
  onEscape: () => {
    if (G.chartOpen) {
      G.chartOpen = false;
      document.getElementById('chart').classList.remove('show');
    } else if (G.dialogue) G.dialogue = null;
  },
  onInteract: () => {
    if (G.dialogue) {
      G.dialogue.i++;
      sfx.talk();
      if (G.dialogue.i >= G.dialogue.lines.length) {
        const name = G.dialogue.name;
        G.dialogue = null;
        questTalked(name, events);
      }
      return;
    }
    const act = nearestInteractable();
    if (!act) return;
    if (act.action === 'talk') {
      G.dialogue = { name: act.npc.name, lines: act.npc.lines, i: 0 };
      sfx.talk();
    } else if (act.action === 'cart' || act.action === 'boat') {
      G.hero.vehicle = act.action;
      const v = G.vehicles[act.action];
      G.camera.yaw = v.yaw;
      showToast(act.action === 'cart' ? 'The sail-cart' : 'The tide-boat',
        'W/S to ' + (act.action === 'cart' ? 'roll' : 'sail') + ', A/D to steer, E to step off.');
    } else if (act.action === 'dismount') {
      const v = G.vehicles[G.hero.vehicle];
      G.hero.vehicle = null;
      G.hero.x = v.x + Math.cos(v.yaw) * 4;
      G.hero.z = v.z - Math.sin(v.yaw) * 4;
      G.hero.y = Math.max(heightAt(G.hero.x, G.hero.z), -0.5);
      v.speed = 0;
    } else if (act.action === 'shrine') {
      lightShrine(events);
      sfx.discover();
    } else if (act.action === 'rest') {
      G.hero.hearts = G.hero.maxHearts;
      showToast('Moonshrine', 'You rest a while. Hearts mended, lantern bright.');
    }
  },
});

// ---- wildlife + weather ----
function updateWildlife(dt) {
  for (const deer of G.deer) {
    const dHero = dist2d(G.hero.x, G.hero.z, deer.x, deer.z);
    if (dHero < 17) {
      deer.yaw = Math.atan2(deer.x - G.hero.x, deer.z - G.hero.z);
      deer.speed = 11;
    } else {
      deer.speed = Math.max(0, deer.speed - dt * 6);
      if (rng() < dt * 0.25) deer.yaw += (rng() - 0.5) * 2.4;
      if (deer.speed < 0.4 && rng() < dt * 0.4) deer.speed = 2.2;
    }
    deer.x = clamp(deer.x + Math.sin(deer.yaw) * deer.speed * dt, -300, 300);
    deer.z = clamp(deer.z + Math.cos(deer.yaw) * deer.speed * dt, -300, 300);
    deer.y = heightAt(deer.x, deer.z);
    deer.phase += dt * (2 + deer.speed * 1.6);
  }
  for (const gull of G.gulls) {
    gull.a += dt * gull.speed * (gull.seed % 2 ? 1 : -1);
    gull.x = gull.cx + Math.sin(gull.a) * gull.r;
    gull.z = gull.cz + Math.cos(gull.a) * gull.r;
    gull.y = gull.h + Math.sin(G.time * 0.8 + gull.seed) * 2.2;
    gull.yaw = gull.a + (gull.seed % 2 ? Math.PI / 2 : -Math.PI / 2) + Math.PI;
  }
  for (const npc of G.npcs) {
    const d = dist2d(G.hero.x, G.hero.z, npc.x, npc.z);
    if (d < 13) npc.yaw = Math.atan2(G.hero.x - npc.x, G.hero.z - npc.z);
  }
}

// Weather particles by biome + vehicle wake/dust + victory fireworks.
const MAX_PARTICLES = 460;
function updateParticles(dt, light) {
  const hero = G.hero;
  const biome = biomeAt(hero.x, hero.z);
  const spawn = (n, make) => {
    for (let i = 0; i < n && G.particles.length < MAX_PARTICLES; i++) G.particles.push(make());
  };
  const around = (r) => [hero.x + (rng() - 0.5) * r * 2, hero.z + (rng() - 0.5) * r * 2];
  if (!G.frozen) {
    if (biome === 'snow') spawn(7, () => { const [x, z] = around(46);
      return { x, y: hero.y + 16 + rng() * 8, z, vx: -1.6, vy: -3.4, vz: 0.8, life: 5, col: [1, 1, 1, 0.9], size: 0.34 }; });
    else if (biome === 'caldera') spawn(6, () => { const [x, z] = around(50);
      return { x, y: hero.y + 13 + rng() * 9, z, vx: 1.4, vy: -1.7, vz: -0.6, life: 6, col: [0.95, 0.55, 0.3, 0.85], size: 0.3 }; });
    else if (biome === 'forest' || biome === 'isles') {
      const firefly = light.night > 0.35;
      spawn(3, () => { const [x, z] = around(40);
        return { x, y: Math.max(heightAt(x, z), 0) + 1.4 + rng() * 3.4, z,
          vx: (rng() - 0.5) * 1.6, vy: (rng() - 0.5) * 0.7, vz: (rng() - 0.5) * 1.6,
          life: 4.5, col: firefly ? [0.75, 1, 0.5, 0.95] : [1, 0.82, 0.88, 0.8], size: 0.3 }; });
    } else if (biome === 'desert') spawn(4, () => { const [x, z] = around(48);
      return { x, y: hero.y + 1 + rng() * 5, z, vx: 5.5, vy: -0.4, vz: 1.2, life: 3.4, col: [0.95, 0.8, 0.52, 0.55], size: 0.36 }; });
    if (hero.vehicle && Math.abs(G.vehicles[hero.vehicle].speed) > 4) {
      const v = G.vehicles[hero.vehicle];
      spawn(4, () => ({
        x: v.x - Math.sin(v.yaw) * 4 + (rng() - 0.5) * 2.4,
        y: hero.vehicle === 'boat' ? 0.35 : heightAt(v.x, v.z) + 0.5,
        z: v.z - Math.cos(v.yaw) * 4 + (rng() - 0.5) * 2.4,
        vx: (rng() - 0.5) * 2, vy: hero.vehicle === 'boat' ? 0.7 : 1.3, vz: (rng() - 0.5) * 2,
        life: 1.5, col: hero.vehicle === 'boat' ? [0.92, 0.97, 1, 0.8] : [0.85, 0.72, 0.5, 0.55],
        size: 0.55,
      }));
    }
    if (G.won && rng() < dt * 1.4) { // fireworks over the lit spire
      const cx = 172 + (rng() - 0.5) * 60, cz = -178 + (rng() - 0.5) * 40;
      const cy = heightAt(cx, cz) + 52 + rng() * 18;
      const hue = [C(0xffd98a), C(0xff8ab0), C(0x8ae8ff), C(0xb8ff9a)][Math.floor(rng() * 4)];
      spawn(42, () => {
        const a = rng() * TAU, e = (rng() - 0.5) * Math.PI, sp = 7 + rng() * 9;
        return { x: cx, y: cy, z: cz, vx: Math.cos(a) * Math.cos(e) * sp,
          vy: Math.sin(e) * sp, vz: Math.sin(a) * Math.cos(e) * sp,
          life: 1.9, col: [hue[0], hue[1], hue[2], 0.95], size: 0.5, grav: 5.5 };
      });
    }
  }
  G.particles = G.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of G.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.grav) p.vy -= p.grav * dt;
  }
}
function drawParticles(alpha) {
  for (const p of G.particles) {
    const a = clamp(p.life, 0, 1);
    const col = [p.col[0], p.col[1], p.col[2], p.col[3] * a];
    if (p.flat) alpha.disc(p.x, p.y, p.z, p.size, col, 9);
    else alpha.box(compose(p.x, p.y, p.z, G.camera.yaw), p.size, p.size, p.size * 0.3, col);
  }
}

// ---- screenshot scenes: pose the living world, freeze the clock ----
function poseShot(name) {
  G.shot = name;
  G.frozen = true;
  G.started = true;
  document.getElementById('splash').classList.add('gone');
  const hero = G.hero, cam = G.camera;
  const discover = (ids) => ids.forEach((id) => G.discovered.add(id));
  if (name === 'cover') {
    G.dayT = 0.276; G.time = 40;
    hero.x = 3; hero.z = 150; hero.yaw = 2.92; hero.speed = 6; hero.walkPhase = 2.2;
    hero.y = heightAt(hero.x, hero.z);
    G.vehicles.cart.x = 11.5; G.vehicles.cart.z = 142; G.vehicles.cart.yaw = 2.9;
    cam.yaw = 2.92; cam.pitch = 0.21; cam.dist = 13.5; cam.offsetX = 3.4;
    G.questIndex = 7; G.shards = 14; G.gold = 160;
    discover(['saffron', 'docks', 'windmills', 'kingsgate', 'forge', 'cove', 'lantern', 'shrine']);
  } else if (name === 'boss') {
    G.dayT = 0.708; G.time = 23;
    hero.x = 148; hero.z = -141; hero.yaw = 2.62; hero.swingT = 0.5; hero.hearts = 4;
    hero.y = heightAt(hero.x, hero.z);
    const b = G.boss;
    b.state = 'telegraph'; b.stateT = 0.62; b.hp = 27;
    b.x = 166; b.z = -168; b.y = heightAt(b.x, b.z);
    b.yaw = Math.atan2(hero.x - b.x, hero.z - b.z);
    cam.yaw = 2.5; cam.pitch = 0.17; cam.dist = 23; cam.offsetX = 2.2;
    G.questIndex = 11; G.shards = 27; G.gold = 420;
    discover(['saffron', 'docks', 'windmills', 'bramble', 'frostmere', 'vesper', 'stones',
      'shrine', 'emberfall', 'forge', 'caldera', 'gate', 'dunes', 'cove', 'lighthouse', 'lantern']);
    let placed = 0;
    for (const e of G.enemies) {
      if (e.kind === 'imp' && placed < 4) {
        const a = 1.9 + placed * 1.35;
        e.x = hero.x + Math.sin(a) * (13 + placed * 3.5);
        e.z = hero.z + Math.cos(a) * (13 + placed * 3.5) - 7;
        e.y = heightAt(e.x, e.z);
        e.yaw = Math.atan2(hero.x - e.x, hero.z - e.z);
        placed++;
      }
    }
  } else if (name === 'voyage') {
    G.dayT = 0.72; G.time = 31;
    const boat = G.vehicles.boat;
    boat.x = 128; boat.z = 240; boat.yaw = -1.31; boat.speed = 19;
    hero.vehicle = 'boat';
    hero.x = boat.x; hero.z = boat.z; hero.yaw = boat.yaw; hero.y = 0.4; hero.speed = 19;
    cam.yaw = -1.31; cam.pitch = 0.22; cam.dist = 21; cam.offsetX = 2.6;
    G.questIndex = 5; G.shards = 11; G.gold = 210;
    discover(['saffron', 'docks', 'windmills', 'kingsgate', 'forge', 'cove', 'arch', 'shrine']);
    // Wake trail behind the boat, gulls overhead.
    for (let i = 0; i < 46; i++) {
      const back = 5 + i * 1.5;
      G.particles.push({
        x: boat.x - Math.sin(boat.yaw) * back + (rng() - 0.5) * (2 + i * 0.22),
        y: 0.35, z: boat.z - Math.cos(boat.yaw) * back + (rng() - 0.5) * (2 + i * 0.22),
        vx: 0, vy: 0, vz: 0, life: 2, col: [0.85, 0.94, 1, 0.42], size: 0.9 + i * 0.05, flat: true,
      });
    }
    G.gulls.forEach((g, i) => { g.cx = boat.x - 30 + i * 4; g.cz = boat.z - 10; g.h = 12 + (i % 5) * 2; g.r = 12 + i; });
  } else if (name === 'chart') {
    G.dayT = 0.93; G.time = 14.95;
    hero.x = 223; hero.z = 137; hero.yaw = 2.31; hero.speed = 0;
    hero.y = heightAt(hero.x, hero.z);
    cam.yaw = 2.31; cam.pitch = 0.24; cam.dist = 20; cam.offsetX = -11;
    G.questIndex = 11; G.shards = 24; G.gold = 385;
    discover(['saffron', 'docks', 'windmills', 'bramble', 'frostmere', 'falls', 'stones',
      'shrine', 'emberfall', 'forge', 'gate', 'dunes', 'cove', 'lighthouse', 'lantern',
      'gullrock', 'arch', 'kingsgate']);
    G.chartOpen = true;
    document.getElementById('chart').classList.add('show');
  }
  updateCamera(0);
  cam.x = cam.target[0] - Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  cam.z = cam.target[2] - Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  cam.y = Math.max(cam.target[1] + Math.sin(cam.pitch) * cam.dist, heightAt(cam.x, cam.z) + 1.6);
}

// ---- projection for floating labels ----
let mvp = null;
function project(x, y, z) {
  if (!mvp) return [0, 0, true];
  const w = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
  if (w <= 0.1) return [0, 0, true];
  const nx = (mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12]) / w;
  const ny = (mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13]) / w;
  return [(nx * 0.5 + 0.5) * innerWidth, (0.5 - ny * 0.5) * innerHeight, false];
}
initHud(chartBake, project);

const shotParam = new URLSearchParams(location.search).get('shot');
if (shotParam) poseShot(shotParam);
else {
  G.discovered.add('saffron');
  showToast('Port Saffron', 'Elder Maren waits by the town well. Follow the gold route.');
}

// ---- main loop ----
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.frozen) dt = 0;
  else {
    G.time += dt;
    G.dayT = (G.dayT + dt / 300) % 1; // a full day in five minutes
  }
  const light = lightAt(G.dayT);

  if (!G.frozen) {
    updateHero(dt);
    updateCombat(dt, events);
    updateQuests(dt, events);
    updateWildlife(dt);
    G.prompt = G.dialogue ? '' : (nearestInteractable()?.label ?? '');
  }
  updateParticles(dt, light);
  updateCamera(dt);
  shake = Math.max(0, shake - dt * 1.6);

  // Resize to the window (capped DPR keeps fill rate kind).
  const dpr = Math.min(devicePixelRatio || 1, 1.6);
  const w = Math.floor(innerWidth * dpr), h = Math.floor(innerHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  R.gl.viewport(0, 0, w, h);

  const cam = G.camera;
  const shakeX = shake ? (Math.random() - 0.5) * shake * 1.4 : 0;
  const shakeY = shake ? (Math.random() - 0.5) * shake * 1.4 : 0;
  const eye = [cam.x + shakeX, cam.y + shakeY, cam.z];
  const view = matLookAt(eye, cam.target ?? [G.hero.x, G.hero.y + 3.4, G.hero.z], [0, 1, 0]);
  const proj = matPerspective(cam.fov ?? 0.96, w / h, 0.3, 1600);
  mvp = matMul(proj, view);

  drawSky(R, light, sunViewPos(light, cam.yaw, cam.pitch, cam.fov ?? 0.96, w / h), w / h);
  setSceneUniforms(R, mvp, eye, light);
  drawStatic(R, terrainMesh);
  drawStatic(R, propsMesh);

  const geo = new Geo(), alpha = new Geo();
  drawLivingProps(geo, alpha, G, light);
  drawCart(geo, alpha, G.vehicles.cart, light);
  drawBoat(geo, alpha, G.vehicles.boat, light);
  G.npcs.forEach((npc, i) => {
    if (dist2d(G.hero.x, G.hero.z, npc.x, npc.z) < 200) drawNpc(geo, npc, i);
  });
  for (const deer of G.deer) {
    if (dist2d(G.hero.x, G.hero.z, deer.x, deer.z) < 190) drawDeer(geo, deer);
  }
  for (const gull of G.gulls) drawGull(geo, gull);
  drawEnemies(geo, alpha);
  drawRouteAndShards(geo, alpha);
  drawHero(geo, alpha, light);
  drawDynamic(R, geo);

  const water = buildWaterGeo(G.time, light);
  drawDynamic(R, water, true);
  drawParticles(alpha);
  drawDynamic(R, alpha, true);

  updateHud(G.frozen ? 0 : dt);
  void landmarkById;
}
requestAnimationFrame(frame);
