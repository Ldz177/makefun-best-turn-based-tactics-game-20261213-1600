// Procedural campaign generation: 8 chapters x 9 nodes = 72 seeded
// battlefields across 8 biomes, plus a daily-seed battle, endless waves
// and seed skirmishes. Every generated map is validated (spawn/objective
// connectivity, enemy-count band, dry tiles at peak tide) — validateMap
// below is run over all 72 nodes and 365 daily seeds by dev/verify.mjs,
// and live on the title screen, so the counts shown are measured, not
// claimed. Same seed always builds the same map (mulberry32 via Rng).

import { Rng } from './rng.js';
import { TERRAIN } from './data.js';
import { MAP_W, MAP_H } from './maps.js';

export const CHAPTERS = [
  { name: 'Gullspit Shallows', biome: 'sandbar', tiles: '......,,cckk^', pool: ['skitter', 'huskcrab', 'spitter'] },
  { name: 'The Mangrove Dark', biome: 'mangrove', tiles: '......mmmkk,,c', pool: ['skitter', 'spitter', 'hound', 'leech'] },
  { name: 'Wreckwater', biome: 'wreck', tiles: '......rrr==cc,', pool: ['huskcrab', 'acolyte', 'kegcrab', 'hound'] },
  { name: 'The Glass Lagoon', biome: 'lagoon', tiles: '......,,kkcc^', pool: ['jelly', 'spitter', 'leech', 'skitter'] },
  { name: 'Ember Reef', biome: 'volcanic', tiles: '.......vv^^cc', pool: ['kegcrab', 'reefgolem', 'knight', 'huskcrab'] },
  { name: 'The Sunken Choir', biome: 'choir', tiles: '......cckk#..', pool: ['acolyte', 'witch', 'jelly', 'skitter'] },
  { name: 'Ice-Tide Reach', biome: 'ice', tiles: '......iiiicc^,', pool: ['hound', 'knight', 'jelly', 'spitter'] },
  { name: 'The Drowned Bell', biome: 'bell', tiles: '......===cc^^k', pool: ['knight', 'witch', 'reefgolem', 'leech', 'kegcrab'] },
];
const ELITES = ['elite_crab', 'elite_witch', 'elite_knight'];
const OBJECTIVES = ['rout', 'defend', 'seize', 'escort', 'survive', 'rout', 'defend', 'seize', 'elite'];
const PLACE = ['Sandbar', 'Causeway', 'Lagoon', 'Crossing', 'Hollow', 'Steps', 'Garden', 'Gate', 'Throne'];
const MOOD = ['First Light', 'Black Water', 'Low Bell', 'Gull Cry', 'Salt Wind', 'Drowned Song', 'High Tide', 'Last Lantern', 'The Tolling'];

function carve(grid, x0, y0, x1, y1) {
  let x = x0, y = y0;
  const step = () => { if (grid[y][x] === '#' || grid[y][x] === '~') grid[y][x] = '='; };
  step();
  while (x !== x1) { x += Math.sign(x1 - x); step(); }
  while (y !== y1) { y += Math.sign(y1 - y); step(); }
}

