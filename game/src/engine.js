// Battle engine: turn order, movement, line of sight, combat maths, skills,
// status effects, the rising tide, objectives. Pure logic — no DOM, no
// canvas — so the AI, the UI, the screenshot stager and headless tests all
// drive exactly the same rules. Every mutating call returns an event list
// ({type:'damage'|'heal'|'miss'|'death'|'log'|...}) that the presentation
// layer turns into floating numbers, particles, sound and log lines.

import { TERRAIN, SKILLS, CLASSES, ENEMIES, STATUS_INFO, EQUIPMENT } from './data.js';
import { CAMPAIGN, MAP_W, MAP_H } from './maps.js';

let nextId = 1;

export function makeUnit(clsId, side, x, y, opts = {}) {
  const base = side === 'player' ? CLASSES[clsId] : ENEMIES[clsId];
  const level = opts.level ?? 1;
  const bonus = opts.bonus ?? {};
  const maxhp = base.hp + (level - 1) * 3 + (bonus.hp ?? 0);
  return {
    id: nextId++, cls: clsId, side, x, y,
    name: opts.name ?? base.name, role: base.role, glyph: base.glyph,
    color: base.color, dark: base.dark, weapon: base.weapon, desc: base.desc,
    level, xp: opts.xp ?? 0,
    maxhp, hp: opts.hp ?? maxhp,
    atk: base.atk + Math.floor((level - 1) * 0.8) + (bonus.atk ?? 0),
    def: base.def + Math.floor((level - 1) / 2) + (bonus.def ?? 0),
    spd: base.spd + (bonus.spd ?? 0),
    move: base.move + (bonus.move ?? 0),
    range: [...base.range], acc: base.acc + (bonus.acc ?? 0),
    eva: base.eva + (bonus.eva ?? 0), crit: base.crit + (bonus.crit ?? 0),
    skills: [...base.skills], cds: {}, gear: opts.gear ?? null,
    status: { poison: 0, burn: 0, stun: 0, root: 0, soaked: 0, marked: 0, shield: 0, taunt: 0, bless: 0, riposte: 0 },
    alive: true, moved: false, acted: false, facing: side === 'player' ? 1 : -1,
    boss: !!base.boss, elite: !!base.elite, xpValue: base.xp ?? 0, intent: null, phase: 1,
    renderX: x, renderY: y, flash: 0, deathT: 0,
  };
}

