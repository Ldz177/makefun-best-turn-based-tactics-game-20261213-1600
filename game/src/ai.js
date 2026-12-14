// Enemy AI for the Hollow Tide — and Old Tam's escort pathing.
// The AI scores every (destination tile x action) pair it can reach this
// activation: expected damage, kill value, target priority (Menders and the
// Keeper first, the nearly-dead finished off), counterattack risk, cover and
// high ground, flood danger, and how many Wardens could hit it back. Skills
// are scored on their own terms (heal the hurt, curse the unmarked, slam a
// cluster, toll the bell when two Wardens share rows). It is not optimal —
// it is legible: intents shown to the player are what it actually wants.

import { SKILLS } from './data.js';

function targetValue(battle, u) {
  let v = 0;
  if (u.cls === 'mender') v += 9;          // kill the healer first
  if (u.side === 'keeper') v += 15;        // the escort is the objective
  if (u.cls === 'tidecaller' || u.cls === 'bombardier' || u.cls === 'stormcaller' || u.cls === 'oracle') v += 4;
  if (u.cls === 'engineer') v += 3;
  v += (1 - u.hp / u.maxhp) * 12;          // finish the wounded
  if (u.status.marked > 0) v += 3;
  return v;
}

/** Rough expected incoming damage if a unit ends its activation on (x,y). */
function exposure(battle, unit, x, y) {
  let risk = 0;
  for (const p of battle.players()) {
    const d = Math.abs(p.x - x) + Math.abs(p.y - y);
    if (d <= p.move + p.range[1]) risk += Math.max(1, p.atk - unit.def) * 0.55;
  }
  return risk;
}

function tileScore(battle, unit, x, y) {
  const t = battle.terrainAt(x, y);
  let s = 0;
  if (t) {
    s += (t.cover ?? 0) * 0.12;
    s += (t.def ?? 0) * 2;
    if (t.id === 'perch' && unit.range[1] > 1) s += 5;
  }
  const swimmer = ['skitter', 'spitter', 'jelly', 'leech', 'hound'].includes(unit.cls) || unit.boss;
  if (battle.flooded(x, y) && !swimmer) s -= 16;
  if (t?.hazard) s -= 12;
  if (battle.telegraphs.some((tg) => tg.rows.includes(y)) && unit.side !== 'enemy') s -= 30;
  s -= exposure(battle, unit, x, y) * (unit.hp < unit.maxhp * 0.35 ? 0.5 : 0.28);
  return s;
}

/** Score one candidate action taken from (x,y). Returns null if illegal. */
function actionScore(battle, unit, x, y, action) {
  const saved = { x: unit.x, y: unit.y };
  unit.x = x; unit.y = y;
  let score = null;
  try {
    if (action.type === 'wait') {
      score = 0;
    } else if (action.type === 'shrine') {
      score = 20 + (battle.shrine.hp < 25 ? 14 : 0);
    } else if (action.type === 'attack') {
      const def = action.target;
      const f = battle.forecast(unit, def);
      score = f.dmg * (f.hit / 100) + targetValue(battle, def);
      if (f.lethal) score += 26;
      if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 0.7;
    } else if (action.type === 'skill') {
      const skill = SKILLS[action.skillId];
      const def = action.target;
      if (skill.fx.includes('heal')) {
        const missing = def.maxhp - def.hp;
        score = missing > 6 ? Math.min(missing, unit.atk * skill.power) * 0.9 : -5;
      } else if (skill.fx.includes('wavefront')) {
        const rows = [unit.y, unit.y + 1];
        const caught = battle.players().filter((p) => rows.includes(p.y)).length;
        score = caught >= 2 ? 30 + caught * 6 : caught === 1 ? 10 : -8;
      } else if (skill.fx.some((f) => f.startsWith('summon'))) {
        score = battle.enemies().length <= 3 ? 26 : 6;
      } else if (skill.aoe && skill.target === 'self') {
        const adj = battle.players().filter((p) => battle.dist(p, unit) === 1);
        score = adj.length ? adj.reduce((s, p) => s + battle.damageOf(unit, p, action.skillId) * 0.85 + targetValue(battle, p) * 0.5, 4) : null;
      } else if (def) {
        const f = battle.forecast(unit, def, action.skillId);
        score = f.dmg * (f.hit / 100) + targetValue(battle, def) + 3;
        if (f.lethal) score += 26;
        if (skill.fx.includes('poison') && def.status.poison === 0) score += 7;
        if (skill.fx.includes('marked') && def.status.marked === 0) score += 8;
        if (skill.fx.includes('stun')) score += 9;
        if (skill.fx.some((fx) => fx.startsWith('pull')) && battle.flooded(unit.x, unit.y)) score += 6;
      }
    }
  } finally {
    unit.x = saved.x; unit.y = saved.y;
  }
  return score;
}

