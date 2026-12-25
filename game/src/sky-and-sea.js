// sky-and-sea.js — the day/night cycle and the water around the island.
// Palette keyframes carry the mood (dawn gold, noon blue, dusk ember, night
// indigo with stars and a moon); the sun swings east to west and every
// system — fog, ambient, lantern glow, lighthouse beam — reads the same
// light record so the whole world changes hour together.

import { clamp, lerp, smoothstep, TAU } from './game-state.js';
import { Geo, C, mixCol } from './gl-renderer.js';

// [dayT, skyTop, skyHorizon, sunColour, ambient, fogColour, night]
const KEYS = [
  [0.00, 0x0b1230, 0x1d2a52, 0x8fa8d8, 0x33406e, 0x16203f, 1],
  [0.20, 0x1c2a55, 0x4a4a72, 0xb08a9a, 0x3d4470, 0x2c3358, 0.85],
  [0.27, 0x5a7fc4, 0xffb36b, 0xffc98a, 0xb09a8a, 0xe8b48c, 0.08], // dawn gold
  [0.38, 0x4a90d9, 0xbfe3f2, 0xfff2d8, 0x9db8c8, 0xc4e2ee, 0],
  [0.50, 0x3d8fe0, 0xcfeef7, 0xffffff, 0xaec6d4, 0xd2ecf4, 0],    // noon
  [0.64, 0x4a84cc, 0xf2d9a8, 0xffe8bc, 0xa8a894, 0xe4d8b4, 0],
  [0.73, 0x54427e, 0xff8a52, 0xffab66, 0xb08a84, 0xd98a6a, 0.12], // dusk ember
  [0.80, 0x1a2450, 0x5a4468, 0x9a8ac0, 0x40466e, 0x2e3054, 0.8],
  [1.00, 0x0b1230, 0x1d2a52, 0x8fa8d8, 0x33406e, 0x16203f, 1],
];

function keyLerp(dayT) {
  let a = KEYS[KEYS.length - 1], b = KEYS[0];
  for (let i = 0; i < KEYS.length - 1; i++) {
    if (dayT >= KEYS[i][0] && dayT <= KEYS[i + 1][0]) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  }
  const t = clamp((dayT - a[0]) / Math.max(0.0001, b[0] - a[0]), 0, 1);
  const col = (i) => mixCol(C(a[i]), C(b[i]), t).slice(0, 3);
  return {
    skyTop: col(1), skyHorizon: col(2), sunGlow: col(3),
    ambientRaw: col(4), fogCol: col(5), night: lerp(a[6], b[6], t),
  };
}

// The light record for an hour: sun direction/colour for shading, ambient,
// fog, sky gradient and how deep the night is (stars, lanterns, beam).
export function lightAt(dayT) {
  const k = keyLerp(dayT);
  const theta = (dayT - 0.25) * TAU;               // dawn east → noon south → dusk west
  const elev = Math.sin((dayT - 0.25) / 0.5 * Math.PI);
  let sunDir, sunCol, ambient;
  if (elev > -0.06) {
    const e = Math.max(elev, 0.045);
    sunDir = norm([Math.cos(theta), e * 1.15, Math.sin(theta) * 0.62]);
    const strength = 0.35 + 0.75 * smoothstep(0, 0.55, elev);
    sunCol = k.sunGlow.map((v) => v * strength);
    ambient = k.ambientRaw.map((v) => v * 0.62);
  } else {
    // Moonlight: cool, dim, from the opposite quarter.
    sunDir = norm([-Math.cos(theta) * 0.7, 0.75, -Math.sin(theta) * 0.4]);
    sunCol = [0.32, 0.38, 0.55];
    ambient = k.ambientRaw.map((v) => v * 0.55);
  }
  const fogFar = lerp(640, 430, k.night);
  return {
    ...k, sunDir, sunCol, ambient,
    fog: [fogFar * 0.32, fogFar],
    sunElev: elev,
  };
}
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((n) => n / l); };

// The sea: a wide animated grid, flat-shaded facets catching the hour's
// colour, translucent enough to hint the seabed and the causeway stones.
export function buildWaterGeo(time, light) {
  const geo = new Geo();
  const N = 52, ext = 760, step = (ext * 2) / N;
  const deep = mixCol(C(0x1d6f8e), C(0x0e2a4a), light.night);
  const crest = mixCol(C(0x63c7d4), C(0x2a4a72), light.night);
  const sunset = smoothstep(0.35, 0.05, Math.abs(light.sunElev)) * (1 - light.night);
  const warm = mixCol(crest, C(0xf2a65e), sunset * 0.55);
  const H = (x, z) => Math.sin(x * 0.055 + time * 1.25) * 0.16
    + Math.cos(z * 0.07 - time * 0.9) * 0.14
    + Math.sin((x + z) * 0.021 + time * 0.5) * 0.2;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x = -ext + i * step, z = -ext + j * step;
      const p = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]]
        .map(([px, pz]) => [px, H(px, pz), pz]);
      const sparkle = 0.5 + 0.5 * Math.sin(x * 1.7 + z * 2.3 + time * 2.2);
      const col = mixCol(deep, sparkle > 0.86 ? warm : crest, 0.25 + sparkle * 0.4);
      col[3] = 0.84;
      geo.tri(p[0], p[2], p[1], col);
      geo.tri(p[0], p[3], p[2], [col[0] * 0.94, col[1] * 0.94, col[2] * 0.94, 0.84]);
    }
  }
  return geo;
}

// Where the sun (or moon) sits on screen, for the sky shader's disc + glow.
// Projects the light direction through the camera basis; off-screen values
// simply push the glow out of frame.
export function sunViewPos(light, camYaw, camPitch, fovY, aspect) {
  const d = light.sunElev > -0.06 ? light.sunDir
    : norm([-light.sunDir[0], 0.8, -light.sunDir[2]]);
  const fwd = [Math.sin(camYaw) * Math.cos(camPitch), -Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch)];
  const right = [Math.cos(camYaw), 0, -Math.sin(camYaw)];
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  const zc = d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2];
  if (zc < 0.05) return [0, -3];
  const tanF = Math.tan(fovY / 2);
  return [
    (d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / (zc * tanF * aspect),
    (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / (zc * tanF),
  ];
}
