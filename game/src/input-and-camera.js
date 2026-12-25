// input-and-camera.js — keyboard and mouse: WASD movement relative to the
// camera, drag-orbit third-person camera with wheel zoom, sprint stamina,
// swimming, cliff blocking, and the two vehicles' driving/sailing physics.
// The camera always frames the distance ahead: landmarks pull you forward.

import { G, clamp, lerp, angleLerp, TAU } from './game-state.js';
import { heightAt } from './terrain-heightfield.js';

let callbacks = {};
export function initInput(canvas, cb) {
  callbacks = cb;
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    G.keys.add(e.code);
    cb.onAnyInput?.();
    if (e.code === 'KeyE') cb.onInteract?.();
    if (e.code === 'KeyM') cb.onToggleChart?.();
    if (e.code === 'Escape') cb.onEscape?.();
    if ((e.code === 'Space' || e.code === 'KeyJ') && !G.hero.vehicle && !G.dialogue) {
      if (G.hero.swingT < 0) { G.hero.swingT = 0; G.hero.swingHitDone = false; cb.onSwing?.(); }
    }
  });
  addEventListener('keyup', (e) => G.keys.delete(e.code));
  let dragging = false, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; lx = e.clientX; ly = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    cb.onAnyInput?.();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    G.camera.yaw -= (e.clientX - lx) * 0.0052;
    G.camera.pitch = clamp(G.camera.pitch + (e.clientY - ly) * 0.0042, -0.12, 1.15);
    lx = e.clientX; ly = e.clientY;
  });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    G.camera.dist = clamp(G.camera.dist + Math.sign(e.deltaY) * 2.2, 8, 32);
  }, { passive: false });
}

const key = (...codes) => codes.some((c) => G.keys.has(c));

// Hero locomotion: walk, sprint, swim; terrain-following with gravity on
// drops and blocking on cliffs too steep to climb.
export function updateHero(dt) {
  const hero = G.hero, cam = G.camera;
  if (hero.vehicle) { updateVehicle(dt); return; }
  let ix = 0, iz = 0;
  if (!G.dialogue && !G.chartOpen) {
    if (key('KeyW', 'ArrowUp')) iz += 1;
    if (key('KeyS', 'ArrowDown')) iz -= 1;
    if (key('KeyA', 'ArrowLeft')) ix -= 1;
    if (key('KeyD', 'ArrowRight')) ix += 1;
  }
  const moving = ix !== 0 || iz !== 0;
  const groundHere = heightAt(hero.x, hero.z);
  hero.swimming = groundHere < -1.1;
  const wantSprint = key('ShiftLeft', 'ShiftRight') && hero.stamina > 0.02 && moving && !hero.swimming;
  const targetSpeed = !moving ? 0 : hero.swimming ? 4.6 : wantSprint ? 15.5 : 9.5;
  hero.speed = lerp(hero.speed, targetSpeed, 1 - Math.pow(0.001, dt));
  if (wantSprint && hero.speed > 10) hero.stamina = clamp(hero.stamina - dt * 0.24, 0, 1);
  else hero.stamina = clamp(hero.stamina + dt * 0.16, 0, 1);

  if (moving) {
    const moveYaw = cam.yaw + Math.atan2(ix, iz);
    hero.yaw = angleLerp(hero.yaw, moveYaw, 1 - Math.pow(0.0001, dt));
    const step = hero.speed * dt;
    const nx = clamp(hero.x + Math.sin(moveYaw) * step, -318, 318);
    const nz = clamp(hero.z + Math.cos(moveYaw) * step, -318, 318);
    const ahead = heightAt(nx, nz);
    // Cliffs block; slopes slow. Water is swimmable, lava shore is not kind.
    if (ahead - groundHere < 3.4 || hero.y > ahead + 1) {
      hero.x = nx; hero.z = nz;
    } else {
      hero.speed *= 0.4;
    }
    hero.walkPhase += dt * hero.speed * 1.35;
    callbacks.onStep?.(hero);
  }
  const ground = heightAt(hero.x, hero.z);
  const floorY = hero.swimming ? -0.55 + Math.sin(G.time * 2.1) * 0.14 : ground;
  if (hero.y > floorY + 0.02) {
    hero.vy -= 34 * dt;
    hero.y = Math.max(floorY, hero.y + hero.vy * dt);
    if (hero.y <= floorY) hero.vy = 0;
  } else {
    hero.y = lerp(hero.y, floorY, 1 - Math.pow(0.000001, dt));
    hero.vy = 0;
  }
  if (hero.swingT >= 0) {
    hero.swingT += dt / 0.42;
    if (hero.swingT >= 1) hero.swingT = -1;
  }
  hero.hurtT = Math.max(0, hero.hurtT - dt);
}