/** All legal actions for a unit standing on (x,y). */
function legalActions(battle, unit, x, y) {
  const actions = [{ type: 'wait' }];
  const foes = battle.units.filter((u) => u.alive && u.side !== 'enemy');
  // Taunt: a bulwarked Warden adjacent to the destination must be targeted.
  const taunter = battle.players().find(
    (p) => p.status.taunt > 0 && Math.abs(p.x - x) + Math.abs(p.y - y) === 1,
  );
  const inRange = (range, tx, ty) => {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    let max = range[1];
    if (max > 1 && battle.terrainAt(x, y)?.id === 'perch') max += 1;
    return d >= range[0] && d <= max && (d <= 1 || battle.hasLos(x, y, tx, ty));
  };
  for (const foe of foes) {
    if (taunter && foe.id !== taunter.id) continue;
    if (inRange(unit.range, foe.x, foe.y)) actions.push({ type: 'attack', target: foe });
  }
  if (battle.shrine && battle.map.objective === 'defend' && !taunter &&
      Math.abs(battle.shrine.x - x) + Math.abs(battle.shrine.y - y) === 1) {
    actions.push({ type: 'shrine' });
  }
  for (const skillId of unit.skills) {
    if ((unit.cds[skillId] ?? 0) > 0) continue;
    const skill = SKILLS[skillId];
    if (skill.target === 'self') {
      actions.push({ type: 'skill', skillId, target: unit, x, y });
    } else if (skill.target === 'ally') {
      for (const ally of battle.enemies()) {
        if (inRange(skill.range, ally.x, ally.y)) actions.push({ type: 'skill', skillId, target: ally });
      }
    } else if (skill.target === 'enemy') {
      for (const foe of foes) {
        if (taunter && foe.id !== taunter.id) continue;
        if (inRange(skill.range, foe.x, foe.y)) actions.push({ type: 'skill', skillId, target: foe });
      }
    }
  }
  return actions;
}

/**
 * Plan a full enemy activation: {path, action}. The presentation layer
 * animates the path, then executes the action through the engine.
 */
export function planEnemyActivation(battle, unit) {
  const reach = battle.reachable(unit);
  const foes = battle.units.filter((u) => u.alive && u.side !== 'enemy');
  const objectiveTile = battle.map.objective === 'defend' && battle.shrine
    ? battle.shrine
    : foes.length ? foes.reduce((a, b) => (battle.dist(unit, a) < battle.dist(unit, b) ? a : b)) : unit;
  let best = null;
  for (const cell of reach.values()) {
    const base = tileScore(battle, unit, cell.x, cell.y);
    // Shaping: prefer ending closer to the fight when nothing is in range.
    const closing = -Math.abs(objectiveTile.x - cell.x) - Math.abs(objectiveTile.y - cell.y);
    for (const action of legalActions(battle, unit, cell.x, cell.y)) {
      const s = actionScore(battle, unit, cell.x, cell.y, action);
      if (s === null) continue;
      const total = base + s + (action.type === 'wait' ? closing * 1.6 : closing * 0.15)
        + battle.rng.next() * 0.6;
      if (!best || total > best.total) best = { total, cell, action };
    }
  }
  if (!best) return { path: [{ x: unit.x, y: unit.y }], action: { type: 'wait' } };
  return { path: best.cell.path, action: best.action };
}

/** What this enemy most wants to do — shown as its intent badge. */
export function enemyIntent(battle, unit) {
  const foes = battle.units.filter((u) => u.alive && u.side !== 'enemy');
  if (!foes.length) return null;
  const healSkill = unit.skills.find((s) => SKILLS[s].fx.includes('heal') && (unit.cds[s] ?? 0) === 0);
  if (healSkill) {
    const hurt = battle.enemies().filter((u) => u.hp < u.maxhp * 0.55).sort((a, b) => a.hp - b.hp)[0];
    if (hurt) return { icon: '✚', text: `Mend ${hurt.name}`, targetId: hurt.id };
  }
  if (battle.map.objective === 'defend' && battle.shrine && battle.dist(unit, battle.shrine) <= unit.move + 1) {
    return { icon: '🔥', text: 'Smash the shrine', targetId: null };
  }
  const target = [...foes].sort((a, b) =>
    (targetValue(battle, b) - battle.dist(unit, b) * 1.2) - (targetValue(battle, a) - battle.dist(unit, a) * 1.2))[0];
  const skill = unit.skills.find((s) => (unit.cds[s] ?? 0) === 0 && SKILLS[s].target === 'enemy');
  return {
    icon: skill ? SKILLS[skill].icon : '⚔',
    text: `${skill ? SKILLS[skill].name : 'Attack'} ${target.name}`,
    targetId: target.id,
  };
}

export function refreshIntents(battle) {
  for (const e of battle.enemies()) e.intent = enemyIntent(battle, e);
}

/** Old Tam shuffles toward the shrine, avoiding flood and claws. */
export function planKeeperActivation(battle, keeper) {
  const shrine = battle.shrine;
  if (!shrine) return { path: [{ x: keeper.x, y: keeper.y }] };
  const reach = battle.reachable(keeper);
  let best = null;
  for (const cell of reach.values()) {
    let score = -(Math.abs(shrine.x - cell.x) + Math.abs(shrine.y - cell.y)) * 10;
    score += tileScore(battle, keeper, cell.x, cell.y) * 0.6;
    for (const e of battle.enemies()) {
      const d = Math.abs(e.x - cell.x) + Math.abs(e.y - cell.y);
      if (d <= 2) score -= (3 - d) * 7;
    }
    if (!best || score > best.score) best = { score, cell };
  }
  return { path: best ? best.cell.path : [{ x: keeper.x, y: keeper.y }] };
}
