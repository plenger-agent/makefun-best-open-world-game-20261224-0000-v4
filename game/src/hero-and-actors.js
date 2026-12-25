// hero-and-actors.js — the people and creatures of the archipelago, modelled
// from the same primitives as the props: the Tidewarden hero (crimson cloak,
// teal tunic, sword and lantern), twelve villagers in coloured robes, deer
// in the Bramblewood, gulls over the docks, and the two vehicles — a
// sail-cart for the roads and a tide-boat for the sea.

import { G, TAU } from './game-state.js';
import { heightAt } from './terrain-heightfield.js';
import { C, compose, matMul } from './gl-renderer.js';

const SKIN = C(0xf0c09a), HAIR = C(0x4a3220);
export const hsl = (h, s, l) => {
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4), 1];
};
// A limb hanging from a pivot: parent * translate(pivot) * rotate * drop.
const limb = (parent, x, y, z, pitch, roll = 0, drop = 0) =>
  matMul(parent, matMul(compose(x, y, z, 0, pitch, roll), compose(0, -drop, 0)));

// The hero, ~3.4 units tall so she reads at screenshot distance: swinging
// legs and arms, fluttering cloak, sword arm that follows the swing arc,
// lantern swinging in the off hand with a pool of warm light.
export function drawHero(geo, alpha, light) {
  const h = G.hero, t = G.time;
  if (h.vehicle) return; // seated inside the vehicle model instead
  const bob = Math.abs(Math.sin(h.walkPhase)) * 0.16 * Math.min(1, h.speed / 6);
  const base = compose(h.x, h.y + bob, h.z, h.yaw);
  const swing = Math.sin(h.walkPhase) * 0.75 * Math.min(1, h.speed / 7);
  const hurt = h.hurtT > 0 ? 0.5 : 0;
  const tunic = hurt ? C(0xe86a5a) : C(0x1f7a72);
  const cloak = C(0xb83a3a);

  for (const s of [-1, 1]) { // legs + boots
    const leg = limb(base, s * 0.34, 1.62, 0, swing * s, 0, 0.72);
    geo.box(leg, 0.52, 1.5, 0.58, C(0x5a4632));
    geo.box(matMul(leg, compose(0, -0.82, 0.14)), 0.56, 0.34, 0.92, C(0x3a2a1c));
  }
  geo.box(matMul(base, compose(0, 2.25, 0)), 1.35, 1.5, 0.85, tunic);            // torso
  geo.box(matMul(base, compose(0, 1.62, 0)), 1.42, 0.34, 0.92, C(0x8a5a33));     // belt
  geo.box(matMul(base, compose(0, 2.62, 0.46)), 0.9, 0.85, 0.12, C(0xe8b13c));   // chest emblem
  const flutter = Math.sin(t * 3.1) * 0.08 + Math.min(0.5, h.speed * 0.035);
  geo.box(matMul(base, compose(0, 2.15, -0.62, 0, 0.34 + flutter)), 1.5, 2.5, 0.18, cloak);
  geo.box(matMul(base, compose(0, 3.28, -0.3, 0, 0.5)), 1.15, 0.7, 0.5, cloak); // hood drape
  geo.sphere(matMul(base, compose(0, 3.42, 0.05)), 0.62, SKIN, 9, 6);            // head
  geo.sphere(matMul(base, compose(0, 3.62, -0.14, 0, 0, 0, 1, 0.82, 1)), 0.66, HAIR, 9, 5);
  geo.box(matMul(base, compose(0, 3.05, 0.1)), 1.05, 0.4, 0.95, C(0xe8b13c));    // scarf

  // Sword arm (local -x): idle sway, or the big overhead swing arc.
  let armPitch = -swing * 0.8, armRoll = 0.18;
  if (h.swingT >= 0) {
    const p = h.swingT;
    armPitch = p < 0.3 ? -0.4 - (p / 0.3) * 2.1 : -2.5 + ((p - 0.3) / 0.7) * 3.4;
    armRoll = 0.18 + Math.sin(p * Math.PI) * 0.5;
  }
  const swordArm = limb(base, -0.85, 2.82, 0, armPitch, -armRoll, 0.62);
  geo.box(swordArm, 0.44, 1.35, 0.48, tunic);
  geo.sphere(matMul(swordArm, compose(0, -0.78, 0)), 0.3, SKIN, 7, 5);
  const sword = matMul(swordArm, compose(0, -0.85, 0.1, 0, -1.35));
  geo.box(matMul(sword, compose(0, -0.25, 0)), 0.16, 0.6, 0.16, C(0x3a2a1c));    // grip
  geo.box(matMul(sword, compose(0, 0.12, 0)), 0.85, 0.16, 0.24, C(0xe8b13c));    // guard
  geo.box(matMul(sword, compose(0, 1.55, 0)), 0.3, 2.7, 0.09, C(0xdfe9f2));      // blade
  geo.cone(matMul(sword, compose(0, 2.9, 0, 0, 0, 0, 1, 1, 0.3)), 0.17, 0.55, 4, C(0xdfe9f2));

  // Lantern arm: raised a little, lantern swinging with the stride.
  const lampArm = limb(base, 0.85, 2.82, 0, swing * 0.8 - 0.35, 0.3, 0.62);
  geo.box(lampArm, 0.44, 1.35, 0.48, tunic);
  const lampSwing = Math.sin(t * 2.2) * 0.16;
  const lamp = matMul(lampArm, compose(0, -0.95, 0.15, 0, lampSwing));
  geo.box(matMul(lamp, compose(0, -0.42, 0)), 0.62, 0.85, 0.62, C(0x3a3f4a));
  geo.box(matMul(lamp, compose(0, -0.42, 0)), 0.44, 0.62, 0.44, C(0xffc95e));
  geo.cone(matMul(lamp, compose(0, 0.02, 0)), 0.5, 0.4, 4, C(0x3a3f4a));
  const glow = 0.25 + light.night * 0.55;
  alpha.sphere(matMul(lamp, compose(0, -0.42, 0)), 1.3, [1, 0.78, 0.42, glow * 0.42], 8, 5);
  alpha.disc(h.x, h.y + 0.14, h.z, 4.2, [1, 0.8, 0.45, glow * 0.22], 18);

  // Sword arc flash while swinging.
  if (h.swingT >= 0.22 && h.swingT < 0.85) {
    const p = (h.swingT - 0.22) / 0.63;
    const a0 = h.yaw - 1.5 + p * 2.6;
    for (let i = 0; i < 7; i++) {
      const a = a0 - i * 0.16;
      const fade = (1 - i / 7) * (1 - p * 0.5);
      alpha.quad(
        [h.x + Math.sin(a) * 1.2, h.y + 1.1, h.z + Math.cos(a) * 1.2],
        [h.x + Math.sin(a) * 4.4, h.y + 2.6, h.z + Math.cos(a) * 4.4],
        [h.x + Math.sin(a - 0.16) * 4.4, h.y + 2.6, h.z + Math.cos(a - 0.16) * 4.4],
        [h.x + Math.sin(a - 0.16) * 1.2, h.y + 1.1, h.z + Math.cos(a - 0.16) * 1.2],
        [0.85, 0.94, 1, fade * 0.5]);
    }
  }
}

