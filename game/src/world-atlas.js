// world-atlas.js — the atlas of the Tidewarden archipelago: every named
// landmark, road, quest, villager and sun-shard trail as plain data. The
// terrain, props, minimap and chart all read this one map, so the world the
// player walks is the world the chart draws.

export const WORLD = {
  size: 640,          // the charted square, in world units (x east, z south)
  seaLevel: 0,
  spawn: { x: 0, z: 138 },
};

// 24 named landmarks. `kind` tells props-and-landmarks.js what to build and
// hud-and-chart.js what glyph to ink; discovery toasts use name + lore.
export const LANDMARKS = [
  { id: 'saffron',   name: 'Port Saffron',        x: 0,    z: 120,  kind: 'town',       lore: 'Saffron roofs, gull cries, and the last warm hearth before the wilds.' },
  { id: 'docks',     name: 'Saffron Docks',       x: 6,    z: 178,  kind: 'docks',      lore: 'Tide-boats knock against the piles, waiting for a warden.' },
  { id: 'windmills', name: 'Windmill Row',        x: -95,  z: 45,   kind: 'windmills',  lore: 'Three sails turning the meadow wind into flour and gossip.' },
  { id: 'bramble',   name: 'Bramblewood',         x: -175, z: -35,  kind: 'forest',     lore: 'Pines older than the chart. Wolves den between the roots.' },
  { id: 'frostmere', name: 'Frostmere',           x: -125, z: -105, kind: 'village',    lore: 'A snow-roofed village that trades in furs and hot cider.' },
  { id: 'vesper',    name: 'Mount Vesper',        x: -155, z: -195, kind: 'peak',       lore: 'The white summit. On clear dawns you can see every shore.' },
  { id: 'falls',     name: 'Vesper Falls',        x: -105, z: -140, kind: 'waterfall',  lore: 'Meltwater singing down the cliff into a fern-dark pool.' },
  { id: 'stones',    name: 'Stones of Aurel',     x: -35,  z: -125, kind: 'stones',     lore: 'Nine standing stones. The old wardens counted tides here.' },
  { id: 'shrine',    name: 'Moonshrine',          x: -55,  z: -35,   kind: 'shrine',     lore: 'A lantern shrine in a pine clearing. Light it and rest.' },
  { id: 'emberfall', name: 'Emberfall',           x: 125,  z: -55,  kind: 'village',    lore: 'Adobe walls and date palms at the edge of the Dune Sea.' },
  { id: 'forge',     name: 'The Sunforge',        x: 72,   z: 62,   kind: 'forge',      lore: 'Bram hammers sun-steel here; the chimney never cools.' },
  { id: 'spire',     name: 'Ember Spire',         x: 172,  z: -178, kind: 'spire',      lore: 'A black glass spire over the caldera. Something sleeps at its foot.' },
  { id: 'caldera',   name: 'Cinder Caldera',      x: 165,  z: -160, kind: 'caldera',    lore: 'Ash, lava pools, and imps. The mountain breathing in its sleep.' },
  { id: 'gate',      name: 'Caldera Gate',        x: 128,  z: -118, kind: 'gate',       lore: 'Twin watch-towers where the road gives up and the ash begins.' },
  { id: 'dunes',     name: 'The Dune Sea',        x: 195,  z: 35,   kind: 'desert',     lore: 'Golden dunes rolling to the shore, hiding old roads.' },
  { id: 'cove',      name: 'Crystal Cove',        x: 150,  z: 185,  kind: 'cove',       lore: 'Violet crystals grow from the sand and hum at low tide.' },
  { id: 'lighthouse',name: 'Tidewatch Lighthouse',x: 238,  z: 118,  kind: 'lighthouse', lore: 'Its beam has turned every night for two hundred years.' },
  { id: 'lantern',   name: 'Lantern Isle',        x: 45,   z: 262,  kind: 'isle',       lore: 'Paper lanterns in every tree; Luma keeps them lit.' },
  { id: 'gullrock',  name: 'Gullrock Isle',       x: -70,  z: 278,  kind: 'isle',       lore: 'A white rock, a thousand gulls, one very patient statue.' },
  { id: 'firefly',   name: 'Firefly Isle',        x: 150,  z: 272,  kind: 'isle',       lore: 'At dusk the whole isle lifts off in green sparks.' },
  { id: 'arch',      name: 'The Sunken Arch',     x: 95,   z: 215,  kind: 'arch',       lore: 'Sail through it at sunset and the tide owes you a wish.' },
  { id: 'kingsgate', name: "King's Gate",         x: 35,   z: 88,   kind: 'gate',       lore: 'The old toll gate. Nobody has collected in a century.' },
  { id: 'westwatch', name: 'Westwatch Tower',     x: -215, z: 60,   kind: 'tower',      lore: 'A lone tower watching the western sea for sails.' },
  { id: 'starfall',  name: 'Starfall Crater',     x: 60,   z: -95,  kind: 'crater',     lore: 'A fallen star left this bowl of violet glass.' },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// Roads as polylines. Terrain painting, the chart and the gold route all
// follow these; the causeway segment is raised above the tide.
export const ROADS = [
  [[0, 128], [35, 88], [72, 62], [100, 0], [125, -55], [128, -118]],          // Saffron → forge → Emberfall → caldera gate
  [[0, 120], [-50, 85], [-95, 45], [-140, 0], [-125, -105]],                  // Saffron → windmills → Bramblewood → Frostmere
  [[-125, -105], [-80, -118], [-35, -125], [-55, -35], [-20, 60], [0, 120]],  // Frostmere → stones → shrine → home
  [[0, 135], [60, 160], [110, 180], [150, 185], [200, 150], [238, 118]],      // Saffron → crystal cove → lighthouse
  [[0, 140], [6, 178], [20, 220], [45, 262]],                                 // docks causeway → Lantern Isle
  [[125, -55], [170, 0], [195, 35], [185, 110], [150, 185]],                  // Emberfall → dunes → cove
];

// The warden's road: a 12-quest chain that walks the whole archipelago —
// talk, travel, gather, fight, sail, climb, and face Cindermaw at the spire.
// kind: talk | reach | collect | slay | light | boss. target is a landmark
// id, an NPC name, or an enemy kind; need is the count for collect/slay.
export const QUESTS = [
  { title: 'The Tidewarden’s Lantern', kind: 'talk',    target: 'Elder Maren',  x: 0,    z: 120,  reward: 'A warden’s lantern', hint: 'Elder Maren waits by the town well in Port Saffron.' },
  { title: 'Road to the Windmills',    kind: 'reach',   target: 'windmills',    x: -95,  z: 45,   reward: '30 gold',            hint: 'Follow the west road out of Port Saffron.' },
  { title: 'Sun Shards',               kind: 'collect', target: 'shard', need: 5, x: -95, z: 45,   reward: 'A brighter lantern', hint: 'Golden shards trail along roads and rings of stone.' },
  { title: 'Wolves in the Bramblewood',kind: 'slay',    target: 'wolf',  need: 3, x: -175, z: -35, reward: '60 gold',            hint: 'Bramble wolves den in the pines west of Windmill Row.' },
  { title: 'Light the Moonshrine',     kind: 'light',   target: 'shrine',       x: -55,  z: -35,  reward: 'Restored hearts',    hint: 'The shrine lantern is cold. Press E to light it.' },
  { title: 'Sail to Lantern Isle',     kind: 'reach',   target: 'lantern',      x: 45,   z: 262,  reward: '50 gold',            hint: 'Take the tide-boat at Saffron Docks, or walk the causeway.' },
  { title: 'The Crystal Cove',         kind: 'reach',   target: 'cove',         x: 150,  z: 185,  reward: 'A violet crystal',   hint: 'The shore road runs east past the Sunken Arch.' },
  { title: 'The Sunforge',             kind: 'talk',    target: 'Bram the Smith', x: 72, z: 62,   reward: 'Sun-steel edge',     hint: 'Bram asked for the warden by name.' },
  { title: 'Imps at Emberfall',        kind: 'slay',    target: 'imp',   need: 4, x: 125,  z: -55, reward: '90 gold',            hint: 'Ember imps raid the date palms at dusk and dawn alike.' },
  { title: 'Stones of Aurel',          kind: 'reach',   target: 'stones',       x: -35,  z: -125, reward: 'The old chart',      hint: 'Nine stones on the north meadow. Read the tide-marks.' },
  { title: 'The Vesper Summit',        kind: 'reach',   target: 'vesper',       x: -155, z: -195, reward: 'Summit blessing',    hint: 'Climb from Frostmere. The wind up there has teeth.' },
  { title: 'Cindermaw',                kind: 'boss',    target: 'cindermaw',    x: 172,  z: -178, reward: 'The Ember Spire lit', hint: 'Through Caldera Gate, across the ash, to the spire’s foot.' },
];

// 12 named villagers. Each gives a hint that points at real content, so
// talking is navigation, not decoration.
export const NPC_DEFS = [
  { name: 'Elder Maren',    x: 3,    z: 124,  hue: 0.78, lines: ['So the tide chose you, warden.', 'Take my lantern. Walk the roads, ink the chart, and when the spire wakes — be there.', 'Start west, to Windmill Row. Wren will feed you.'] },
  { name: 'Pip',            x: -6,   z: 132,  hue: 0.08, lines: ['I hid a sun shard on the dock roof. Well — near it.', 'Shards sing if you stand still. Listen!'] },
  { name: 'Old Tobin',      x: 9,    z: 172,  hue: 0.55, lines: ['Boat’s yours, warden. W and S for sail, A and D to steer.', 'Sail through the Sunken Arch at sunset. Trust an old man.'] },
  { name: 'Wren',           x: -92,  z: 50,   hue: 0.32, lines: ['Wind’s good today. The sails never stop.', 'Wolves took two hens from the Bramblewood edge. Three, if Pip counts.'] },
  { name: 'Sella',          x: -122, z: -100, hue: 0.6,  lines: ['Frostmere cider, warden? You look half frozen already.', 'The Vesper path starts behind my house. Mind the drifts.'] },
  { name: 'Hermit Ansel',   x: -52,  z: -32,  hue: 0.45, lines: ['Light the shrine and sit a while. Hearts mend here.', 'The stones of Aurel remember every tide. Go and ask them.'] },
  { name: 'Bram the Smith', x: 75,   z: 66,   hue: 0.03, lines: ['Sun-steel, warden. Your edge will bite imps now.', 'Emberfall’s plagued. Four imps, maybe more. Mind their lunge.'] },
  { name: 'Kesh',           x: 128,  z: -50,  hue: 0.12, lines: ['Dates! Maps! A crystal from the cove, very cheap!', 'The Dune Sea hides a shard ring where the road bends.'] },
  { name: 'Warden Rho',     x: 131,  z: -114, hue: 0.0,  lines: ['Beyond this gate the ash is deep and the imps are bold.', 'Cindermaw sleeps at the spire. When it raises both arms — run.'] },
  { name: 'June',           x: 146,  z: 180,  hue: 0.85, lines: ['The crystals hum when the tide turns. Hear it?', 'Wraiths drift here at night. Pretty, until they aren’t.'] },
  { name: 'Luma',           x: 48,   z: 258,  hue: 0.15, lines: ['Every lantern on this isle is for a boat that came home.', 'Firefly Isle, east of here, glows green at dusk. Sail over.'] },
  { name: 'Captain Yara',   x: 232,  z: 124,  hue: 0.65, lines: ['Two hundred years this beam has turned. I just wind it.', 'From the top you can see the spire. It smokes more lately.'] },
];

// Where each enemy kind dens. Combat spawns and respawns from these zones.
export const SPAWN_ZONES = [
  { kind: 'wolf',   x: -175, z: -35,  r: 55, count: 6 },
  { kind: 'wolf',   x: -140,  z: -80,  r: 40, count: 4 },
  { kind: 'imp',    x: 125,   z: -55,  r: 45, count: 5 },
  { kind: 'imp',    x: 165,   z: -150, r: 60, count: 7 },
  { kind: 'wraith', x: 150,   z: 185,  r: 45, count: 4 },
  { kind: 'wraith', x: 45,    z: 262,  r: 40, count: 3 },
];

// 36 sun shards: trails along the roads, rings at landmarks, prizes on
// summits and isles. Built from the atlas so the chart can hint them.
function shardSpots() {
  const spots = [];
  const trail = (pts, n) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const f = t * (pts.length - 1) - seg;
      spots.push([pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f,
                  pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f]);
    }
  };
  const ring = (cx, cz, r, n) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      spots.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  };
  trail([[0, 128], [35, 88], [72, 62]], 5);          // the forge road
  trail([[0, 120], [-50, 85], [-95, 45]], 5);        // the windmill road
  trail([[0, 135], [60, 160], [110, 180], [150, 185]], 5); // the shore road
  ring(-35, -125, 16, 6);                            // Stones of Aurel
  ring(195, 35, 20, 5);                              // Dune Sea ring
  ring(60, -95, 14, 4);                              // Starfall Crater
  spots.push([-155, -195], [238, 118], [45, 262], [-70, 278], [150, 272], [172, -160]);
  return spots; // 5+5+5+6+5+4+6 = 36
}
export const SHARD_SPOTS = shardSpots();
