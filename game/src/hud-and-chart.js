// hud-and-chart.js — the clean light HUD: hearts and stamina, a compass
// strip with landmark ticks, the quest card (title, objective, distance,
// reward), a terrain-coloured minimap, discovery toasts, dialogue, boss
// health bar, floating damage numbers, and the full parchment chart (M)
// inked with every discovered landmark and the gold route.

import { G, clamp, dist2d, TAU } from './game-state.js';
import { LANDMARKS, ROADS, landmarkById } from './world-atlas.js';
import { currentQuest } from './quests-and-route.js';
import { biomeAt } from './terrain-heightfield.js';

const $ = (id) => document.getElementById(id);
let els = {}, chartBake = null, toastT = 0, projectFn = null;

export function initHud(bakedChart, project) {
  chartBake = bakedChart;
  projectFn = project;
  els = {
    hearts: $('hearts'), stamina: $('stamina-fill'), compass: $('compass'),
    qTitle: $('quest-title'), qObj: $('quest-objective'), qMeta: $('quest-meta'),
    counters: $('counters'), minimap: $('minimap'), toast: $('toast'),
    toastTitle: $('toast-title'), toastSub: $('toast-sub'),
    dialogue: $('dialogue'), dlgName: $('dialogue-name'), dlgText: $('dialogue-text'),
    prompt: $('prompt'), bossbar: $('bossbar'), bossFill: $('boss-fill'),
    bossName: $('boss-name'), region: $('region'), floaters: $('floaters'),
    chart: $('chart'), chartCanvas: $('chart-canvas'),
  };
  resizeFloaters();
  addEventListener('resize', resizeFloaters);
}
function resizeFloaters() {
  els.floaters.width = innerWidth;
  els.floaters.height = innerHeight;
}

export function showToast(title, sub) {
  els.toastTitle.textContent = title;
  els.toastSub.textContent = sub;
  els.toast.classList.add('show');
  toastT = 4.6;
}

const BIOME_NAMES = {
  meadow: 'Saffron Meadows', forest: 'Bramblewood', snow: 'Vesper Snowfields',
  desert: 'The Dune Sea', caldera: 'Cinder Caldera', cove: 'Crystal Cove',
  isles: 'The Lantern Isles', sea: 'The Open Sea',
};
let lastBiome = '';

export function updateHud(dt) {
  const hero = G.hero;
  // Hearts + stamina
  let hearts = '';
  for (let i = 0; i < hero.maxHearts; i++) {
    hearts += `<span class="heart${i < hero.hearts ? '' : ' empty'}">♥</span>`;
  }
  if (els.hearts.innerHTML !== hearts) els.hearts.innerHTML = hearts;
  els.stamina.style.width = (hero.stamina * 100).toFixed(0) + '%';
  els.counters.textContent =
    `☀ ${G.shards}/36 shards   ◉ ${G.gold} gold   ✦ ${G.discovered.size}/24 landmarks`;

  // Quest card
  const q = currentQuest();
  if (q) {
    els.qTitle.textContent = q.title;
    const obj = {
      talk: 'Talk to ' + q.target,
      reach: 'Reach ' + (landmarkById(q.target)?.name ?? q.target),
      collect: `Gather sun shards — ${G.questCount}/${q.need}`,
      slay: `Defeat ${q.target === 'wolf' ? 'bramble wolves' : 'ember imps'} — ${G.questCount}/${q.need}`,
      light: 'Light the Moonshrine lantern',
      boss: 'Defeat Cindermaw at the Ember Spire',
    }[q.kind];
    els.qObj.textContent = obj;
    const d = Math.round(dist2d(hero.x, hero.z, q.x, q.z));
    els.qMeta.textContent = `${d} m · reward: ${q.reward}`;
  } else {
    els.qTitle.textContent = 'Warden of the Archipelago';
    els.qObj.textContent = 'The spire burns bright. The isles are yours to roam.';
    els.qMeta.textContent = `${G.shards}/36 shards · ${G.discovered.size}/24 landmarks`;
  }

  // Region label on biome change
  const biome = biomeAt(hero.x, hero.z);
  if (biome !== lastBiome) {
    lastBiome = biome;
    els.region.textContent = BIOME_NAMES[biome];
    els.region.classList.add('show');
    clearTimeout(els.region._t);
    els.region._t = setTimeout(() => els.region.classList.remove('show'), 2600);
  }

  // Toast lifetime
  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) els.toast.classList.remove('show');
  }
  // Prompt + dialogue + boss bar
  els.prompt.textContent = G.prompt;
  els.prompt.style.opacity = G.prompt ? 1 : 0;
  if (G.dialogue) {
    els.dialogue.classList.add('show');
    els.dlgName.textContent = G.dialogue.name;
    els.dlgText.textContent = G.dialogue.lines[G.dialogue.i];
  } else els.dialogue.classList.remove('show');
  const b = G.boss;
  const showBoss = b && b.state !== 'sleep' && b.state !== 'dead'
    && dist2d(hero.x, hero.z, b.x, b.z) < 95;
  els.bossbar.classList.toggle('show', !!showBoss);
  if (showBoss) {
    els.bossName.textContent = b.name;
    els.bossFill.style.width = clamp(b.hp / b.maxHp * 100, 0, 100) + '%';
  }

  drawCompass();
  drawMinimap();
  drawFloaters(dt);
  if (G.chartOpen) drawChart();
}