// A villager: coloured robe, head, hat or hood by index, gentle idle bob,
// a small lantern or basket prop. Faces the hero when she is near.
export function drawNpc(geo, npc, index) {
  const t = G.time;
  const bob = Math.sin(t * 1.7 + index * 2.3) * 0.05;
  const base = compose(npc.x, npc.y + bob, npc.z, npc.yaw);
  const robe = hsl(npc.hue, 0.5, 0.42);
  geo.cyl(matMul(base, compose(0, 0, 0)), 0.95, 0.62, 2.1, 8, robe);
  geo.box(matMul(base, compose(0, 2.35, 0)), 1.15, 0.85, 0.75, robe);
  geo.sphere(matMul(base, compose(0, 3.15, 0)), 0.55, SKIN, 8, 6);
  if (index % 3 === 0) geo.cone(matMul(base, compose(0, 3.45, 0)), 0.95, 1.1, 8, hsl(npc.hue, 0.45, 0.3));
  else if (index % 3 === 1) geo.cyl(matMul(base, compose(0, 3.5, 0)), 0.85, 0.85, 0.16, 9, C(0xe3c493));
  else geo.sphere(matMul(base, compose(0, 3.34, -0.1, 0, 0, 0, 1, 0.8, 1)), 0.58, HAIR, 8, 5);
  for (const s of [-1, 1]) {
    geo.box(limb(base, s * 0.72, 2.6, 0, Math.sin(t * 1.7 + index) * 0.12, s * 0.22, 0.55),
      0.38, 1.2, 0.42, robe);
  }
  if (index % 4 === 1) geo.box(matMul(base, compose(0.95, 1.15, 0.3)), 0.7, 0.55, 0.7, C(0xa67c4e));
}

