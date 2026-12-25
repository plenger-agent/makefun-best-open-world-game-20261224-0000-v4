// props-and-landmarks.js — everything built on the island: saffron-roofed
// houses with lit windows, the striped Tidewatch Lighthouse, turning
// windmills, the black Ember Spire, standing stones, gates, docks, crystal
// clusters, and thousands of scattered pines, palms, cacti and rocks.
// Static geometry is baked once; blades, beam, waterfall and lantern glow
// are drawn per frame so the world visibly lives.

import { makeRng, clamp, TAU } from './game-state.js';
import { heightAt, biomeAt, roadDistance, noise2 } from './terrain-heightfield.js';
import { Geo, C, compose, mixCol } from './gl-renderer.js';

const WOOD = C(0x8a5a33), WOOD_DARK = C(0x5f3d22), STONE = C(0x9a8f80);
const WINDOW = C(0xffd98a), DOOR = C(0x4a3220);

function house(geo, x, z, yaw, style, rng) {
  const y = heightAt(x, z);
  const w = 5 + rng() * 2.4, d = 4.6 + rng() * 2, h = 3 + rng() * 1.1;
  const wall = style === 'adobe' ? C(0xe3c493) : style === 'frost' ? C(0x7a5a40) : C(0xf3e3c2);
  const roof = style === 'adobe' ? C(0xc98d54) : style === 'frost' ? C(0xe8f0f8)
    : [C(0xd95f33), C(0xc74a2e), C(0xe07b39), C(0xb84a3a)][Math.floor(rng() * 4)];
  geo.box(compose(x, y + h / 2 - 0.3, z, yaw), w, h, d, wall);
  if (style === 'adobe') {
    geo.box(compose(x, y + h - 0.1, z, yaw), w + 0.7, 0.5, d + 0.7, roof);
    geo.sphere(compose(x, y + h + 0.1, z, yaw, 0, 0, 1, 0.55, 1), Math.min(w, d) * 0.34, C(0xd9a86a), 8, 4);
  } else {
    geo.prism(compose(x, y + h - 0.35, z, yaw), w + 1.1, 2 + rng() * 0.9, d + 1.1, roof);
  }
  // Door and glowing windows on the street face.
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  geo.box(compose(x + fx * (d / 2 + 0.06), y + 1.05, z + fz * (d / 2 + 0.06), yaw), 1, 2.1, 0.14, DOOR);
  for (const s of [-1, 1]) {
    geo.box(compose(x + fx * (d / 2 + 0.06) + rx * s * w * 0.3, y + 1.8,
      z + fz * (d / 2 + 0.06) + rz * s * w * 0.3, yaw), 0.85, 0.95, 0.14, WINDOW);
  }
  if (rng() < 0.6) geo.box(compose(x + rx * w * 0.28, y + h + 1.5, z + rz * w * 0.28, yaw), 0.7, 1.8, 0.7, STONE);
}