export class Battle {
  /**
   * @param mapIdx campaign index
   * @param squad persistent Warden templates [{cls,name,level,xp,bonus}]
   * @param boons Set of boon ids owned
   * @param rng seeded Rng
   */
  constructor(mapIdx, squad, boons, rng) {
    // mapIdx is a story-campaign index, or a generated map object (gen.js)
    this.map = typeof mapIdx === 'object' ? mapIdx : CAMPAIGN[mapIdx];
    this.mapIdx = typeof mapIdx === 'object' ? (mapIdx.diff ?? 0) : mapIdx;
    this.wave = this.map.endless ? 1 : 0;
    this.boons = boons;
    this.rng = rng;
    this.units = [];
    this.mines = [];           // {x,y,side}
    this.telegraphs = [];      // boss wave: {rows:[y..], fromId}
    this.round = 0;
    this.tide = 0;
    this.queue = [];           // unit ids still to act this round
    this.activeId = null;
    this.result = null;        // 'victory' | 'defeat'
    this.resultReason = '';
    this.stats = { kills: 0, damageDealt: 0, damageTaken: 0, heals: 0 };
    this.shrine = this.map.shrineAt
      ? { x: this.map.shrineAt[0], y: this.map.shrineAt[1], hp: this.map.shrineHp ?? 999, maxhp: this.map.shrineHp ?? 999 }
      : null;
    this.beacons = [];
    this.map.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === 'B') this.beacons.push({ x, y, lit: false });
    }));

    const bonus = {
      def: boons.has('plating') ? 2 : 0,
      move: boons.has('sails') ? 1 : 0,
      acc: (boons.has('eyes') ? 8 : 0) + (boons.has('keen') ? 6 : 0),
      crit: (boons.has('eyes') ? 8 : 0) + (boons.has('keen') ? 6 : 0),
      hp: boons.has('vitality') ? 8 : 0,
      spd: boons.has('swift') ? 2 : 0,
      atk: boons.has('power') ? 2 : 0,
    };
    squad.forEach((t, i) => {
      const [x, y] = this.map.spawns[i % this.map.spawns.length];
      const gear = EQUIPMENT.find((g) => g.id === t.gear) ?? null;
      const merged = { ...bonus, ...(t.bonus ?? {}) };
      if (gear) for (const [k, v] of Object.entries(gear.bonus)) merged[k] = (merged[k] ?? 0) + v;
      const u = makeUnit(t.cls, 'player', x, y, {
        name: t.name, level: t.level, xp: t.xp, bonus: merged, gear,
      });
      if (boons.has('aegis')) u.status.shield = 9;
      this.units.push(u);
    });
    if (this.map.keeperAt) {
      const k = makeUnit('keeper', 'keeper', this.map.keeperAt[0], this.map.keeperAt[1], { name: 'Old Tam' });
      this.units.push(k);
    }
    for (const [cls, x, y] of this.map.enemies) this.spawnEnemy(cls, x, y);
  }

  spawnEnemy(cls, x, y) {
    const u = makeUnit(cls, 'enemy', x, y);
    // Later maps hit harder. Generated maps carry their own scale
    // (chapter/node difficulty); story maps scale with campaign index.
    if (this.map.scale !== undefined) {
      u.maxhp += this.map.scale * 3; u.hp = u.maxhp;
      u.atk += Math.floor(this.map.scale / 2);
    } else {
      const scale = Math.max(0, this.mapIdx - 1);
      u.maxhp += scale * 2; u.hp = u.maxhp;
    }
    if (u.elite) u.status.shield = 12;
    this.units.push(u);
    return u;
  }

  /** Endless Tide: a fresh, stronger wave surfaces at the east edge. */
  spawnWave(events) {
    this.wave++;
    const pool = ['skitter', 'huskcrab', 'spitter', 'hound', 'acolyte', 'leech', 'jelly', 'knight', 'witch', 'kegcrab', 'reefgolem'];
    const count = Math.min(9, 3 + this.wave);
    for (let i = 0; i < count; i++) {
      const cls = pool[this.rng.int(0, Math.min(pool.length - 1, 2 + this.wave))];
      const spots = this.freeTilesNear({ x: 10, y: this.rng.int(1, 8) }, 1);
      if (!spots.length) continue;
      const u = this.spawnEnemy(cls, spots[0].x, spots[0].y);
      u.maxhp += this.wave * 2; u.hp = u.maxhp;
      u.atk += Math.floor(this.wave / 3);
      events.push({ type: 'summon', unit: u, x: u.x, y: u.y });
    }
    if (this.wave % 4 === 0) {
      const spots = this.freeTilesNear({ x: 9, y: 4 }, 1);
      if (spots.length) {
        const elite = this.spawnEnemy(['elite_crab', 'elite_witch', 'elite_knight'][this.wave / 4 % 3], spots[0].x, spots[0].y);
        events.push({ type: 'summon', unit: elite, x: elite.x, y: elite.y });
      }
    }
    events.push({ type: 'log', text: `♾ Wave ${this.wave} surfaces — the tide does not stop!` });
    events.push({ type: 'wave', wave: this.wave });
  }

  // ------------------------------------------------------------- board info
  charAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
    return this.map.rows[y][x];
  }
  terrainAt(x, y) {
    const ch = this.charAt(x, y);
    return ch ? TERRAIN[ch] : null;
  }
  flooded(x, y) {
    const t = this.terrainAt(x, y);
    return !!t && t.pass && t.elev < this.tide;
  }
  unitAt(x, y) {
    return this.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
  }
  byId(id) { return this.units.find((u) => u.id === id) ?? null; }
  get active() { return this.byId(this.activeId); }
  players() { return this.units.filter((u) => u.side === 'player' && u.alive); }
  enemies() { return this.units.filter((u) => u.side === 'enemy' && u.alive); }
  keeper() { return this.units.find((u) => u.side === 'keeper') ?? null; }
  dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  /** Bresenham line of sight; reef walls block, endpoints never do. */
  hasLos(x0, y0, x1, y1) {
    let dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx - dy, x = x0, y = y0;
    for (let guard = 0; guard < 64; guard++) {
      if (x === x1 && y === y1) return true;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
      if (x === x1 && y === y1) return true;
      const t = this.terrainAt(x, y);
      if (t?.blocks) return false;
    }
    return true;
  }

  moveCost(unit, x, y) {
    const t = this.terrainAt(x, y);
    if (!t || !t.pass) return Infinity;
    let cost = t.move;
    if (this.flooded(x, y) && !(unit.side === 'player' && this.boons.has('boots'))) cost += 1;
    if (['skitter', 'spitter', 'jelly', 'leech', 'hound'].includes(unit.cls)) cost = Math.min(cost, 2); // swimmers
    return cost;
  }

  /**
   * Dijkstra movement range. Allies can be passed through but not stopped on;
   * enemies and the shrine block entirely. Returns Map "x,y" -> {x,y,cost,path}.
   */
  reachable(unit, budget = unit.move) {
    const out = new Map();
    if (unit.status.root > 0) budget = 0;
    const key = (x, y) => `${x},${y}`;
    const best = new Map([[key(unit.x, unit.y), 0]]);
    const prev = new Map();
    const open = [{ x: unit.x, y: unit.y, cost: 0 }];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost);
      const cur = open.shift();
      if (cur.cost > (best.get(key(cur.x, cur.y)) ?? Infinity)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx, ny = cur.y + dy;
        const step = this.moveCost(unit, nx, ny);
        if (!Number.isFinite(step)) continue;
        const occ = this.unitAt(nx, ny);
        if (occ && occ.side !== unit.side) continue;
        if (this.shrine && this.shrine.x === nx && this.shrine.y === ny) continue;
        const cost = cur.cost + step;
        if (cost > budget) continue;
        if (cost < (best.get(key(nx, ny)) ?? Infinity)) {
          best.set(key(nx, ny), cost);
          prev.set(key(nx, ny), key(cur.x, cur.y));
          open.push({ x: nx, y: ny, cost });
        }
      }
    }
    for (const [k, cost] of best) {
      const [x, y] = k.split(',').map(Number);
      const occ = this.unitAt(x, y);
      if (occ && occ.id !== unit.id) continue; // cannot stop on anyone
      const path = [];
      let cur = k;
      while (cur) { const [px, py] = cur.split(',').map(Number); path.unshift({ x: px, y: py }); cur = prev.get(cur); }
      out.set(k, { x, y, cost, path });
    }
    return out;
  }

  /** Tiles a unit could target with a basic attack or skill from (fx,fy). */
  targetTiles(unit, skillId = null, fx = unit.x, fy = unit.y) {
    const skill = skillId ? SKILLS[skillId] : null;
    let [min, max] = skill ? skill.range : unit.range;
    const ranged = max > 1;
    if (ranged && this.terrainAt(fx, fy)?.id === 'perch') max += 1;
    const ignoresLos = skill && (skill.fx.includes('pierce') || unit.cls === 'bombardier');
    const tiles = [];
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const d = Math.abs(x - fx) + Math.abs(y - fy);
      if (d < min || d > max) continue;
      if (skill?.target === 'line' && x !== fx && y !== fy) continue;
      if (!ignoresLos && d > 1 && !this.hasLos(fx, fy, x, y)) continue;
      tiles.push({ x, y });
    }
    return tiles;
  }

  // ------------------------------------------------------------ combat maths
  /** Flat damage an attack would deal before crit, given it hits. */
  damageOf(att, def, skillId = null, powerScale = 1) {
    const skill = skillId ? SKILLS[skillId] : null;
    let raw = att.atk * (skill ? skill.power : 1) * powerScale;
    if (att.status.bless > 0) raw += 3;
    if (att.side === 'player' && this.boons.has('powder') && (att.cls === 'bombardier' || att.cls === 'tidecaller' || att.cls === 'stormcaller')) raw += 3;
    if (att.side === 'enemy' && def.status.marked > 0) raw += 4;
    if (skill?.fx.includes('snapsoaked') && def.status.soaked > 0) raw += 6;
    if (att.cls === 'skitter') {
      const pack = this.enemies().filter((u) => u.cls === 'skitter' && u.id !== att.id && this.dist(u, att) === 1).length;
      raw += pack * 2;
    }
    const terrainDef = this.terrainAt(def.x, def.y)?.def ?? 0;
    return Math.max(1, Math.round(raw) - def.def - terrainDef);
  }

  hitChance(att, def, skillId = null) {
    const skill = skillId ? SKILLS[skillId] : null;
    const d = this.dist(att, def);
    let hit = att.acc - def.eva - (this.terrainAt(def.x, def.y)?.eva ?? 0);
    if (att.status.bless > 0) hit += 10;
    if (this.terrainAt(att.x, att.y)?.id === 'perch') hit += 10;
    if (d > 1 && !skill?.fx.includes('pierce')) hit -= this.terrainAt(def.x, def.y)?.cover ?? 0;
    if (def.status.root > 0 || def.status.stun > 0) hit += 15;
    return Math.max(30, Math.min(100, hit));
  }

  /** The forecast panel: what will happen if att attacks def (basic or skill). */
  forecast(att, def, skillId = null) {
    const skill = skillId ? SKILLS[skillId] : null;
    if (skill && (skill.fx.includes('heal') || skill.target === 'ally')) {
      const amount = Math.round(att.atk * skill.power * (this.boons.has('lanterns') && att.side === 'player' ? 1.4 : 1));
      return { heal: amount, hit: 100, crit: 0, dmg: 0, counter: null, lethal: false };
    }
    const dmg = this.damageOf(att, def, skillId);
    const f = {
      hit: this.hitChance(att, def, skillId),
      crit: att.crit,
      dmg, critDmg: Math.ceil(dmg * 1.5),
      lethal: dmg >= def.hp + def.status.shield,
      counter: null,
    };
    // Counterattack: basic attacks only, defender alive, attacker in range.
    if (!skill && def.alive && def.status.stun === 0) {
      const d = this.dist(att, def);
      if (d >= def.range[0] && d <= def.range[1] && (d <= 1 || this.hasLos(def.x, def.y, att.x, att.y))) {
        const scale = def.status.riposte > 0 ? 1.5 : def.side === 'player' && this.boons.has('barbs') ? 1 : 0.5;
        f.counter = {
          hit: this.hitChance(def, att),
          dmg: this.damageOf(def, att, null, scale),
        };
      }
    }
    return f;
  }

  applyDamage(unit, amount, events, opts = {}) {
    if (!unit.alive || amount <= 0) return 0;
    let remaining = amount;
    if (unit.status.shield > 0 && !opts.pierceShield) {
      const absorbed = Math.min(unit.status.shield, remaining);
      unit.status.shield -= absorbed;
      remaining -= absorbed;
      if (absorbed > 0) events.push({ type: 'shieldhit', unit, amount: absorbed, x: unit.x, y: unit.y });
    }
    unit.hp -= remaining;
    unit.flash = 1;
    if (unit.side === 'player') this.stats.damageTaken += remaining;
    events.push({ type: 'damage', unit, amount, x: unit.x, y: unit.y, crit: !!opts.crit, source: opts.source });
    if (unit.hp <= 0) {
      unit.hp = 0; unit.alive = false; unit.deathT = 0.0001;
      events.push({ type: 'death', unit, x: unit.x, y: unit.y });
      events.push({ type: 'log', text: `${unit.name} ${unit.side === 'player' ? 'falls — the lantern dims' : 'is dragged back under'}!` });
      if (opts.killer && opts.killer.side === 'player') {
        this.stats.kills++;
        this.gainXp(opts.killer, unit.xpValue, events);
        if (this.boons.has('lifesteal') && opts.killer.alive) this.healUnit(opts.killer, 4, events, opts.killer);
      }
    }
    return remaining;
  }

  healUnit(unit, amount, events, source) {
    if (!unit.alive) return;
    const healed = Math.min(unit.maxhp - unit.hp, amount);
    unit.hp += healed;
    if (source?.side === 'player') this.stats.heals += healed;
    events.push({ type: 'heal', unit, amount: healed, x: unit.x, y: unit.y });
  }

  gainXp(unit, amount, events) {
    if (unit.side !== 'player' || amount <= 0) return;
    if (this.boons.has('scholar')) amount = Math.round(amount * 1.5);
    unit.xp += amount;
    events.push({ type: 'xp', unit, amount, x: unit.x, y: unit.y });
    while (unit.xp >= unit.level * 100) {
      unit.xp -= unit.level * 100;
      unit.level++;
      unit.maxhp += 3; unit.hp += 3; unit.atk += 1;
      if (unit.level % 2 === 0) unit.def += 1; else unit.spd += 1;
      events.push({ type: 'levelup', unit, x: unit.x, y: unit.y });
      events.push({ type: 'log', text: `${unit.name} reaches level ${unit.level}!` });
    }
  }

  addStatus(unit, id, turns, events) {
    if (!unit.alive) return;
    unit.status[id] = Math.max(unit.status[id], turns);
    events.push({ type: 'status', unit, status: id, x: unit.x, y: unit.y });
  }

  /** One strike (basic or skill-powered) from att onto def. Returns events. */
  strike(att, def, skillId, events, opts = {}) {
    att.facing = def.x >= att.x ? 1 : -1;
    const hit = this.hitChance(att, def, skillId);
    events.push({ type: 'attack', unit: att, target: def, skill: skillId, x: def.x, y: def.y });
    if (!this.rng.chance(hit)) {
      events.push({ type: 'miss', unit: def, x: def.x, y: def.y });
      events.push({ type: 'log', text: `${att.name} ${skillId ? `uses ${SKILLS[skillId].name} on` : 'attacks'} ${def.name} — misses (${hit}% to hit).` });
      return false;
    }
    const crit = this.rng.chance(att.crit);
    let dmg = this.damageOf(att, def, skillId, opts.powerScale ?? 1);
    if (crit) dmg = Math.ceil(dmg * 1.5);
    if (att.side === 'player') this.stats.damageDealt += dmg;
    this.applyDamage(def, dmg, events, { crit, killer: att, source: skillId ?? 'basic' });
    events.push({
      type: 'log',
      text: `${att.name} ${skillId ? SKILLS[skillId].name : 'hits'} ${def.name} for ${dmg}${crit ? ' — CRITICAL!' : ''}.`,
    });
    if (def.alive && att.side === 'player' && this.boons.has('venom') && this.rng.chance(35)) {
      this.addStatus(def, 'poison', 3, events);
    }
    if (def.alive && skillId) this.applySkillFx(att, def, SKILLS[skillId], events);
    if (def.alive && !skillId && att.side === 'player') this.gainXp(att, 6, events);
    return true;
  }

  /** Basic attack + possible counterattack. */
  basicAttack(att, def) {
    const events = [];
    const f = this.forecast(att, def);
    this.strike(att, def, null, events);
    if (def.alive && f.counter && this.dist(att, def) >= def.range[0] && this.dist(att, def) <= def.range[1]) {
      events.push({ type: 'log', text: `${def.name} counterattacks!` });
      const scale = def.status.riposte > 0 ? 1.5 : def.side === 'player' && this.boons.has('barbs') ? 1 : 0.5;
      // Counter uses its own hit roll but no further counter chain.
      const hit = this.hitChance(def, att);
      events.push({ type: 'attack', unit: def, target: att, skill: null, x: att.x, y: att.y, counter: true });
      if (this.rng.chance(hit)) {
        const dmg = this.damageOf(def, att, null, scale);
        if (def.side === 'player') this.stats.damageDealt += dmg;
        this.applyDamage(att, dmg, events, { killer: def, source: 'counter' });
        events.push({ type: 'log', text: `Counter hits ${att.name} for ${dmg}.` });
      } else {
        events.push({ type: 'miss', unit: att, x: att.x, y: att.y });
        events.push({ type: 'log', text: `Counter misses ${att.name}.` });
      }
    }
    att.acted = true;
    this.afterAction(events);
    return events;
  }

  applySkillFx(att, def, skill, events) {
    for (const fx of skill.fx) {
      const [kind, arg] = fx.split(':');
      if (kind === 'stun') this.addStatus(def, 'stun', 1, events);
      else if (kind === 'root') this.addStatus(def, 'root', 1, events);
      else if (kind === 'poison') this.addStatus(def, 'poison', 3, events);
      else if (kind === 'burn') this.addStatus(def, 'burn', 2, events);
      else if (kind === 'soaked') this.addStatus(def, 'soaked', 2, events);
      else if (kind === 'marked') this.addStatus(def, 'marked', 2, events);
      else if (kind === 'push') this.shove(def, Math.sign(def.x - att.x), Math.sign(def.y - att.y), Number(arg ?? 1), events);
      else if (kind === 'pull') this.shove(def, Math.sign(att.x - def.x), Math.sign(att.y - def.y), Number(arg ?? 1), events, att);
    }
  }

  /** Push/pull a unit tile by tile; slamming into a wall or unit hurts. */
  shove(unit, dx, dy, tiles, events, toward = null) {
    if (dx === 0 && dy === 0) return;
    // Prefer the dominant axis so diagonal shoves stay readable.
    if (dx !== 0 && dy !== 0) { if (Math.abs(unit.x - (toward?.x ?? unit.x)) >= Math.abs(unit.y - (toward?.y ?? unit.y))) dy = 0; else dx = 0; }
    for (let i = 0; i < tiles; i++) {
      const nx = unit.x + dx, ny = unit.y + dy;
      const t = this.terrainAt(nx, ny);
      const occ = this.unitAt(nx, ny);
      if (!t || !t.pass || occ || (this.shrine && this.shrine.x === nx && this.shrine.y === ny)) {
        events.push({ type: 'log', text: `${unit.name} slams into ${occ ? occ.name : 'the reef'}!` });
        this.applyDamage(unit, 3, events, { source: 'slam' });
        if (occ) this.applyDamage(occ, 3, events, { source: 'slam' });
        break;
      }
      unit.x = nx; unit.y = ny;
      events.push({ type: 'shove', unit, x: nx, y: ny });
      this.triggerMine(unit, events);
      if (!unit.alive) break;
    }
  }

  triggerMine(unit, events) {
    const i = this.mines.findIndex((m) => m.side !== unit.side && Math.abs(m.x - unit.x) + Math.abs(m.y - unit.y) <= 1);
    if (i < 0 || !unit.alive) return;
    const mine = this.mines.splice(i, 1)[0];
    events.push({ type: 'mineboom', x: mine.x, y: mine.y, unit });
    events.push({ type: 'log', text: `A tide mine detonates under ${unit.name}!` });
    this.applyDamage(unit, mine.dmg ?? 12, events, { source: 'mine' });
  }

  /**
   * Use a skill. target = {x, y, unit?}. Handles every target kind in data.js.
   * Dash is free (does not consume the action); everything else sets acted.
   */
  useSkill(unit, skillId, target) {
    const skill = SKILLS[skillId];
    const events = [];
    unit.cds[skillId] = unit.side === 'player' && this.boons.has('focus') && skill.cd > 0
      ? Math.max(1, skill.cd - 1) : skill.cd;
    events.push({ type: 'skillcast', unit, skill: skillId, x: target.x, y: target.y });
    events.push({ type: 'log', text: `${unit.name} uses ${skill.name}.` });

    if (skill.fx.includes('dash')) {
      unit.moved = false;
      events.push({ type: 'dash', unit, x: unit.x, y: unit.y });
      return events; // free action
    }
    unit.acted = true;

    if (skill.target === 'self' && skill.fx.some((f) => f.startsWith('shield'))) {
      const amt = Number(skill.fx.find((f) => f.startsWith('shield')).split(':')[1]);
      unit.status.shield += Math.round(amt * (unit.side === 'player' && this.boons.has('lanterns') ? 1.4 : 1));
      if (skill.fx.includes('taunt')) this.addStatus(unit, 'taunt', 2, events);
      if (skill.fx.includes('riposte')) this.addStatus(unit, 'riposte', 3, events);
      events.push({ type: 'shieldgain', unit, amount: amt, x: unit.x, y: unit.y });
    } else if (skill.target === 'ally') {
      const ally = target.unit;
      if (skill.fx.includes('heal')) {
        const amt = Math.round(unit.atk * skill.power * (unit.side === 'player' && this.boons.has('lanterns') ? 1.4 : 1));
        this.healUnit(ally, amt, events, unit);
        if (skill.fx.includes('cleanse')) { ally.status.poison = 0; ally.status.burn = 0; ally.status.stun = 0; }
        if (unit.side === 'player') this.gainXp(unit, 10, events);
      }
      const shieldFx = skill.fx.find((f) => f.startsWith('shield'));
      if (shieldFx) {
        const amt = Math.round(Number(shieldFx.split(':')[1]) * (unit.side === 'player' && this.boons.has('lanterns') ? 1.4 : 1));
        ally.status.shield += amt;
        events.push({ type: 'shieldgain', unit: ally, amount: amt, x: ally.x, y: ally.y });
      }
      if (skill.fx.includes('bless')) this.addStatus(ally, 'bless', 3, events);
    } else if (skill.target === 'line') {
      // Piercing harpoon: every enemy in the straight line takes the hit.
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      let x = unit.x + dx, y = unit.y + dy;
      const victims = [];
      while (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) {
        const occ = this.unitAt(x, y);
        if (occ && occ.side !== unit.side) victims.push(occ);
        if (this.terrainAt(x, y)?.blocks) break;
        x += dx; y += dy;
      }
      for (const v of victims) this.strike(unit, v, skillId, events);
      if (!victims.length) events.push({ type: 'log', text: 'The harpoon finds only water.' });
    } else if (skill.target === 'tile' && skill.fx.some((f) => f.startsWith('mine'))) {
      const mineFx = skill.fx.find((f) => f.startsWith('mine'));
      this.mines.push({ x: target.x, y: target.y, side: unit.side, dmg: Number(mineFx.split(':')[1] ?? 12) });
      events.push({ type: 'mineplant', x: target.x, y: target.y, unit });
    } else if (skill.target === 'tile') {
      // AoE plus-shape around the target tile (wave, powder lob).
      const cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
      events.push({ type: 'aoe', x: target.x, y: target.y, skill: skillId, unit });
      for (const [dx, dy] of cells) {
        const occ = this.unitAt(target.x + dx, target.y + dy);
        if (occ && occ.side !== unit.side) this.strike(unit, occ, skillId, events);
        else if (occ && occ.side === unit.side && skillId === 'lob') {
          events.push({ type: 'log', text: `${occ.name} is caught in the blast!` });
          this.applyDamage(occ, Math.max(1, Math.round(unit.atk * 0.5) - occ.def), events, { source: 'friendlyfire' });
        }
      }
    } else if (skill.target === 'self' && skill.aoe) {
      // Reef slam: everything adjacent.
      events.push({ type: 'aoe', x: unit.x, y: unit.y, skill: skillId, unit });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const occ = this.unitAt(unit.x + dx, unit.y + dy);
        if (occ && occ.side !== unit.side) this.strike(unit, occ, skillId, events);
      }
    } else if (skill.fx.includes('summon:2') || skill.fx.some((f) => f.startsWith('summon'))) {
      const spots = this.freeTilesNear(unit, 2);
      for (const s of spots) {
        const sk = this.spawnEnemy('skitter', s.x, s.y);
        events.push({ type: 'summon', unit: sk, x: s.x, y: s.y });
      }
      if (skill.fx.includes('tideup')) this.raiseTide(events, true);
      events.push({ type: 'log', text: 'The sea answers her call!' });
    } else if (skill.fx.includes('wavefront')) {
      const rows = [unit.y, unit.y + (unit.y < MAP_H - 1 ? 1 : -1)];
      this.telegraphs.push({ rows, fromId: unit.id });
      events.push({ type: 'telegraph', rows, unit });
      events.push({ type: 'log', text: 'The bell tolls — a wall of water is coming. Clear those rows!' });
    } else if (target.unit) {
      // Single-target enemy skill; flurry strikes twice.
      const hits = skill.fx.includes('double') ? 2 : 1;
      for (let i = 0; i < hits && target.unit.alive; i++) this.strike(unit, target.unit, skillId, events);
      if (skill.fx.includes('chain')) {
        // Chain lightning jumps to the nearest other foe within 2 tiles.
        const next = this.units
          .filter((u) => u.alive && u.side !== unit.side && u.id !== target.unit.id
            && Math.abs(u.x - target.unit.x) + Math.abs(u.y - target.unit.y) <= 2)
          .sort((a, b) => this.dist(a, target.unit) - this.dist(b, target.unit))[0];
        if (next) {
          events.push({ type: 'log', text: `ϟ Lightning chains to ${next.name}!` });
          events.push({ type: 'chain', unit, target: next, x: next.x, y: next.y });
          this.strike(unit, next, skillId, events, { powerScale: 0.67 });
        }
      }
    }
    if (unit.side === 'player') this.gainXp(unit, 4, events);
    this.afterAction(events);
    return events;
  }

  freeTilesNear(unit, count) {
    const out = [];
    for (let r = 1; r <= 3 && out.length < count; r++) {
      for (let y = unit.y - r; y <= unit.y + r && out.length < count; y++) {
        for (let x = unit.x - r; x <= unit.x + r && out.length < count; x++) {
          const t = this.terrainAt(x, y);
          if (t?.pass && !this.unitAt(x, y) && Math.abs(x - unit.x) + Math.abs(y - unit.y) === r) out.push({ x, y });
        }
      }
    }
    return out;
  }

  /** Move a unit along a path (already validated by reachable()). */
  moveUnit(unit, path) {
    const events = [];
    const dest = path[path.length - 1];
    if (dest.x !== unit.x) unit.facing = dest.x > unit.x ? 1 : -1;
    unit.x = dest.x; unit.y = dest.y;
    unit.moved = true;
    events.push({ type: 'move', unit, path, x: dest.x, y: dest.y });
    this.triggerMine(unit, events);
    this.afterAction(events);
    return events;
  }

  // -------------------------------------------------------------- turn flow
  raiseTide(events, forced = false) {
    if (this.tide >= this.map.tideMax) return;
    this.tide++;
    events.push({ type: 'tide', tide: this.tide });
    events.push({ type: 'log', text: `🌊 The tide rises to ${this.tide}! Low ground floods.` });
    for (const u of this.units) {
      if (!u.alive || !this.flooded(u.x, u.y)) continue;
      if (u.side === 'player' && this.boons.has('boots')) continue;
      if (['skitter', 'spitter', 'jelly', 'leech', 'hound'].includes(u.cls) || u.boss) continue; // swimmers
      const dmg = u.status.soaked > 0 ? 6 : 3;
      events.push({ type: 'log', text: `${u.name} is caught by the flood (${dmg}).` });
      this.applyDamage(u, dmg, events, { source: 'tide' });
    }
  }

  startRound() {
    const events = [];
    this.round++;
    events.push({ type: 'round', round: this.round });
    events.push({ type: 'log', text: `— Round ${this.round} · ${this.map.objectiveText} —` });
    const every = this.map.tideEvery + (this.boons.has('charts') ? 1 : 0);
    if (this.round > 1 && (this.round - 1) % every === 0) this.raiseTide(events);
    // Ember vents scorch whoever camps on them.
    for (const u of this.units) {
      const t = this.terrainAt(u.x, u.y);
      if (u.alive && t?.hazard) {
        events.push({ type: 'log', text: `♨ ${u.name} stands on an ember vent (${t.hazard})!` });
        this.applyDamage(u, t.hazard, events, { source: 'vent' });
      }
    }
    if (this.map.endless && this.round > 1 && this.enemies().length <= 2) this.spawnWave(events);
    // Shrine mends Wardens beside it; reinforcements surface.
    if (this.shrine) {
      for (const u of this.players()) {
        if (Math.abs(u.x - this.shrine.x) + Math.abs(u.y - this.shrine.y) <= 1) this.healUnit(u, 4, events, null);
      }
    }
    for (const r of this.map.reinforcements ?? []) {
      if (r.round !== this.round) continue;
      for (const [cls, x, y] of r.list) {
        let spot = { x, y };
        if (this.unitAt(x, y)) spot = this.freeTilesNear({ x, y }, 1)[0] ?? spot;
        const u = this.spawnEnemy(cls, spot.x, spot.y);
        events.push({ type: 'summon', unit: u, x: spot.x, y: spot.y });
      }
      events.push({ type: 'log', text: 'More shapes surface from the deep!' });
    }
    // Boss phase changes.
    for (const u of this.enemies()) {
      if (!u.boss) continue;
      const frac = u.hp / u.maxhp;
      const phase = frac <= 0.33 ? 3 : frac <= 0.66 ? 2 : 1;
      if (phase > u.phase) {
        u.phase = phase;
        u.atk += 2;
        events.push({ type: 'bossphase', unit: u, phase, x: u.x, y: u.y });
        events.push({ type: 'log', text: phase === 2 ? 'The Mother cracks — her tolling quickens (+2 attack)!' : 'ENRAGED — the bell screams (+2 attack)!' });
        this.raiseTide(events, true);
      }
    }
    // Initiative: speed order, Wardens win ties.
    this.queue = this.units
      .filter((u) => u.alive)
      .sort((a, b) => b.spd - a.spd || (a.side === 'player' ? -1 : 1) || a.id - b.id)
      .map((u) => u.id);
    this.afterAction(events);
    return events;
  }

  /**
   * Advance to the next activation. Returns {unit, events} or
   * {unit:null, events} when the round is over / battle ended.
   * Handles status ticks, stun skips, cooldowns and the boss wave.
   */
  nextActivation() {
    const events = [];
    while (this.queue.length) {
      const id = this.queue.shift();
      const u = this.byId(id);
      if (!u || !u.alive) continue;
      this.activeId = id;
      u.moved = false; u.acted = false;
      for (const k of Object.keys(u.cds)) if (u.cds[k] > 0) u.cds[k]--;
      // Boss wave crashes at the start of her activation.
      if (u.boss) {
        const waves = this.telegraphs.filter((t) => t.fromId === u.id);
        this.telegraphs = this.telegraphs.filter((t) => t.fromId !== u.id);
        for (const w of waves) {
          events.push({ type: 'wavecrash', rows: w.rows, unit: u });
          events.push({ type: 'log', text: '🌊 The wall of water crashes through!' });
          for (const victim of this.units) {
            if (!victim.alive || victim.side === 'enemy' || !w.rows.includes(victim.y)) continue;
            const dmg = Math.max(1, Math.round(u.atk * 1.2) - victim.def);
            this.applyDamage(victim, dmg, events, { killer: u, source: 'bellwave' });
            if (victim.alive) this.shove(victim, -1, 0, 1, events);
          }
        }
      }
      if (u.status.poison > 0) { this.applyDamage(u, 4, events, { source: 'poison' }); u.status.poison--; }
      if (u.alive && u.status.burn > 0) { this.applyDamage(u, 3, events, { source: 'burn' }); u.status.burn--; }
      if (u.alive && u.side === 'player' && this.boons.has('second')) this.healUnit(u, 3, events, null);
      for (const s of ['soaked', 'marked', 'taunt', 'bless', 'riposte']) if (u.status[s] > 0) u.status[s]--;
      if (!u.alive) { this.afterAction(events); continue; }
      if (u.status.stun > 0) {
        u.status.stun = 0;
        events.push({ type: 'log', text: `${u.name} is stunned and loses the activation.` });
        events.push({ type: 'stunned', unit: u, x: u.x, y: u.y });
        this.afterAction(events);
        if (this.result) return { unit: null, events };
        continue;
      }
      if (u.status.root > 0) { u.status.root = 0; u.moved = true; }
      return { unit: u, events };
    }
    this.activeId = null;
    return { unit: null, events };
  }

  /** End the active unit's activation: beacon capture, objective checks. */
  endActivation(unit) {
    const events = [];
    const beacon = this.beacons.find((b) => !b.lit && b.x === unit.x && b.y === unit.y);
    if (beacon && unit.side === 'player') {
      beacon.lit = true;
      events.push({ type: 'beacon', x: beacon.x, y: beacon.y, unit });
      events.push({ type: 'log', text: `🔥 ${unit.name} lights a tide beacon! (${this.beacons.filter((b) => b.lit).length}/${this.beacons.length})` });
      this.gainXp(unit, 25, events);
    }
    this.afterAction(events);
    return events;
  }

  /** Objective / win / lose checks after anything changes. */
  afterAction(events) {
    if (this.result) return;
    const players = this.players();
    const enemies = this.enemies();
    const keeper = this.keeper();
    if (keeper && !keeper.alive) return this.finish('defeat', 'Old Tam was taken by the deep.', events);
    if (this.shrine && this.map.objective === 'defend' && this.shrine.hp <= 0) {
      return this.finish('defeat', 'The shrine lantern went dark, and the causeway with it.', events);
    }
    if (!players.length) return this.finish('defeat', 'Every lantern went out.', events);
    const obj = this.map.objective;
    if (obj === 'endless') return; // only defeat ends the endless tide
    const pendingReinf = (this.map.reinforcements ?? []).some((r) => r.round > this.round);
    if (obj === 'survive' && this.round > (this.map.defendRounds ?? 6)) {
      return this.finish('victory', 'Dawn. The lanterns outlasted the tide.', events);
    }
    if (!enemies.length && !pendingReinf && this.round > 0) {
      return this.finish('victory', 'The Hollow Tide is broken here.', events);
    }
    if ((obj === 'rout' || obj === 'boss') && !enemies.length) {
      return this.finish('victory', obj === 'boss' ? 'The bell is silent. The archipelago sleeps dry.' : 'The sandbar is quiet again.', events);
    }
    if (obj === 'boss' && !enemies.some((u) => u.boss)) {
      return this.finish('victory', 'The Mother of Tides sinks, tolling once, far below.', events);
    }
    if (obj === 'seize' && this.beacons.every((b) => b.lit)) {
      return this.finish('victory', 'Both beacons burn. The channel is safe.', events);
    }
    if (obj === 'escort' && keeper && this.shrine &&
        Math.abs(keeper.x - this.shrine.x) + Math.abs(keeper.y - this.shrine.y) <= 1) {
      return this.finish('victory', 'Old Tam lights the shrine with shaking hands. It holds.', events);
    }
    if (obj === 'defend' && this.round > (this.map.defendRounds ?? 6)) {
      return this.finish('victory', 'Dawn. The lantern still burns.', events);
    }
  }

  finish(result, reason, events) {
    this.result = result;
    this.resultReason = reason;
    events.push({ type: 'battleend', result, reason });
    events.push({ type: 'log', text: result === 'victory' ? `🏆 Victory — ${reason}` : `💀 Defeat — ${reason}` });
  }

  /** An enemy smashing the defend-objective shrine. */
  attackShrine(unit) {
    const events = [];
    const dmg = Math.max(1, unit.atk - 3);
    this.shrine.hp -= dmg;
    events.push({ type: 'attack', unit, target: null, skill: null, x: this.shrine.x, y: this.shrine.y });
    events.push({ type: 'damage', unit: null, amount: dmg, x: this.shrine.x, y: this.shrine.y, source: 'shrine' });
    events.push({ type: 'log', text: `${unit.name} smashes the shrine lantern (${Math.max(0, this.shrine.hp)}/${this.shrine.maxhp} HP left)!` });
    unit.acted = true;
    this.afterAction(events);
    return events;
  }

  /** Tiles any enemy could attack next activation (danger-zone overlay). */
  threatTiles() {
    const threat = new Set();
    for (const e of this.enemies()) {
      const reach = this.reachable(e);
      for (const cell of reach.values()) {
        for (const t of this.targetTiles(e, null, cell.x, cell.y)) threat.add(`${t.x},${t.y}`);
      }
    }
    return threat;
  }

  statusList(unit) {
    return Object.entries(unit.status)
      .filter(([k, v]) => v > 0 && STATUS_INFO[k])
      .map(([k, v]) => ({ id: k, turns: v, ...STATUS_INFO[k] }));
  }
}