// Bramblewood deer: trot cycle, antlers, white tail flag. They flee the hero.
export function drawDeer(geo, deer) {
  const base = compose(deer.x, deer.y, deer.z, deer.yaw);
  const trot = Math.sin(deer.phase) * Math.min(1, deer.speed / 5);
  geo.box(matMul(base, compose(0, 1.85, 0)), 1.05, 1.15, 2.5, C(0xa5713f));
  geo.box(matMul(base, compose(0, 2.0, -1.35, 0, 0.5)), 0.5, 0.9, 0.3, C(0xf3e3c2));
  geo.box(matMul(base, compose(0, 2.75, 1.45, 0, -0.55)), 0.55, 1.5, 0.6, C(0xa5713f));
  geo.box(matMul(base, compose(0, 3.55, 2.0)), 0.62, 0.7, 1.05, C(0xb57f49));
  geo.cone(matMul(base, compose(0, 3.5, 2.75, 0, Math.PI / 2)), 0.2, 0.6, 5, C(0x3a2a1c));
  for (const s of [-1, 1]) {
    geo.cyl(matMul(base, compose(s * 0.34, 3.95, 1.8, 0, -0.4, s * 0.55)), 0.07, 0.03, 1.25, 4, C(0xe3d3ae));
    geo.cyl(matMul(base, compose(s * 0.62, 4.45, 1.62, 0, -0.2, s * 1.0)), 0.05, 0.02, 0.8, 4, C(0xe3d3ae));
    for (const f of [-1, 1]) {
      const leg = limb(base, s * 0.38, 1.45, f * 0.95, trot * s * f, 0, 0.68);
      geo.box(leg, 0.3, 1.45, 0.34, C(0x96683a));
    }
  }
}

// Gulls circling the docks and isles, wings beating.
export function drawGull(geo, gull) {
  const base = compose(gull.x, gull.y, gull.z, gull.yaw, 0, Math.sin(G.time * 0.9 + gull.seed) * 0.25);
  geo.sphere(matMul(base, compose(0, 0, 0, 0, 0, 0, 0.8, 0.7, 1.5)), 0.62, C(0xf6f4ee), 8, 5);
  geo.sphere(matMul(base, compose(0, 0.22, 0.95)), 0.36, C(0xffffff), 7, 5);
  geo.cone(matMul(base, compose(0, 0.16, 1.45, 0, Math.PI / 2)), 0.13, 0.62, 5, C(0xe8a13c));
  const flap = Math.sin(G.time * 7 + gull.seed * 9) * 0.75;
  for (const s of [-1, 1]) {
    geo.box(matMul(base, compose(s * 1.55, 0.28, -0.1, 0, 0, s * flap)), 2.9, 0.1, 0.95, C(0xe8e4da));
  }
  geo.box(matMul(base, compose(0, 0.08, -1.15)), 0.8, 0.1, 0.7, C(0xd8d2c4));
}

// The sail-cart: wooden bed, two big spoked wheels, a striped sail that
// catches the road wind, crates and a lantern. Hero rides standing at the mast.
export function drawCart(geo, alpha, cart, light) {
  const y = heightAt(cart.x, cart.z);
  const base = compose(cart.x, y, cart.z, cart.yaw);
  geo.box(matMul(base, compose(0, 1.55, 0)), 3.4, 0.5, 5.2, C(0x8a5a33));
  geo.box(matMul(base, compose(0, 2.05, -2.35)), 3.4, 1.1, 0.35, C(0x7a4e2a));
  for (const s of [-1, 1]) geo.box(matMul(base, compose(s * 1.6, 2.05, 0)), 0.32, 1.1, 5.2, C(0x7a4e2a));
  for (const s of [-1, 1]) { // spoked wheels
    const wheel = matMul(base, compose(s * 1.95, 1.45, -0.4, 0, 0, Math.PI / 2));
    geo.cyl(wheel, 1.45, 1.45, 0.3, 12, C(0x5f3d22));
    geo.cyl(matMul(wheel, compose(0, 0.18, 0)), 0.42, 0.42, 0.2, 8, C(0xe8b13c));
    for (let i = 0; i < 4; i++) {
      geo.box(matMul(wheel, compose(0, 0.2, 0, 0, 0, cart.wheelRot + i * Math.PI / 4)),
        0.24, 2.7, 0.24, C(0xa67c4e));
    }
  }
  geo.cyl(matMul(base, compose(0, 1.8, 0.9)), 0.18, 0.14, 6.4, 6, C(0x5f3d22)); // mast
  const billow = Math.sin(G.time * 2.4) * 0.14 + Math.min(0.4, Math.abs(cart.speed) * 0.02);
  drawSail(geo, base, 0.9, billow, C(0xfdf3da));
  drawSail(geo, base, 0.9, billow, C(0x1f7a72), 5.6, 2.5, 1.4); // teal stripe
  geo.box(matMul(base, compose(-1, 2.3, -1.7)), 1.3, 1.3, 1.3, C(0xa67c4e));
  geo.cyl(matMul(base, compose(1.05, 1.8, -1.8)), 0.55, 0.55, 1.2, 7, C(0x8a5a33));
  if (G.hero.vehicle === 'cart') drawRider(geo, matMul(base, compose(0, 1.8, -0.9)));
  lampGlow(geo, alpha, matMul(base, compose(1.7, 3.4, 2.4)), light);
}