function pine(geo, x, z, s, snow) {
  const y = heightAt(x, z);
  geo.cyl(compose(x, y - 0.3, z), 0.32 * s, 0.22 * s, 1.8 * s, 5, WOOD_DARK);
  const green = snow ? C(0x2e5d4e) : C(0x2f6b3a);
  geo.cone(compose(x, y + 1.2 * s, z), 2.1 * s, 3.4 * s, 7, green);
  geo.cone(compose(x, y + 3.1 * s, z), 1.55 * s, 2.9 * s, 7, mixCol(green, C(0x4a8a4a), 0.4));
  geo.cone(compose(x, y + 4.9 * s, z), 1.0 * s, 2.3 * s, 7, snow ? C(0xdfeaf2) : C(0x55a04e));
}
function roundTree(geo, x, z, s, rng) {
  const y = heightAt(x, z);
  geo.cyl(compose(x, y - 0.3, z, 0, 0, (rng() - 0.5) * 0.14), 0.34 * s, 0.2 * s, 2.4 * s, 5, WOOD);
  const greens = [C(0x4da34e), C(0x63b455), C(0x3f9448), C(0x7ab648)];
  const g = greens[Math.floor(rng() * greens.length)];
  geo.sphere(compose(x, y + 3.6 * s, z), 2.15 * s, g, 8, 5);
  geo.sphere(compose(x + 1.2 * s, y + 2.9 * s, z + 0.5 * s), 1.4 * s, mixCol(g, C(0x9ccf5e), 0.35), 7, 5);
  geo.sphere(compose(x - 1.1 * s, y + 3.1 * s, z - 0.6 * s), 1.25 * s, mixCol(g, C(0x2f7d43), 0.3), 7, 5);
}
function palm(geo, x, z, s, rng) {
  const y = heightAt(x, z);
  const lean = (rng() - 0.5) * 0.5, dir = rng() * TAU;
  let px = x, py = y - 0.3, pz = z;
  for (let i = 0; i < 4; i++) {
    geo.cyl(compose(px, py, pz, 0, Math.cos(dir) * lean, Math.sin(dir) * lean), 0.3 * s, 0.24 * s, 1.7 * s, 5, C(0xa67c4e));
    px += Math.sin(dir) * lean * 1.5 * s; pz += Math.cos(dir) * lean * 1.5 * s; py += 1.55 * s;
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + rng() * 0.4;
    geo.cone(compose(px + Math.sin(a) * 1.7 * s, py + 0.5 * s, pz + Math.cos(a) * 1.7 * s,
      a, 1.25, 0, 1, 1, 0.32), 0.85 * s, 3.6 * s, 4, C(0x3fae5a));
  }
  geo.sphere(compose(px, py + 0.2, pz), 0.42 * s, C(0x8a5a33), 6, 4);
}
function crystal(geo, x, z, s, rng) {
  const y = heightAt(x, z);
  const violet = C(0x9a6ae8), pale = C(0xc4a8f5);
  for (let i = 0; i < 4; i++) {
    const a = rng() * TAU, r = rng() * 1.6 * s;
    geo.octa(compose(x + Math.sin(a) * r, y + (1 + rng()) * s, z + Math.cos(a) * r,
      rng() * TAU, (rng() - 0.5) * 0.7, (rng() - 0.5) * 0.7, 0.55, 1.9, 0.55),
      (0.8 + rng() * 0.9) * s, i % 2 ? violet : pale);
  }
}
function rock(geo, x, z, s, rng, col = STONE) {
  const y = heightAt(x, z);
  geo.octa(compose(x, y + s * 0.25, z, rng() * TAU, 0, 0, 1, 0.62, 0.85), s, col);
}

const WINDMILLS = [[-95, 45], [-108, 62], [-82, 28]];
export const LIGHTHOUSE = { x: 238, z: 118 };

