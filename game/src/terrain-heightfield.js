// terrain-heightfield.js — the island itself. One analytic height function
// (lobes of land, a snow peak, a volcanic caldera with a gate notch, dunes,
// village pads, a raised causeway) drives the terrain mesh, hero physics,
// prop placement, the minimap and the chart, so map and world always agree.
// Ground colour is painted per face by biome: meadow, pine forest, snow,
// dune sea, caldera ash, crystal cove, beaches and packed-earth roads.

import { clamp, lerp, smoothstep, makeRng } from './game-state.js';
import { ROADS } from './world-atlas.js';
import { Geo, C, mixCol } from './gl-renderer.js';

const gauss = (x, z, cx, cz, r) => {
  const dx = x - cx, dz = z - cz;
  return Math.exp(-(dx * dx + dz * dz) / (r * r));
};

// Value noise, two octaves, for rolling hills and colour variation.
function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hash2(ix, iz), hash2(ix + 1, iz), sx),
    lerp(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), sx), sz);
}

// Distance to the nearest road segment; the causeway (road 4) is flagged so
// the height function can raise it above the tide.
export function roadDistance(x, z) {
  let best = 1e9, causeway = false;
  for (let r = 0; r < ROADS.length; r++) {
    const pts = ROADS[r];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d < best) { best = d; causeway = r === 4; }
    }
  }
  return { d: best, causeway };
}

// Flat pads under settlements and landmarks so houses sit level and roads
// arrive gently: [x, z, radius, target height].
const PADS = [
  [0, 120, 64, 6.5], [6, 178, 32, 2.4], [-95, 45, 48, 7.5], [-125, -105, 50, 13],
  [125, -55, 54, 7], [72, 62, 36, 6.5], [150, 185, 54, 3.4], [238, 118, 46, 5.5],
  [45, 262, 38, 4.6], [-70, 278, 32, 4.2], [150, 272, 34, 4.2], [-55, -35, 32, 8.5],
  [-35, -125, 42, 10.5], [128, -118, 38, 15], [-215, 60, 36, 8.5], [-155, -195, 20, 45],
  [35, 88, 26, 7], [195, 35, 40, 6], [60, -95, 30, 9],
];

export function heightAt(x, z) {
  // Island lobes: the highest lobe wins, sea floor at -6.
  let lobe = 0;
  lobe = Math.max(lobe, 17 * gauss(x, z, 0, -20, 260));
  lobe = Math.max(lobe, 13 * gauss(x, z, 175, 55, 155));
  lobe = Math.max(lobe, 13 * gauss(x, z, -175, -5, 155));
  lobe = Math.max(lobe, 14 * gauss(x, z, -55, -175, 175));
  lobe = Math.max(lobe, 9.5 * gauss(x, z, 35, 175, 152));
  lobe = Math.max(lobe, 12 * gauss(x, z, 45, 262, 40));    // Lantern Isle
  lobe = Math.max(lobe, 11 * gauss(x, z, -70, 278, 34));   // Gullrock Isle
  lobe = Math.max(lobe, 11 * gauss(x, z, 150, 272, 36));   // Firefly Isle
  let h = -6 + lobe;

  h += 44 * gauss(x, z, -155, -195, 88);        // Mount Vesper
  h += 7 * gauss(x, z, -175, -35, 95);          // Bramblewood hills
  h += 11 * gauss(x, z, -108, -145, 42);        // Vesper Falls cliff
  h -= 3.5 * gauss(x, z, -98, -112, 20);        // falls pool
  h += 5 * gauss(x, z, 60, -95, 34) - 6 * gauss(x, z, 60, -95, 20); // Starfall rim + bowl

  // Cinder Caldera: a rim ring with a notch at the gate (south-west),
  // and a floor blended flat for the boss arena.
  const cdx = x - 168, cdz = z + 168;
  const cd = Math.hypot(cdx, cdz);
  const gateDot = cd > 1 ? (cdx * -0.62 + cdz * 0.78) / cd : 0;
  const notch = 1 - 0.78 * Math.exp(-Math.pow((1 - gateDot) * 2.6, 2));
  h += 30 * Math.exp(-Math.pow((cd - 80) / 27, 2)) * notch;
  if (cd < 72) h = lerp(14.5, h, smoothstep(38, 72, cd));

  // Dune Sea ripples in the east.
  const duneMask = smoothstep(105, 165, x) * smoothstep(-95, -45, z) * (1 - smoothstep(120, 175, z));
  if (duneMask > 0) h += duneMask * (2.4 * Math.sin(x * 0.09 + z * 0.045) + 1.4 * Math.sin(z * 0.13 - x * 0.03));

  // Rolling hills, quieter near roads and under water.
  const road = roadDistance(x, z);
  const calm = smoothstep(2, 14, road.d);
  h += (noise2(x * 0.016, z * 0.016) - 0.5) * 5.2 * calm * smoothstep(-2, 3, h);
  h += (noise2(x * 0.055 + 40, z * 0.055) - 0.5) * 1.5 * calm * smoothstep(-2, 3, h);

  // Settlement pads.
  for (const [px, pz, pr, ph] of PADS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < pr) h = lerp(h, ph, smoothstep(pr, pr * 0.42, d) * 0.94);
  }

  // The causeway to Lantern Isle rides above the tide.
  if (road.causeway && road.d < 7 && h < 1.6) {
    h = lerp(h, 1.6, smoothstep(7, 2.5, road.d));
  }
  return h;
}