// The tide-boat: curved hull, tall sail with a saffron stripe, stern lantern.
export function drawBoat(geo, alpha, boat, light) {
  const bob = Math.sin(G.time * 1.3 + boat.x * 0.05) * 0.16;
  const base = compose(boat.x, 0.25 + bob, boat.z, boat.yaw,
    Math.sin(G.time * 0.9) * 0.02, Math.sin(G.time * 1.1 + 2) * 0.035);
  geo.box(matMul(base, compose(0, 0.75, 0)), 3.6, 1.5, 8.6, C(0x7a4e2a));
  geo.box(matMul(base, compose(0, 1.35, 4.6, 0, -0.5)), 2.7, 1.3, 2.6, C(0x8a5a33)); // bow rise
  geo.cone(matMul(base, compose(0, 1.5, 6.1, 0, Math.PI / 2.4, 0, 1, 1, 0.7)), 1.25, 2.8, 6, C(0x8a5a33));
  geo.box(matMul(base, compose(0, 1.55, 0)), 3.9, 0.35, 9, C(0xa67c4e));               // gunwale
  geo.box(matMul(base, compose(0, 1.3, -3.4)), 3.2, 1.5, 1.6, C(0x6a4526));            // stern cabin
  geo.cyl(matMul(base, compose(0, 1.4, 0.8)), 0.2, 0.15, 9.2, 6, C(0x5f3d22));        // mast
  geo.cyl(matMul(base, compose(0, 8.9, 0.8, 0, 0, Math.PI / 2)), 0.12, 0.12, 5.6, 5, C(0x5f3d22));
  const billow = 0.5 + Math.min(0.7, Math.abs(boat.speed) * 0.05);
  drawSail(geo, base, 0.8, billow, C(0xfdf3da), 8.7, 3.4);
  drawSail(geo, base, 0.8, billow, C(0xd95f33), 5.4, 3.4, 1.5);               // saffron stripe
  geo.box(matMul(base, compose(0, 10.9, 0.8, 0, 0, Math.sin(G.time * 5) * 0.2)), 0.14, 0.85, 2.1, C(0xb83a3a));
  if (G.hero.vehicle === 'boat') drawRider(geo, matMul(base, compose(0, 1.7, -2.2)));
  lampGlow(geo, alpha, matMul(base, compose(0, 3.6, -4.2)), light);
}

// A billowing rectangular sail hanging from a yard at height `top`, drawn
// both faces so it catches light from ahead and astern alike.
function drawSail(geo, base, mastZ, billow, col, top = 7.6, halfW = 2.5, drop = 4.6) {
  const P = (x, y, z) => {
    const m = matMul(base, compose(x, y, z));
    return [m[12], m[13], m[14]];
  };
  const a = P(-halfW, top, mastZ - 0.15), b = P(halfW, top, mastZ - 0.15);
  const c = P(halfW * 0.92, top - drop, mastZ - 0.15 - billow);
  const d = P(-halfW * 0.92, top - drop, mastZ - 0.15 - billow);
  geo.quad(a, b, c, d, col);
  geo.quad(d, c, b, a, col);
}
function lampGlow(geo, alpha, m, light) {
  geo.box(m, 0.55, 0.75, 0.55, C(0xffc95e));
  const glow = 0.2 + light.night * 0.5;
  alpha.sphere(m, 1.6, [1, 0.78, 0.42, glow * 0.45], 8, 5);
}
// The hero standing at the helm, cloak streaming.
function drawRider(geo, base) {
  geo.box(matMul(base, compose(0, 1.55, 0)), 1.3, 1.5, 0.82, C(0x1f7a72));
  geo.box(matMul(base, compose(0, 1.35, -0.62, 0, 0.55 + Math.sin(G.time * 3) * 0.1)), 1.45, 2.3, 0.18, C(0xb83a3a));
  geo.sphere(matMul(base, compose(0, 2.72, 0.05)), 0.6, SKIN, 9, 6);
  geo.sphere(matMul(base, compose(0, 2.92, -0.14, 0, 0, 0, 1, 0.82, 1)), 0.64, HAIR, 9, 5);
  geo.box(matMul(base, compose(0, 2.35, 0.1)), 1.05, 0.4, 0.95, C(0xe8b13c));
  for (const s of [-1, 1]) geo.box(matMul(base, compose(s * 0.34, 0.42, 0)), 0.52, 0.95, 0.58, C(0x5a4632));
}
export { TAU };
