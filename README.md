# TIDEBOUND — Tactics of the Drowning Isles

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ldz177/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Ldz177/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Six Lantern Wardens hold a drowning archipelago against the Hollow Tide — and
the sea itself is a combatant. **Every second round the tide rises** and floods
the low ground: caught units take damage, flooded tiles slow movement, and the
safe tiles shrink to coral, causeways and perch rocks. Plan where you stand,
or drown standing there.

## The campaign

Six hand-built 12×10 maps, each with its own objective:

1. **Gullspit Sandbar** — rout the horrors that washed up at dawn
2. **The Brass Causeway** — keep the shrine lantern standing for 6 rounds
3. **Beacon Reef** — light both tide beacons before the middle ground drowns
4. **Keeper's Crossing** — escort Old Tam to the shrine
5. **The Sunken Choir** — silence the acolytes who mend the horrors
6. **The Drowned Bell** — the Mother of Tides, a boss who telegraphs
   wall-of-water rows, summons Skitters, raises the tide and enrages

Wardens level up, two recruits join along the way, and after each victory you
draft one of three **boons** (Dry Boots, Brighter Lanterns, Hot Powder, …)
that stack for the rest of the voyage. Campaigns are seeded and saved.

## Systems

- **6 Warden classes** — Warden (stun/taunt), Harpooner (piercing line, pin),
  Tidecaller (push/pull displacement), Lantern Mender (heal/shield), Reef
  Runner (flurry/dash), Bombardier (lobbed AoE, tide mines)
- **5 horrors + boss** — Husk Crab, Venom Eel, Drowned Acolyte, Skitter swarm,
  Reef Golem, and the Mother of Tides with phases
- **Speed-ordered activations** with a visible turn-order bar; move + act in
  either order, undo a move before acting
- **Exact damage forecasts** — hit %, damage, crit, lethality, counterattack,
  and *why* (cover, high ground, evasion, marked)
- **Enemy intents** — every horror badges what it wants; the AI scores damage,
  kills, target value (Menders first), cover, flood danger and exposure
- **Terrain that matters** — coral cover (−25 acc), kelp (−15), perch rocks
  (+10 acc, +1 range), reef walls block sight, shallows flood first, shrines
  mend, beacons must be lit by ending a turn on them
- **Status effects** — poison, burning, stun, root, soaked, marked, shields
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
desktop browser. Screenshot scenes live behind `?shot=battle|campaign|tide|boss`.

Hand-in (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## Layout

- `game/src/data.js` — terrain, classes, skills, enemies, boons
- `game/src/maps.js` — the six campaign maps and tide schedules
- `game/src/engine.js` — turn order, movement, LoS, combat, skills, tide, objectives
- `game/src/ai.js` — enemy scoring AI, intents, escort pathing
- `game/src/render.js` — canvas board, terrain and unit sprites, overlays
- `game/src/ui.js` — panels, forecast, log, action bar, overlay cards
- `game/src/main.js` — campaign flow, input, animation, event presentation
- `game/src/audio.js` — synthesised sound and surf ambience
- `game/src/shots.js` — staged screenshot scenes using real game state
- `game/src/rng.js` — seeded randomness

MIT licensed. All names, art and fiction are original.
