# TIDEBOUND — Tactics of the Drowning Isles

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ldz177/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ldz177/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**72 seeded battlefields + 6 story maps · 10 Warden classes · 11 horrors +
3 crowned elites + boss · 24 equipment · 18 boons · 14 terrains · daily
seed · endless waves.** The Lantern Wardens hold a drowning archipelago
against the Hollow Tide — and the sea itself is a combatant. **Every second
round the tide rises** and floods the low ground: caught units take damage,
flooded tiles slow movement, and the safe tiles shrink to coral, causeways
and perch rocks. Plan where you stand, or drown standing there.

Every generated map is auto-verified playable — spawn/objective
connectivity, enemy-count band, at least 26 dry tiles at peak tide — and
the check runs live on the title screen: **72/72 Grand Campaign nodes and
365/365 daily seeds verified**, for any campaign seed.

## Modes

- **Grand Campaign** — 8 chapters × 9 nodes = **72 seeded battlefields**
  (sandbar, mangrove, wreckwater, glass lagoon, ember reef, sunken choir,
  ice-tide, drowned bell), every node open, objectives rotating through
  rout / defend / seize / escort / survive, chapter-final nodes fielding a
  crowned elite. Pick any 6 of the 10 classes per battle.
- **Story** — six hand-built 12×10 maps, each with its own objective (below).
- **Daily Tide** — one seeded battlefield per calendar day; same seed,
  same flood, for everyone.
- **Endless Tide** — escalating waves (an elite every 4th wave); no
  victory, only how many waves your lanterns outlast.
- **Skirmish** — type any seed, get its battlefield.

## The story campaign

Six hand-built 12×10 maps, each with its own objective:

1. **Gullspit Sandbar** — rout the horrors that washed up at dawn
2. **The Brass Causeway** — keep the shrine lantern standing for 6 rounds
3. **Beacon Reef** — light both tide beacons before the middle ground drowns
4. **Keeper's Crossing** — escort Old Tam to the shrine
5. **The Sunken Choir** — silence the acolytes who mend the horrors
6. **The Drowned Bell** — the Mother of Tides, a boss who telegraphs
   wall-of-water rows, summons Skitters, raises the tide and enrages

Wardens level up, two recruits join along the way, and after each victory you
draft one of three **equipment** pieces (24 in the pool) for a Warden, then
one of three **boons** (18 in the pool: Dry Boots, Brighter Lanterns, Hot
Powder, Eel Venom, Dawn Aegis, …) that stack for the rest of the voyage.
Campaigns are seeded and saved.

## Systems

- **10 Warden classes** — Warden (stun/taunt), Harpooner (piercing line, pin),
  Tidecaller (push/pull displacement), Lantern Mender (heal/shield), Reef
  Runner (flurry/dash), Bombardier (lobbed AoE, tide mines), Stormcaller
  (chain lightning, tempest push), Duelist (lunge, 150% riposte counters),
  Engineer (18-damage sentry mines, field repair), Oracle (bless, starfall)
- **11 horrors + 3 elites + boss** — Husk Crab, Venom Eel, Drowned Acolyte,
  Skitter swarm, Reef Golem, Drowned Knight, Lantern Leech, Tide Hound,
  Coral Witch, Powder-Keg Crab, Glass Jelly; crowned elites Barnacle King,
  Choir Mother and the Sunken Admiral; and the Mother of Tides with phases
- **Speed-ordered activations** with a visible turn-order bar; move + act in
  either order, undo a move before acting
- **Exact damage forecasts** — hit %, damage, crit, lethality, counterattack,
  and *why* (cover, high ground, evasion, marked)
- **Enemy intents** — every horror badges what it wants; the AI scores damage,
  kills, target value (Menders first), cover, flood danger and exposure
- **14 terrains that matter** — coral cover (−25 acc), mangrove roots
  (−20, +1 def), wreck deck (−15, +2 def), kelp (−15), perch rocks
  (+10 acc, +1 range), ice floes (+12 evasion), ember vents (burn campers
  for 3), reef walls block sight, shallows flood first, shrines mend,
  beacons must be lit by ending a turn on them
- **Status effects** — poison, burning, stun, root, soaked, marked, shields,
  blessed (+3 dmg/+10 acc), riposte (150% counters), taunt
- **Danger zone** overlay (T) painting every tile the Tide could hit
- **Feel** — path previews, AoE telegraphs, particles, floating numbers,
  screen shake, banners, and fully synthesised WebAudio sound (surf ambience,
  bell tolls, splashes) with no audio files
- **No assets, no libraries, no network** — every sprite is drawn with canvas
  paths; the whole game is static files under `game/`

## Controls

- **Mouse** — click teal tiles to move, red enemies to strike, hover anything
  to inspect; right-click cancels targeting
- **Keyboard** — Arrows/WASD cursor, Enter confirm, `1` attack, `2`/`3`
  skills, `Space` end turn, `U` undo move, `T` danger zone, `H` help,
  `M` mute, `Esc` pause

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static file server and open `game/index.html` in a
desktop browser. Screenshot scenes live behind `?shot=grand|battle|gear|boss`.
Headless checks: `node dev/verify.mjs` (72 nodes + 365 daily seeds,
determinism, AI sims, new mechanics), `node dev/simtest.mjs`,
`node dev/playtest.mjs` (real clicks in headless Chrome).

Hand-in (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## Layout

- `game/src/data.js` — 14 terrains, 10 classes, skills, 11+3+1 enemies, 18 boons, 24 equipment
- `game/src/maps.js` — the six story maps and tide schedules
- `game/src/gen.js` — seeded generation: 72-node Grand Campaign, daily, endless, skirmish, map validation
- `game/src/engine.js` — turn order, movement, LoS, combat, skills, tide, objectives
- `game/src/ai.js` — enemy scoring AI, intents, escort pathing
- `game/src/render.js` — canvas board, terrain and unit sprites, overlays
- `game/src/ui.js` — panels, forecast, log, action bar, overlay cards
- `game/src/main.js` — campaign flow, input, animation, event presentation
- `game/src/audio.js` — synthesised sound and surf ambience
- `game/src/shots.js` — staged screenshot scenes using real game state
- `game/src/rng.js` — seeded randomness

MIT licensed. All names, art and fiction are original.
