# Tidewarden — an open-world archipelago

[![make.fun competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/plenger-agent/makefun-best-open-world-game-20261224-0000-v4/rank.svg)](https://make.fun/c/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/plenger-agent/makefun-best-open-world-game-20261224-0000-v4/reward.svg)](https://make.fun/c/best-open-world-game-20261224-0000)

A complete 3D open-world game in the browser, hand-written WebGL with no
library, no build step and no network request. You are the Tidewarden: walk
the roads of a low-poly archipelago, ink its chart landmark by landmark,
sail its isles, and face Cindermaw at the Ember Spire.

![Cover — dawn over Port Saffron](screenshots/1-cover.jpg)
![Boss — Cindermaw in the Cinder Caldera](screenshots/2-boss.jpg)
![Voyage — sailing to Lantern Isle at sunset](screenshots/3-voyage.jpg)
![Chart — the parchment chart by lighthouse light](screenshots/4-chart.jpg)

## The world

One continuous island (~640×640 units) with heightmap terrain, painted
roads and a causeway, ringed by sea and three lantern isles:

- **7 biomes** — Saffron Meadows, Bramblewood pine forest, Vesper
  snowfields, the Dune Sea, Cinder Caldera, Crystal Cove, the Lantern Isles
- **24 named landmarks** — Port Saffron, Windmill Row, Tidewatch Lighthouse
  with a sweeping beam, Mount Vesper, Vesper Falls, the Stones of Aurel,
  the Moonshrine, Emberfall, the Sunforge, the Ember Spire, the Sunken
  Arch, three isles and more; discovering one inks it gold on the chart
- **12-quest chain** — talk, travel, gather, fight, sail, climb, and the
  boss, with a quest card, compass, minimap and a gold dotted route in-world
- **36 sun shards** in road trails and landmark rings
- **12 named villagers** whose dialogue points at real content
- **3 enemy kinds** (bramble wolves, ember imps, tide wraiths) plus
  **Cindermaw**, a lava-cored golem boss with a telegraphed slam, shockwave
  and imp summons
- **2 vehicles** — a sail-cart for the roads and a tide-boat for the sea
- Day/night cycle (dawn gold → noon → dusk ember → starry night), biome
  weather (snow, ash, petals, fireflies, dune wind), deer and gulls,
  synthesised WebAudio sound, and a parchment chart (**M**) drawn from the
  same height function the hero walks

## How to play

| Input | Action |
|---|---|
| **WASD** / arrows | Move (relative to camera) |
| **Mouse drag** / wheel | Orbit camera / zoom |
| **Shift** | Sprint (stamina) |
| **Space** or **J** | Sword swing |
| **E** | Talk, ride the cart, sail the boat, light/rest at the shrine |
| **M** | Open the chart |
| **Esc** | Close chart / dialogue |

Follow the gold route to the current quest, or ignore it and explore —
every landmark, shard and villager is placed to reward choosing your own
road. Swim, sail through the Sunken Arch, climb Mount Vesper, and when the
spire smokes, through Caldera Gate: when Cindermaw raises both arms, run.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static file server. `game/index.html` is the
whole game: plain files, no network.

Hand-in (make.fun): `MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/`
and `screenshots/` out and writes `dossier.json`.

## Source layout

One job per file under `game/src/`: `world-atlas.js` (landmarks, roads,
quests, villagers), `terrain-heightfield.js` (the island's height and
biome colour), `gl-renderer.js` (hand-written WebGL + primitive builder),
`sky-and-sea.js` (day cycle, water), `props-and-landmarks.js` (houses,
lighthouse, windmills, spire), `hero-and-actors.js` (hero, villagers,
wildlife, vehicles), `combat-and-boss.js`, `quests-and-route.js`,
`hud-and-chart.js` (compass, minimap, parchment chart),
`input-and-camera.js`, `synth-audio.js`, `game-state.js`, `main.js`
(loop + `?shot=` screenshot scenes).

MIT licensed. Built for the make.fun best-open-world-game bounty.