export function buildStaticProps() {
  const geo = new Geo();
  const rng = makeRng(777001);
  const Y = (x, z) => heightAt(x, z);

  // ---- Port Saffron: ring of saffron-roofed houses around the well ----
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + 0.18;
    const r = 24 + (i % 3) * 11;
    const x = Math.sin(a) * r, z = 120 + Math.cos(a) * r * 0.82;
    if (roadDistance(x, z).d < 7) continue;
    house(geo, x, z, a + Math.PI, 'saffron', rng);
  }
  geo.cyl(compose(0, Y(0, 120), 120), 2.2, 2.4, 1.4, 9, STONE);            // town well
  geo.prism(compose(0, Y(0, 120) + 3.4, 120), 5.4, 1.8, 5.4, C(0xc74a2e));
  for (const sx of [-3.4, 3.4]) geo.cyl(compose(sx, Y(0, 120), 120), 0.22, 0.22, 3.6, 5, WOOD_DARK);
  for (let i = 0; i < 5; i++) {                                            // market stalls
    const a = i * 1.35 + 0.6, x = Math.sin(a) * 13, z = 120 + Math.cos(a) * 11;
    geo.box(compose(x, Y(x, z) + 1, z, a), 3.4, 1.6, 2.2, WOOD);
    geo.prism(compose(x, Y(x, z) + 2.9, z, a), 4.2, 1.3, 3.2,
      [C(0xe8b13c), C(0x3fae8a), C(0xd95f33), C(0x7a5ac8), C(0x4a90d9)][i]);
  }
  // Frostmere + Emberfall villages
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.4, x = -125 + Math.sin(a) * (15 + (i % 2) * 9), z = -105 + Math.cos(a) * 14;
    if (roadDistance(x, z).d > 6) house(geo, x, z, a + Math.PI, 'frost', rng);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, x = 125 + Math.sin(a) * (16 + (i % 3) * 7), z = -55 + Math.cos(a) * 15;
    if (roadDistance(x, z).d > 6) house(geo, x, z, a + Math.PI, 'adobe', rng);
  }
  // The Sunforge: stone hall, tall chimney, glowing forge mouth
  geo.box(compose(72, Y(72, 62) + 2.6, 62, 0.5), 11, 5.6, 8, C(0x8a7460));
  geo.prism(compose(72, Y(72, 62) + 5.3, 62, 0.5), 12.4, 3.4, 9.4, C(0x5a4632));
  geo.cyl(compose(76.5, Y(72, 62) + 4, 58.5), 1.1, 1.4, 9, 7, STONE);
  geo.box(compose(68.6, Y(72, 62) + 1.5, 65.8, 0.5), 3.2, 2.6, 0.4, C(0xff8a3c));

  // ---- Windmill Row (towers static, sails turn per frame) ----
  for (const [x, z] of WINDMILLS) {
    const y = Y(x, z);
    geo.cyl(compose(x, y - 0.4, z), 3.4, 2.5, 13, 9, C(0xf3e3c2));
    geo.cone(compose(x, y + 12.6, z), 3.6, 4.2, 9, C(0xc74a2e));
    geo.box(compose(x, y + 1.4, z + 3.2), 1.4, 2.8, 0.3, DOOR);
    geo.box(compose(x, y + 8.6, z + 2.72), 1, 1.2, 0.3, WINDOW);
  }
  // ---- Tidewatch Lighthouse: red-white stripes, gallery, lamp room ----
  {
    const { x, z } = LIGHTHOUSE, y = Y(x, z);
    for (let i = 0; i < 5; i++) {
      geo.cyl(compose(x, y + i * 5.2, z), 3.6 - i * 0.32, 3.28 - i * 0.32, 5.3, 11,
        i % 2 ? C(0xf6f1e6) : C(0xd94f3c));
    }
    geo.cyl(compose(x, y + 26, z), 3.1, 3.1, 0.7, 11, C(0x3a3f4a));
    geo.cyl(compose(x, y + 26.7, z), 1.7, 1.7, 2.6, 8, C(0xffd98a));
    geo.cone(compose(x, y + 29.3, z), 2.6, 2.8, 9, C(0x3a3f4a));
    house(geo, x - 9, z + 7, 2.4, 'saffron', rng);
  }
  // ---- Ember Spire: black glass shard over the caldera, ember cracks ----
  {
    const x = 172, z = -184, y = Y(x, z);
    geo.cyl(compose(x, y - 2, z, 0, 0.05, 0.03), 9, 0.4, 58, 7, C(0x2a2430));
    geo.cyl(compose(x - 8, y - 2, z + 5, 0, -0.16, 0.1), 4.5, 0.3, 30, 6, C(0x352c3c));
    geo.cyl(compose(x + 7.5, y - 2, z + 6, 0, 0.12, -0.14), 3.6, 0.3, 24, 6, C(0x352c3c));
    for (let i = 0; i < 14; i++) {
      const a = rng() * TAU, hh = 4 + rng() * 34, rr = 8.4 - hh * 0.135;
      geo.box(compose(x + Math.sin(a) * rr, y + hh, z + Math.cos(a) * rr, a),
        0.5, 2.6 + rng() * 3, 0.5, C(0xff7a2e));
    }
    geo.octa(compose(x, y + 59.5, z, 0, 0, 0, 0.7, 1.6, 0.7), 2.6, C(0xffb36b)); // spire heart
  }
  // Lava pools on the caldera floor
  for (const [x, z, r] of [[150, -148, 9], [186, -146, 7], [162, -128, 6], [196, -172, 8], [140, -176, 6]]) {
    geo.disc(x, Y(x, z) + 0.22, z, r, C(0xff6a22), 16);
    geo.disc(x, Y(x, z) + 0.3, z, r * 0.62, C(0xffb36b), 13);
  }
  // ---- Stones of Aurel, shrine, gates, westwatch, sunken arch ----
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, x = -35 + Math.sin(a) * 15, z = -125 + Math.cos(a) * 15;
    geo.box(compose(x, Y(x, z) + 3.4, z, a, 0, (rng() - 0.5) * 0.1), 2.2, 7.6 + rng() * 2, 1.4, C(0x8f96a0));
    if (i % 3 === 0) {
      const a2 = ((i + 1) / 9) * TAU;
      geo.box(compose(-35 + Math.sin(a + 0.35) * 15, Y(x, z) + 7.6, -125 + Math.cos(a + 0.35) * 15,
        a + Math.PI / 2), 9.6, 1.3, 1.6, C(0x7d8590));
      void a2;
    }
  }
  geo.disc(-35, Y(-35, -125) + 0.15, -125, 5, C(0xd9c8a8), 16);
  { // Moonshrine: torii-like gate, stone lantern, bell
    const x = -55, z = -35, y = Y(x, z);
    for (const s of [-3.2, 3.2]) geo.cyl(compose(x + s, y, z), 0.42, 0.42, 6.4, 7, C(0xb84a3a));
    geo.box(compose(x, y + 6.6, z), 9.4, 0.8, 1, C(0xb84a3a));
    geo.box(compose(x, y + 5.1, z), 7.4, 0.6, 0.8, C(0xa03e30));
    geo.box(compose(x, y + 1, z - 4.5), 2.4, 2, 2.4, STONE);
    geo.cone(compose(x, y + 2, z - 4.5), 2.2, 1.6, 4, C(0x6a7a72));
  }
  const gate = (x, z, yaw, colA, colB) => {
    const y = Y(x, z), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    for (const s of [-6.5, 6.5]) {
      geo.cyl(compose(x + rx * s, y - 0.4, z + rz * s), 2.9, 2.4, 12.5, 8, colA);
      geo.cone(compose(x + rx * s, y + 12.1, z + rz * s), 3.5, 4.4, 8, colB);
      geo.box(compose(x + rx * s, y + 8.4, z + rz * s, yaw), 1, 1.4, 5.2, WINDOW);
    }
    geo.box(compose(x, y + 10.6, z, yaw), 16.5, 1.7, 2.6, colA);
    geo.box(compose(x, y + 12.2, z, yaw), 17.5, 0.8, 3.4, colB);
  };
  gate(35, 88, 0.72, STONE, C(0xc74a2e));          // King's Gate
  gate(128, -118, -0.5, C(0x4a4048), C(0x2a2430)); // Caldera Gate
  { // Westwatch Tower
    const x = -215, z = 60, y = Y(x, z);
    geo.cyl(compose(x, y - 0.4, z), 4.2, 3.4, 17, 9, STONE);
    geo.cyl(compose(x, y + 16.6, z), 4.6, 4.6, 1.1, 9, C(0x7d7264));
    geo.cone(compose(x, y + 17.7, z), 4.4, 5, 9, C(0x3f6b8a));
    geo.box(compose(x, y + 13.5, z + 3.55), 1.2, 1.6, 0.3, WINDOW);
  }
  { // The Sunken Arch, standing in the shallows
    const x = 95, z = 215;
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      geo.box(compose(x + Math.cos(a) * 13, -1.5 + Math.sin(a) * 15, z, 0, 0, a - Math.PI / 2),
        3.4, 5.2, 3.4, C(0xa89a84));
    }
  }
  // Vesper Falls cliff rocks + summit shrine
  for (let i = 0; i < 9; i++) rock(geo, -108 + (rng() - 0.5) * 26, -142 + (rng() - 0.5) * 20, 3 + rng() * 4, rng, C(0x7d8590));
  {
    const x = -155, z = -195, y = Y(x, z);
    for (const s of [-2.6, 2.6]) geo.cyl(compose(x + s, y, z), 0.36, 0.36, 5.4, 6, C(0xb84a3a));
    geo.box(compose(x, y + 5.6, z), 7.6, 0.7, 0.9, C(0xb84a3a));
    geo.octa(compose(x, y + 2.2, z - 3, 0, 0, 0, 0.6, 1.5, 0.6), 1.5, C(0xbfe3f2));
  }
  // Docks: piers, posts, crates, barrels, moored rowboats
  for (const px of [-2, 10]) {
    geo.box(compose(px, 1.1, 190), 4.4, 0.5, 30, WOOD);
    for (let i = 0; i < 6; i++) for (const s of [-1.9, 1.9]) {
      geo.cyl(compose(px + s, -1.6, 178 + i * 5.4), 0.3, 0.3, 3.4, 5, WOOD_DARK);
    }
  }
  for (let i = 0; i < 14; i++) {
    const x = -8 + rng() * 26, z = 168 + rng() * 16;
    if (rng() < 0.5) geo.box(compose(x, Y(x, z) + 0.8, z, rng() * TAU), 1.6, 1.6, 1.6, WOOD);
    else geo.cyl(compose(x, Y(x, z), z), 0.75, 0.75, 1.5, 7, C(0xa67c4e));
  }
  // Lantern Isle + Firefly Isle lantern posts; Gullrock statue
  for (const [cx, cz, n] of [[45, 262, 16], [150, 272, 12], [0, 120, 10], [6, 178, 5]]) {
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, r = 6 + rng() * 20;
      const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      if (Y(x, z) < 0.6 || roadDistance(x, z).d < 2.6) continue;
      geo.cyl(compose(x, Y(x, z), z), 0.14, 0.14, 3.1, 5, WOOD_DARK);
      geo.box(compose(x, Y(x, z) + 3.35, z, rng() * TAU), 0.85, 1.05, 0.85,
        [C(0xffb36b), C(0xff8a6b), C(0xffd98a)][i % 3]);
    }
  }
  {
    const x = -70, z = 278, y = Y(x, z);
    geo.box(compose(x, y + 2.2, z), 3.4, 4.4, 3.4, STONE);
    geo.sphere(compose(x, y + 6.4, z), 2.1, C(0xb8b0a0), 8, 5);
    geo.cone(compose(x, y + 6.1, z + 2.6, 0, Math.PI / 2), 0.55, 2.6, 5, C(0xe8b13c));
    for (const s of [-1, 1]) geo.box(compose(x + s * 3.4, y + 5.4, z, 0, 0, s * 0.5), 4.6, 0.5, 2.2, C(0xb8b0a0));
  }
  // Fences along the town green and windmill lane
  for (let i = 0; i < 26; i++) {
    const x = -18 + i * 1.5, z = 104 + Math.sin(i * 0.7) * 1.2;
    geo.box(compose(x, Y(x, z) + 0.55, z), 0.22, 1.1, 0.22, WOOD);
    if (i < 25) geo.box(compose(x + 0.75, Y(x, z) + 0.8, z), 1.55, 0.16, 0.14, WOOD);
  }

  // ---- Scatter: forests, meadows, dunes, cove, caldera ----
  let placed = 0, guard = 0;
  while (placed < 1500 && guard++ < 9000) {
    const x = (rng() - 0.5) * 630, z = (rng() - 0.5) * 630;
    const h = Y(x, z);
    if (h < 0.9) continue;
    const slope = Math.abs(Y(x + 3, z) - h) + Math.abs(Y(x, z + 3) - h);
    if (slope > 3.4) continue;
    if (roadDistance(x, z).d < 5.2) continue;
    const biome = biomeAt(x, z, h);
    const density = { forest: 0.92, meadow: 0.34, isles: 0.5, snow: 0.3, desert: 0.16, cove: 0.4, caldera: 0.1 }[biome] ?? 0.2;
    if (rng() > density) continue;
    placed++;
    const s = 0.8 + rng() * 0.75;
    if (biome === 'forest' || biome === 'snow') pine(geo, x, z, s, biome === 'snow' || h > 19);
    else if (biome === 'desert') {
      if (rng() < 0.45) palm(geo, x, z, s, rng);
      else { // cactus
        geo.cyl(compose(x, h, z), 0.55 * s, 0.5 * s, 3.4 * s, 7, C(0x3f8a4e));
        geo.cyl(compose(x + 0.95 * s, h + 1.5 * s, z), 0.34 * s, 0.32 * s, 1.7 * s, 6, C(0x3f8a4e));
        geo.box(compose(x + 0.5 * s, h + 1.6 * s, z), 1.1 * s, 0.5 * s, 0.6 * s, C(0x3f8a4e));
      }
    } else if (biome === 'cove') { if (rng() < 0.55) crystal(geo, x, z, s, rng); else palm(geo, x, z, s, rng); }
    else if (biome === 'caldera') {
      if (rng() < 0.5) rock(geo, x, z, 1 + rng() * 2.2, rng, C(0x3a323c));
      else { // charred dead tree
        geo.cyl(compose(x, h, z, 0, 0, (rng() - 0.5) * 0.3), 0.3, 0.12, 3.6, 5, C(0x2a2226));
        geo.cyl(compose(x + 0.8, h + 2.4, z, 0, 0, 0.9), 0.14, 0.05, 2.2, 4, C(0x2a2226));
      }
    } else if (biome === 'isles') { if (rng() < 0.6) palm(geo, x, z, s, rng); else roundTree(geo, x, z, s, rng); }
    else if (rng() < 0.78) roundTree(geo, x, z, s, rng);
    else rock(geo, x, z, 0.9 + rng() * 1.8, rng);
  }
  // Crystal clusters at the cove, Starfall Crater and caldera rim
  for (let i = 0; i < 26; i++) {
    const a = rng() * TAU, r = 8 + rng() * 34;
    crystal(geo, 150 + Math.sin(a) * r, 185 + Math.cos(a) * r * 0.8, 0.9 + rng(), rng);
  }
  for (let i = 0; i < 14; i++) {
    const a = rng() * TAU, r = rng() * 20;
    crystal(geo, 60 + Math.sin(a) * r, -95 + Math.cos(a) * r, 0.7 + rng() * 0.8, rng);
  }
  // Grass tufts and wildflowers for meadow texture
  for (let i = 0; i < 650; i++) {
    const x = (rng() - 0.5) * 560, z = (rng() - 0.5) * 560, h = Y(x, z);
    if (h < 1 || h > 20 || roadDistance(x, z).d < 3) continue;
    const biome = biomeAt(x, z, h);
    if (biome !== 'meadow' && biome !== 'isles' && biome !== 'forest') continue;
    geo.cone(compose(x, h, z), 0.55, 0.95, 4, rng() < 0.16
      ? [C(0xf2e38a), C(0xf2a8c4), C(0xffffff)][i % 3] : C(0x57a34b));
  }
  // Shore rocks
  for (let i = 0; i < 130; i++) {
    const a = rng() * TAU, r = 150 + rng() * 170;
    const x = Math.sin(a) * r, z = -10 + Math.cos(a) * r;
    const h = Y(x, z);
    if (h > -1.6 && h < 1.6) rock(geo, x, z, 1 + rng() * 2.6, rng, C(0x8f96a0));
  }
  void noise2; void clamp;
  return geo;
}