// Bearing helpers: 0 = north (-z), 90 = east (+x).
const bearingOf = (dx, dz) => Math.atan2(dx, -dz);
function drawCompass() {
  const cv = els.compass, ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  const heading = bearingOf(Math.sin(G.camera.yaw), Math.cos(G.camera.yaw));
  const pxPerRad = W / 1.9;
  ctx.fillStyle = 'rgba(16,24,38,0.45)';
  roundRect(ctx, 0, 4, W, H - 8, 10); ctx.fill();
  const marks = [[0, 'N'], [Math.PI / 2, 'E'], [Math.PI, 'S'], [-Math.PI / 2, 'W'],
    [Math.PI / 4, 'NE'], [3 * Math.PI / 4, 'SE'], [-3 * Math.PI / 4, 'SW'], [-Math.PI / 4, 'NW']];
  ctx.textAlign = 'center';
  for (const [ang, label] of marks) {
    let d = ang - heading;
    d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
    if (Math.abs(d) > 0.95) continue;
    const x = W / 2 + d * pxPerRad;
    ctx.fillStyle = label.length === 1 ? '#ffe9b8' : 'rgba(255,233,184,0.55)';
    ctx.font = label.length === 1 ? 'bold 17px Georgia, serif' : '11px Georgia, serif';
    ctx.fillText(label, x, H - 9);
  }
  // Landmark ticks + gold quest diamond
  for (const lm of LANDMARKS) {
    if (!G.discovered.has(lm.id)) continue;
    let d = bearingOf(lm.x - G.hero.x, lm.z - G.hero.z) - heading;
    d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
    if (Math.abs(d) > 0.95) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillRect(W / 2 + d * pxPerRad - 1, 8, 2, 7);
  }
  const q = currentQuest();
  if (q) {
    let d = bearingOf(q.x - G.hero.x, q.z - G.hero.z) - heading;
    d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
    const x = W / 2 + clamp(d, -0.92, 0.92) * pxPerRad;
    ctx.save();
    ctx.translate(x, 13); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 6, 2); ctx.lineTo(W / 2 + 6, 2); ctx.lineTo(W / 2, 11);
  ctx.fill();
}