/** Build one seeded battlefield. diff 0..71 drives count/scale/tide. */
export function genMap(seedText, chapter, node, diff) {
  const ch = CHAPTERS[chapter % 8];
  const rng = new Rng(seedText);
  const objective = OBJECTIVES[node % 9];
  const grid = [];
  for (let y = 0; y < MAP_H; y++) {
    const row = [];
    for (let x = 0; x < MAP_W; x++) {
      const edge = x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1;
      // neighbour-copy keeps biomes in patches instead of confetti
      const left = row[x - 1], above = grid[y - 1]?.[x];
      row.push(edge && rng.chance(55) ? '~'
        : left && left !== '~' && rng.chance(38) ? left
        : above && above !== '~' && rng.chance(22) ? above
        : ch.tiles[rng.int(0, ch.tiles.length - 1)]);
    }
    grid.push(row);
  }
  // a few reef walls, never on the spawn columns
  for (let i = 0, n = rng.int(2, 5); i < n; i++) grid[rng.int(1, 8)][rng.int(3, 8)] = '#';
  const spawns = [[1, 3], [1, 4], [1, 5], [1, 6], [2, 4], [2, 5]];
  for (const [x, y] of spawns) grid[y][x] = '.';
  carve(grid, 1, 4, 10, 4); carve(grid, 1, 5, 10, 5);
  carve(grid, 5, 1, 5, 8); carve(grid, 8, 1, 8, 8);

  const map = {
    id: `gen-${chapter}-${node}`, chapter, node, diff, biome: ch.biome,
    name: `${chapter + 1}-${node + 1} · ${ch.name} ${PLACE[node % 9]}`,
    title: objective === 'elite' ? 'Chapter Terror' : MOOD[node % 9],
    objective: objective === 'elite' || objective === 'survive' ? 'rout' : objective,
    tideEvery: diff > 40 ? 2 : rng.pick([2, 2, 3]),
    tideMax: diff > 24 ? 2 : rng.pick([1, 2]),
    scale: Math.floor(diff / 9),
    spawns, enemies: [], rows: [],
    briefing: '',
  };
  if (objective === 'survive') { map.objective = 'survive'; map.defendRounds = 6; }
  const reserved = new Set(spawns.map(([x, y]) => `${x},${y}`));
  const free = (x0, x1) => {
    for (let t = 0; t < 120; t++) {
      const x = rng.int(x0, x1), y = rng.int(1, 8);
      if (TERRAIN[grid[y][x]].pass && grid[y][x] !== 'B' && grid[y][x] !== 'S'
        && !reserved.has(`${x},${y}`)
        && !map.enemies.some((e) => e[1] === x && e[2] === y)) {
        reserved.add(`${x},${y}`);
        return [x, y];
      }
    }
    return [10, 4];
  };
  // objective furniture first so enemies do not stand on it
  if (objective === 'defend') {
    map.shrineAt = [3, 4]; map.shrineHp = 70 + diff; map.defendRounds = 6;
    grid[4][3] = 'S'; carve(grid, 1, 4, 3, 4);
  } else if (objective === 'seize') {
    grid[1][9] = 'B'; grid[8][9] = 'B';
    carve(grid, 1, 4, 9, 1); carve(grid, 1, 5, 9, 8);
  } else if (objective === 'escort') {
    map.keeperAt = [1, 7]; map.shrineAt = [10, 4];
    grid[7][1] = '.'; grid[4][10] = 'S';
    carve(grid, 1, 7, 10, 4);
  }
  if (map.shrineAt) reserved.add(`${map.shrineAt[0]},${map.shrineAt[1]}`);
  if (map.keeperAt) reserved.add(`${map.keeperAt[0]},${map.keeperAt[1]}`);
  // guarantee high ground: at least 26 tiles stay dry at peak tide
  const dryCount = () => grid.flat().filter((c) => TERRAIN[c].pass && TERRAIN[c].elev >= map.tideMax).length;
  for (let guard = 0; dryCount() < 26 && guard < 600; guard++) {
    const x = rng.int(0, 11), y = rng.int(0, 9);
    const c = grid[y][x];
    if (c !== 'B' && c !== 'S' && TERRAIN[c].elev < map.tideMax
      && !reserved.has(`${x},${y}`)) grid[y][x] = rng.pick(['=', '=', '=', 'r', '^']);
  }
  const count = Math.min(9, 4 + Math.floor(diff / 9) + (node % 3 === 2 ? 1 : 0));
  for (let i = 0; i < count; i++) {
    const cls = ch.pool[rng.int(0, ch.pool.length - 1)];
    const [x, y] = free(6, 11);
    map.enemies.push([cls, x, y]);
  }
  if (objective === 'elite') {
    const [x, y] = free(8, 10);
    map.enemies.push([ELITES[chapter % 3], x, y]);
  }
  // carve a causeway to every enemy so nothing is stranded by deep water
  for (const [, ex, ey] of map.enemies) carve(grid, 10, 4, ex, ey);
  if (objective === 'defend' || objective === 'survive' || node % 4 === 3) {
    map.reinforcements = [3, 5].map((round) => ({
      round,
      list: [0, 1].map(() => {
        const [x, y] = free(9, 11);
        return [ch.pool[rng.int(0, ch.pool.length - 1)], x, y];
      }),
    }));
  }
  // cap ember vents so volcanic maps read as ground, not a stove top
  let vents = 0;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (grid[y][x] === 'v' && ++vents > 6) grid[y][x] = '='; // stay dry
  }
  map.rows = grid.map((r) => r.join(''));
  const objText = {
    rout: 'Rout the Hollow Tide', defend: 'Keep the shrine standing for 6 rounds',
    seize: 'Light both tide beacons', escort: 'Escort Old Tam to the shrine',
    survive: 'Survive 6 rounds of the rising tide', elite: 'Slay the chapter terror',
  }[objective];
  map.objectiveText = objText;
  map.briefing = `${ch.name}, node ${node + 1} of 9. ${objText}. `
    + `${map.enemies.length} horrors hold this ${ch.biome} ground; the tide peaks at ${map.tideMax}. `
    + 'Seeded ground — the same seed always floods the same way.';
  return map;
}

export function genCampaign(seed) {
  const nodes = [];
  for (let c = 0; c < 8; c++) for (let n = 0; n < 9; n++) {
    nodes.push(genMap(`${seed}-ch${c}-n${n}`, c, n, c * 9 + n));
  }
  return nodes;
}