// Sail-cart on the roads, tide-boat on the sea: W/S throttle, A/D steer,
// momentum, terrain and shoreline respected.
function updateVehicle(dt) {
  const hero = G.hero;
  const v = G.vehicles[hero.vehicle];
  const isBoat = hero.vehicle === 'boat';
  const throttle = (key('KeyW', 'ArrowUp') ? 1 : 0) - (key('KeyS', 'ArrowDown') ? 1 : 0);
  const steer = (key('KeyA', 'ArrowLeft') ? 1 : 0) - (key('KeyD', 'ArrowRight') ? 1 : 0);
  const maxSpeed = isBoat ? 25 : 22;
  v.speed += throttle * (isBoat ? 9 : 13) * dt;
  v.speed *= Math.pow(isBoat ? 0.55 : 0.35, dt);
  v.speed = clamp(v.speed, -6, maxSpeed);
  v.yaw += steer * dt * clamp(Math.abs(v.speed) / 9, 0, 1.15) * (v.speed < 0 ? -1 : 1) * 1.25;
  const nx = clamp(v.x + Math.sin(v.yaw) * v.speed * dt, -330, 330);
  const nz = clamp(v.z + Math.cos(v.yaw) * v.speed * dt, -330, 330);
  const ahead = heightAt(nx, nz);
  const blocked = isBoat ? ahead > 0.9 : ahead < -0.6 || ahead - heightAt(v.x, v.z) > 4.2;
  if (!blocked) { v.x = nx; v.z = nz; } else v.speed *= 0.25;
  v.wheelRot = (v.wheelRot ?? 0) + v.speed * dt * 0.7;
  hero.x = v.x; hero.z = v.z; hero.yaw = v.yaw;
  hero.y = isBoat ? 0.4 : heightAt(v.x, v.z);
  hero.speed = Math.abs(v.speed);
  hero.hurtT = Math.max(0, hero.hurtT - dt);
  if (Math.abs(v.speed) > 3) callbacks.onVehicle?.(hero.vehicle, v);
}

// Orbit camera: sits behind and above the hero, eases after turns, never
// dips under the terrain, and widens slightly at speed.
export function updateCamera(dt) {
  const hero = G.hero, cam = G.camera;
  if (!G.frozen && hero.speed > 6 && !G.keys.has('KeyA') && !G.keys.has('KeyD')) {
    // Gentle follow so the road ahead stays framed while travelling.
    cam.yaw = angleLerp(cam.yaw, hero.yaw, dt * 0.55);
  }
  // offsetX shifts the frame sideways (screenshot composition); 0 in play.
  const off = cam.offsetX ?? 0;
  const tx = hero.x + Math.cos(cam.yaw) * off, ty = hero.y + 3.4;
  const tz = hero.z - Math.sin(cam.yaw) * off;
  const cx = tx - Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  const cz = tz - Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  let cy = ty + Math.sin(cam.pitch) * cam.dist;
  cy = Math.max(cy, heightAt(cx, cz) + 1.6, 1.2);
  const k = G.frozen ? 1 : 1 - Math.pow(0.000001, dt);
  cam.x = lerp(cam.x, cx, k); cam.y = lerp(cam.y, cy, k); cam.z = lerp(cam.z, cz, k);
  cam.target = [tx, ty, tz];
  cam.fov = lerp(cam.fov ?? 0.96, 0.96 + clamp(hero.speed / 90, 0, 0.16), dt * 3);
  void TAU;
}