function drawMinimap() {
  const cv = els.minimap, ctx = cv.getContext('2d');
  const S = cv.width, view = 300; // world units across the minimap
  const scale = S / view;
  const cx = S / 2, cy = S / 2;
  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, S / 2 - 2, 0, TAU); ctx.clip();
  // Baked terrain, cropped around the hero (bake spans 680 units).
  const bakeScale = chartBake.width / 680;
  const srcView = view * bakeScale;
  const sx = (G.hero.x + 340) * bakeScale - srcView / 2;
  const sy = (G.hero.z + 340) * bakeScale - srcView / 2;
  ctx.drawImage(chartBake, sx, sy, srcView, srcView, 0, 0, S, S);
  const toMap = (x, z) => [cx + (x - G.hero.x) * scale, cy + (z - G.hero.z) * scale];
  // Roads
  ctx.strokeStyle = 'rgba(255,244,214,0.85)';
  ctx.lineWidth = 2.4;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, z], i) => {
      const [mx, my] = toMap(x, z);
      i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
    });
    ctx.stroke();
  }
  // Gold route to objective
  const q = currentQuest();
  if (q) {
    const [qx, qy] = toMap(q.x, q.z);
    ctx.strokeStyle = '#ffd98a';
    ctx.lineWidth = 3;
    ctx.setLineDash([1, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(qx, qy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.save();
    ctx.translate(clamp(qx, 12, S - 12), clamp(qy, 12, S - 12));
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(-5.5, -5.5, 11, 11);
    ctx.strokeStyle = '#7a5210'; ctx.lineWidth = 1.4; ctx.strokeRect(-5.5, -5.5, 11, 11);
    ctx.restore();
  }
  // Landmarks: gold ink when discovered, faint dot before
  for (const lm of LANDMARKS) {
    const [mx, my] = toMap(lm.x, lm.z);
    if (mx < 4 || mx > S - 4 || my < 4 || my > S - 4) continue;
    ctx.beginPath();
    ctx.arc(mx, my, G.discovered.has(lm.id) ? 4 : 2.6, 0, TAU);
    ctx.fillStyle = G.discovered.has(lm.id) ? '#ffd98a' : 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,10,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.restore();
  // Player arrow (bearing of hero facing), ring, north tick
  const b = bearingOf(Math.sin(G.hero.yaw), Math.cos(G.hero.yaw));
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(b);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#20303f'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 3.5); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, S / 2 - 2, 0, TAU);
  ctx.strokeStyle = 'rgba(255,217,138,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffe9b8';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, 17);
}

// The full chart: parchment terrain, inked roads and landmarks with names,
// the gold route, quest target, player arrow, compass rose and legend.
export function drawChart() {
  const cv = els.chartCanvas, ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  const mapSize = H - 78;
  const ox = (W - mapSize) / 2, oy = 46;
  const toMap = (x, z) => [ox + (x + 340) / 680 * mapSize, oy + (z + 340) / 680 * mapSize];
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#e9d9ae';
  roundRect(ctx, 0, 0, W, H, 14); ctx.fill();
  ctx.save();
  roundRect(ctx, ox, oy, mapSize, mapSize, 8); ctx.clip();
  ctx.drawImage(chartBake, ox, oy, mapSize, mapSize);
  ctx.strokeStyle = 'rgba(122,82,16,0.75)';
  ctx.lineWidth = 2.6;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, z], i) => {
      const [mx, my] = toMap(x, z);
      i === 0 ? ctx.moveTo(mx, my) : ctx.lineTo(mx, my);
    });
    ctx.stroke();
  }
  const q = currentQuest();
  if (q) {
    const [hx, hy] = toMap(G.hero.x, G.hero.z);
    const [qx, qy] = toMap(q.x, q.z);
    ctx.strokeStyle = '#e8a81c';
    ctx.lineWidth = 4.4;
    ctx.setLineDash([0.1, 11]);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(qx, qy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(qx, qy, 13 + Math.sin(G.time * 3) * 2.5, 0, TAU);
    ctx.strokeStyle = '#c47f10'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.restore();
  // Landmark ink + names (discovered) or a faint ? (rumoured)
  ctx.textAlign = 'left';
  for (const lm of LANDMARKS) {
    const [mx, my] = toMap(lm.x, lm.z);
    const found = G.discovered.has(lm.id);
    ctx.beginPath(); ctx.arc(mx, my, found ? 5 : 3.4, 0, TAU);
    ctx.fillStyle = found ? '#c47f10' : 'rgba(90,70,40,0.5)';
    ctx.fill();
    ctx.strokeStyle = '#5a3d10'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.font = found ? 'bold 12.5px Georgia, serif' : '11px Georgia, serif';
    ctx.fillStyle = found ? '#4a3208' : 'rgba(90,70,40,0.65)';
    ctx.fillText(found ? lm.name : '?', mx + 8, my + 4);
  }
  // Player arrow
  const [hx, hy] = toMap(G.hero.x, G.hero.z);
  const b = bearingOf(Math.sin(G.hero.yaw), Math.cos(G.hero.yaw));
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(b);
  ctx.fillStyle = '#b83a3a';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8.5, 9); ctx.lineTo(0, 4); ctx.lineTo(-8.5, 9);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  // Title, compass rose, legend
  ctx.fillStyle = '#4a3208';
  ctx.textAlign = 'center';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.fillText('Chart of the Tidewarden Archipelago', W / 2, 30);
  ctx.font = '13px Georgia, serif';
  ctx.fillText(`✦ ${G.discovered.size}/24 landmarks inked · ☀ ${G.shards}/36 sun shards · gold dots lead to your quest`,
    W / 2, H - 14);
  const rx = W - 52, ry = 58;
  ctx.save();
  ctx.translate(rx, ry);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(4.5, -7); ctx.lineTo(0, i % 2 ? -17 : -27); ctx.lineTo(-4.5, -7);
    ctx.closePath();
    ctx.fillStyle = i % 2 ? 'rgba(122,82,16,0.55)' : '#7a5210';
    ctx.fill();
  }
  ctx.fillStyle = '#4a3208';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('N', 0, -34);
  ctx.restore();
}

function drawFloaters(dt) {
  const cv = els.floaters, ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!projectFn) return;
  ctx.textAlign = 'center';
  G.floaters = G.floaters.filter((f) => (f.t += dt) < 1.5);
  for (const f of G.floaters) {
    const [sx, sy, behind] = projectFn(f.x, f.y + f.t * 2.6, f.z);
    if (behind) continue;
    ctx.globalAlpha = clamp(1.5 - f.t, 0, 1);
    ctx.font = 'bold 21px Georgia, serif';
    ctx.strokeStyle = 'rgba(30,20,8,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText(f.text, sx, sy);
    ctx.fillStyle = f.col;
    ctx.fillText(f.text, sx, sy);
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
