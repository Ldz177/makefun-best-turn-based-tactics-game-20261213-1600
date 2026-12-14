// Screenshot scenes behind ?shot=grand|battle|gear|boss.
// Each scene builds a real campaign and a real battle through the same code
// paths a player uses, then plays the position forward to a representative
// mid-fight moment so the frame is exactly what the game looks like in
// play. Nothing is composited; the renderer draws it all. Scenes: the
// 72-node Grand Campaign, new classes vs new horrors on a generated
// Ember Reef node, the equipment draft, and the Mother of Tides boss.

import { BOONS, WARDEN_NAMES } from './data.js';
import { genCampaign } from './gen.js';

function fullSquad(levels = [3, 3, 2, 3, 2, 2]) {
  return ['warden', 'harpooner', 'tidecaller', 'mender', 'runner', 'bombardier']
    .map((cls, i) => ({ cls, name: WARDEN_NAMES[cls], level: levels[i], xp: 40, gear: null }));
}

function place(battle, cls, x, y, hpFrac = 1) {
  const u = battle.units.find((unit) => unit.cls === cls && unit.alive);
  if (!u) return null;
  u.x = x; u.y = y; u.renderX = x; u.renderY = y;
  u.hp = Math.max(1, Math.round(u.maxhp * hpFrac));
  return u;
}

function setActive(battle, unit) {
  battle.activeId = unit.id;
  const rest = battle.units.filter((u) => u.alive && u.id !== unit.id)
    .sort((a, b) => b.spd - a.spd);
  battle.queue = rest.slice(0, 10).map((u) => u.id);
}

function stagedCampaign(seed) {
  return (freshCampaign) => {
    const c = freshCampaign(seed);
    c.progress = 3;
    c.squad = fullSquad();
    c.squad[0].gear = 'g7'; c.squad[1].gear = 'g3';
    c.boons = [BOONS[0], BOONS[3], BOONS[12]];
    c.stats.kills = 87;
    c.grandDone = genCampaign(seed).slice(0, 23).map((n) => n.id);
    c.endlessBest = 6;
    c.lineup = ['stormcaller', 'duelist', 'engineer', 'oracle', 'warden', 'mender'];
    c.roster = {
      stormcaller: { level: 4, xp: 60, gear: 'g5' },
      duelist: { level: 4, xp: 20, gear: 'g19' },
      engineer: { level: 3, xp: 80, gear: 'g21' },
      oracle: { level: 3, xp: 40, gear: 'g17' },
      warden: { level: 4, xp: 10, gear: 'g7' },
      mender: { level: 4, xp: 90, gear: 'g18' },
    };
    return c;
  };
}

export function stageShot(name, seed, ctx) {
  const { G, ui, startBattle, gotoCampaign, freshCampaign, present,
    refreshBattleUi, computeMoveTiles, setMode, updateHover, refreshIntents,
    draftGear } = ctx;
  const campaign = stagedCampaign(seed)(freshCampaign);

  if (name === 'grand' || name === 'campaign') {
    G.campaign = campaign;
    gotoCampaign('grand');
    return;
  }

  if (name === 'gear') {
    G.campaign = campaign;
    gotoCampaign('grand');
    G.battleCtx = { kind: 'grand', map: null, mapIdx: null };
    draftGear();
    return;
  }

  if (name === 'battle' || name === 'tide') {
    // A generated Ember Reef node: the four new classes vs new horrors.
    G.campaign = campaign;
    const map = genCampaign(seed)[4 * 9 + 4]; // chapter 5, node 5
    startBattle(map, 'grand');
    G.battleToken++;
    G.busy = false;
    ui.el.banner.classList.add('hidden');
    const battle = G.battle;
    ui.clearLog();
    battle.round = 4; battle.tide = 1;
    const vex = place(battle, 'stormcaller', 5, 4, 0.85);
    place(battle, 'duelist', 6, 6, 0.7).status.riposte = 2;
    place(battle, 'engineer', 4, 6, 0.9);
    place(battle, 'oracle', 4, 3, 1).status.bless = 2;
    place(battle, 'warden', 6, 4, 0.66).status.shield = 9;
    place(battle, 'mender', 3, 5, 0.92);
    // stage the six new horrors at fixed spots, whatever the seed rolled
    for (const u of battle.enemies()) { u.alive = false; u.hp = 0; u.deathT = 1; }
    const stage = [['knight', 8, 4, 0.72], ['kegcrab', 8, 6, 0.8], ['witch', 10, 3, 0.9],
      ['hound', 9, 6, 0.6], ['jelly', 10, 5, 1], ['leech', 9, 2, 0.75]];
    for (const [cls, x, y, frac] of stage) {
      const u = battle.spawnEnemy(cls, x, y);
      u.renderX = x; u.renderY = y;
      u.hp = Math.max(1, Math.round(u.maxhp * frac));
      if (cls === 'knight') u.status.soaked = 2;
    }
    setActive(battle, vex);
    refreshIntents(battle);
    ui.logLine(`— Round 4 · ${map.objectiveText} —`);
    ui.logLine('Cato lunges — the Drowned Knight is Rooted!');
    ui.logLine('Nell plants a sentry mine in the shallows.');
    ui.logLine('Sybil blesses Vex. The storm gathers…');
    computeMoveTiles();
    setMode('skill:chain');
    updateHover({ x: 8, y: 4 });
    G.floaters.push({ x: 7.5 * 64, y: 3 * 64 + 8, text: 'ϟ CHAIN!', color: '#ffe97a', big: true, life: 30, delay: 0 });
    refreshBattleUi();
    updateHover({ x: 8, y: 4 });
    void present;
    return;
  }

  // boss: the Mother of Tides, cracked and tolling — two rows telegraphed,
  // Skitters summoned, Bram deciding where to stand.
  G.campaign = campaign;
  G.campaign.squad = fullSquad();
  startBattle(5, 'story');
  G.battleToken++;
  G.busy = false;
  ui.el.banner.classList.add('hidden');
  const battle = G.battle;
  ui.clearLog();
  battle.round = 6; battle.tide = 1;
  const bram = place(battle, 'warden', 6, 6, 0.72);
  bram.status.shield = 10;
  place(battle, 'harpooner', 2, 5, 0.85);
  place(battle, 'tidecaller', 5, 3, 0.66);
  place(battle, 'mender', 4, 6, 0.92);
  place(battle, 'runner', 7, 4, 0.58).status.soaked = 1;
  place(battle, 'bombardier', 3, 7, 0.8);
  const mother = place(battle, 'mother', 9, 4, 0.63);
  mother.phase = 2;
  place(battle, 'acolyte', 10, 2, 0.7);
  place(battle, 'huskcrab', 8, 7, 0.8);
  place(battle, 'skitter', 7, 3, 1);
  const summoned = battle.spawnEnemy('skitter', 9, 6);
  summoned.renderX = 9; summoned.renderY = 6;
  const elite = battle.spawnEnemy('elite_witch', 10, 7);
  elite.renderX = 10; elite.renderY = 7;
  battle.telegraphs.push({ rows: [4, 5], fromId: mother.id });
  setActive(battle, bram);
  refreshIntents(battle);
  ui.logLine('— Round 6 · Silence the Mother of Tides —');
  ui.logLine('♩ The bell cracks — her tolling quickens (+2 attack)!');
  ui.logLine('👑 The Choir Mother surfaces beside her!');
  ui.logLine('The bell tolls — a wall of water is coming. Clear those rows!');
  computeMoveTiles();
  setMode('idle');
  updateHover({ x: 9, y: 4 });
  refreshBattleUi();
  updateHover({ x: 9, y: 4 });
  void present;
}