export function dailySeed(date = new Date()) {
  return `daily-${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function genDaily(seedText) {
  const rng = new Rng(seedText);
  const chapter = rng.int(0, 7), node = rng.int(0, 7); // never the elite node
  const map = genMap(seedText, chapter, node, 14 + rng.int(0, 22));
  map.id = seedText;
  map.name = `☀ Daily Tide · ${seedText.replace('daily-', '')}`;
  map.title = 'One seed, one sea, everyone same flood';
  return map;
}

export function genSkirmish(seedText, diff = 24) {
  const rng = new Rng(`skirmish-${seedText}`);
  const map = genMap(`skirmish-${seedText}`, rng.int(0, 7), rng.int(0, 8), diff);
  map.id = `skirmish-${seedText}`;
  map.name = `⚔ Skirmish · ${seedText}`;
  map.title = 'Seeded encounter';
  return map;
}

export function genEndless(seedText) {
  const map = genMap(`endless-${seedText}`, 7, 0, 14);
  map.enemies = map.enemies.slice(0, 5); // wave 1 is a warm-up; spawnWave escalates
  map.id = `endless-${seedText}`;
  map.name = '♾ Endless Tide';
  map.title = 'How many waves can the lanterns hold?';
  map.objective = 'endless';
  map.objectiveText = 'Survive the endless waves';
  map.endless = true;
  map.reinforcements = [];
  map.briefing = 'The tide does not stop here. Waves of horrors surface, each stronger than the last. '
    + 'There is no victory — only how many waves your lanterns outlast.';
  return map;
}

// ------------------------------------------------------------- validation
/** BFS over passable tiles from a start; returns the reached set. */
export function reachableTiles(map, sx, sy) {
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || seen.has(k)) continue;
      if (!TERRAIN[map.rows[ny][nx]].pass) continue;
      seen.add(k); queue.push([nx, ny]);
    }
  }
  return seen;
}

/**
 * One map's playability proof: spawns/enemies/objectives on passable,
 * distinct tiles; every enemy and objective reachable from a spawn;
 * enemy count in the difficulty band; enough dry tiles at peak tide.
 */
export function validateMap(map) {
  const problems = [];
  const occupied = new Set();
  const claim = (x, y, what) => {
    if (!TERRAIN[map.rows[y]?.[x]]?.pass) problems.push(`${what} on impassable ${x},${y}`);
    if (occupied.has(`${x},${y}`)) problems.push(`${what} overlaps at ${x},${y}`);
    occupied.add(`${x},${y}`);
  };
  map.spawns.forEach(([x, y], i) => claim(x, y, `spawn${i}`));
  map.enemies.forEach(([cls, x, y]) => claim(x, y, cls));
  const reach = reachableTiles(map, map.spawns[0][0], map.spawns[0][1]);
  for (const [cls, x, y] of map.enemies) {
    if (!reach.has(`${x},${y}`)) problems.push(`${cls} unreachable at ${x},${y}`);
  }
  map.rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === 'B' && !reach.has(`${x},${y}`)) problems.push(`beacon unreachable at ${x},${y}`);
  }));
  if (map.shrineAt && !reach.has(`${map.shrineAt[0]},${map.shrineAt[1]}`)) problems.push('shrine unreachable');
  if (map.keeperAt && !TERRAIN[map.rows[map.keeperAt[1]][map.keeperAt[0]]].pass) problems.push('keeper impassable');
  const band = [4, 11];
  if (map.enemies.length < band[0] || map.enemies.length > band[1]) {
    problems.push(`enemy count ${map.enemies.length} outside ${band}`);
  }
  let dry = 0;
  for (const row of map.rows) for (const ch of row) {
    const t = TERRAIN[ch];
    if (t.pass && t.elev >= map.tideMax) dry++;
  }
  if (dry < 16) problems.push(`only ${dry} dry tiles at tide ${map.tideMax}`);
  return { ok: problems.length === 0, problems, dry, enemies: map.enemies.length };
}

/** Validate the 72-node campaign + 365 daily seeds for a campaign seed. */
export function verifyAll(seed = 'tidebound') {
  const nodes = genCampaign(seed);
  const nodeResults = nodes.map(validateMap);
  let dailyOk = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(2026, 0, 1 + i);
    if (validateMap(genDaily(dailySeed(d))).ok) dailyOk++;
  }
  return {
    nodesOk: nodeResults.filter((r) => r.ok).length, nodesTotal: nodes.length,
    dailyOk, dailyTotal: 365,
    minDry: Math.min(...nodeResults.map((r) => r.dry)),
    enemyRange: [Math.min(...nodeResults.map((r) => r.enemies)), Math.max(...nodeResults.map((r) => r.enemies))],
  };
}