// Per-frame living props: turning windmill sails, the lighthouse beam,
// Vesper Falls, lava shimmer and lantern glow pools.
export function drawLivingProps(geo, alpha, G, light) {
  const t = G.time;
  for (let i = 0; i < WINDMILLS.length; i++) {
    const [x, z] = WINDMILLS[i], y = heightAt(x, z);
    const hubY = y + 11.6, hubZ = z + 3.1;
    const spin = t * 0.55 + i * 1.7;
    for (let b = 0; b < 4; b++) {
      const a = spin + b * Math.PI / 2;
      const tipX = x + Math.cos(a) * 7.6, tipY = hubY + Math.sin(a) * 7.6;
      geo.box(compose((x + tipX) / 2, (hubY + tipY) / 2, hubZ, 0, 0, a + Math.PI / 2),
        1.7, 7.8, 0.16, C(0xf6ead2));
      geo.box(compose((x + tipX) / 2, (hubY + tipY) / 2, hubZ - 0.14, 0, 0, a + Math.PI / 2),
        0.34, 7.8, 0.2, WOOD_DARK);
    }
    geo.sphere(compose(x, hubY, hubZ + 0.3), 0.75, WOOD_DARK, 7, 5);
  }
  // Lighthouse beam: two translucent cones sweeping the sea, strongest at night.
  {
    const { x, z } = LIGHTHOUSE, y = heightAt(x, z) + 27.9;
    const beamA = t * 0.32;
    const strength = 0.10 + light.night * 0.30 + (light.sunElev < 0.22 ? 0.10 : 0);
    for (const flip of [0, Math.PI]) {
      const a = beamA + flip;
      const dx = Math.sin(a), dz = Math.cos(a);
      const ex = x + dx * 150, ez = z + dz * 150, ey = y - 13;
      const r = 11;
      const px = Math.cos(a), pz = -Math.sin(a);
      const col = [1, 0.9, 0.62, strength];
      alpha.tri([x, y, z], [ex + px * r, ey, ez + pz * r], [ex - px * r, ey, ez - pz * r], col);
      alpha.tri([x, y, z], [ex, ey + r * 0.8, ez], [ex + px * r, ey, ez + pz * r], col);
      alpha.tri([x, y, z], [ex - px * r, ey, ez - pz * r], [ex, ey + r * 0.8, ez], col);
    }
    alpha.sphere(compose(x, y, z), 2.6, [1, 0.88, 0.6, 0.35 + light.night * 0.4], 8, 5);
  }
  // Vesper Falls: a falling sheet with a mist pool.
  {
    const x = -103, z = -128, top = heightAt(-108, -140) + 4;
    for (let i = 0; i < 5; i++) {
      const off = (i - 2) * 1.7;
      const shade = 0.75 + 0.25 * Math.sin(t * 6 + i * 2.1);
      alpha.box(compose(x + off, top - 8, z + Math.abs(off) * 0.4, 0.3),
        1.5, 17, 0.5, [0.72 * shade, 0.88 * shade, 0.97, 0.55]);
    }
    alpha.disc(x, heightAt(x, z + 6) + 0.5, z + 6, 8, [0.85, 0.93, 0.97, 0.4], 14);
  }
  // Lava shimmer + forge smoke
  for (const [x, z, r] of [[150, -148, 9], [186, -146, 7], [162, -128, 6]]) {
    const pulse = 0.16 + 0.1 * Math.sin(t * 2.4 + x);
    alpha.disc(x, heightAt(x, z) + 0.45, z, r * 1.25, [1, 0.45, 0.16, pulse], 16);
  }
  for (let i = 0; i < 6; i++) {
    const ph = (t * 0.14 + i / 6) % 1;
    alpha.sphere(compose(76.5 + ph * 5, heightAt(72, 62) + 13.5 + ph * 9, 58.5 - ph * 2),
      1 + ph * 2.4, [0.92, 0.92, 0.94, 0.34 * (1 - ph)], 7, 5);
  }
}