// Which biome a point belongs to — weather, region labels and colour agree.
export function biomeAt(x, z, h = heightAt(x, z)) {
  const cd = Math.hypot(x - 168, z + 168);
  if (cd < 108 && h > 4) return 'caldera';
  if (h > 25 || (h > 17 && Math.hypot(x + 155, z + 195) < 120)) return 'snow';
  if (x > 112 && z > -92 && z < 150 && h > 1.5) return 'desert';
  if (Math.hypot(x - 150, z - 185) < 62 && h > 0.5) return 'cove';
  if (z > 225 && h > 0.5) return 'isles';
  if (Math.hypot(x + 175, z + 35) < 105 && h > 2) return 'forest';
  if (h < 0.4) return 'sea';
  return 'meadow';
}

const PALETTE = {
  meadow: C(0x69b455), meadowDry: C(0x93c25e), forest: C(0x3f7d43),
  snow: C(0xf4f7fb), rock: C(0x8a7f72), sand: C(0xeed9a3),
  desert: C(0xe8b96a), desertShade: C(0xd69a4e), ash: C(0x4a4048),
  basalt: C(0x322b33), cove: C(0xd9c8e8), seabed: C(0x2e6b6e),
  road: C(0xc9a06b), isle: C(0x5fb96a),
};

export function groundColor(x, z, h, slope) {
  const n = noise2(x * 0.03 + 9, z * 0.03);
  let col;
  const biome = biomeAt(x, z, h);
  if (h < 0.2) col = mixCol(PALETTE.seabed, PALETTE.sand, smoothstep(-4.5, 0.2, h));
  else if (biome === 'caldera') {
    col = mixCol(PALETTE.basalt, PALETTE.ash, n);
    const cd = Math.hypot(x - 168, z + 168);
    if (cd < 46) col = mixCol(col, C(0x5a3226), 0.55); // scorched arena floor
  } else if (biome === 'desert') col = mixCol(PALETTE.desert, PALETTE.desertShade, n);
  else if (biome === 'cove') col = mixCol(PALETTE.cove, PALETTE.sand, n * 0.7);
  else if (biome === 'forest') col = mixCol(PALETTE.forest, PALETTE.meadow, n * 0.55);
  else if (biome === 'isles') col = mixCol(PALETTE.isle, PALETTE.meadowDry, n * 0.6);
  else col = mixCol(PALETTE.meadow, PALETTE.meadowDry, n);
  // Beach, then snow by height, then bare rock on steep faces.
  if (h >= 0.2 && h < 1.5 && biome !== 'caldera') col = mixCol(PALETTE.sand, col, smoothstep(0.7, 1.5, h));
  const snowLine = 24 + n * 5;
  if (h > snowLine && biome !== 'caldera') col = mixCol(col, PALETTE.snow, smoothstep(snowLine, snowLine + 6, h));
  if (slope > 0.62) col = mixCol(col, biome === 'caldera' ? PALETTE.basalt : PALETTE.rock, smoothstep(0.62, 1.15, slope) * 0.85);
  // Packed-earth roads drawn into the ground itself.
  const rd = roadDistance(x, z).d;
  if (rd < 4.2 && h > 0.2) col = mixCol(PALETTE.road, col, smoothstep(2.6, 4.2, rd));
  return col;
}

// The terrain mesh: a 4-unit grid, flat-shaded, one colour per face with a
// seeded jitter so meadows and dunes read as low-poly facets.
export function buildTerrainGeo() {
  const geo = new Geo();
  const rng = makeRng(20261224);
  const step = 4, ext = 332;
  const heights = new Map();
  const H = (x, z) => {
    const k = x + ',' + z;
    if (!heights.has(k)) heights.set(k, heightAt(x, z));
    return heights.get(k);
  };
  for (let x = -ext; x < ext; x += step) {
    for (let z = -ext; z < ext; z += step) {
      const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
      const pts = corners.map(([cx, cz]) => [cx, H(cx, cz), cz]);
      const hAvg = (pts[0][1] + pts[1][1] + pts[2][1] + pts[3][1]) / 4;
      const slope = Math.max(
        Math.abs(pts[1][1] - pts[0][1]), Math.abs(pts[3][1] - pts[0][1]),
        Math.abs(pts[2][1] - pts[1][1]), Math.abs(pts[2][1] - pts[3][1])) / step;
      let col = groundColor(x + step / 2, z + step / 2, hAvg, slope);
      const j = 0.94 + rng() * 0.12;
      col = [col[0] * j, col[1] * j, col[2] * j, 1];
      if ((x + z) / step % 2 === 0) { geo.tri(pts[0], pts[2], pts[1], col); geo.tri(pts[0], pts[3], pts[2], col); }
      else { geo.tri(pts[0], pts[3], pts[1], col); geo.tri(pts[1], pts[3], pts[2], col); }
    }
  }
  return geo;
}

// Bake the chart's parchment terrain once: height-shaded biome colours with
// roads inked in, sampled from the same height function the hero walks.
export function bakeChartCanvas(size = 384) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px / size - 0.5) * 680;
      const z = (py / size - 0.5) * 680;
      const h = heightAt(x, z);
      const slope = Math.abs(heightAt(x + 3, z) - h) / 3;
      let col = groundColor(x, z, h, slope);
      if (h < 0.2) col = mixCol(C(0x7fc4c9), C(0x2f7f96), smoothstep(0, -7, h));
      if (h > 24) col = mixCol(col, C(0xaecbe4), 0.85);           // chart snow stays readable
      if (biomeAt(x, z, h) === 'caldera') col = mixCol(col, C(0x8a6a58), 0.55);
      const shade = clamp(0.84 + h * 0.008, 0.82, 1.08);
      const i = (py * size + px) * 4;
      img.data[i] = clamp(col[0] * shade, 0, 1) * 255;
      img.data[i + 1] = clamp(col[1] * shade, 0, 1) * 255;
      img.data[i + 2] = clamp(col[2] * shade, 0, 1) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
