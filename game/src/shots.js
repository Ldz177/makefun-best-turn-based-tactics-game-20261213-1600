// Screenshot scenes behind ?shot=battle|campaign|tide|boss.
// Each scene builds a real campaign and a real battle through the same code
// paths a player uses, then plays the position forward to a representative
// mid-fight moment (damage taken, statuses up, tide risen, forecasts open)
// so the frame is exactly what the game looks like in play. Nothing is
// composited; the renderer draws it all.

import { BOONS, WARDEN_NAMES } from './data.js';

function fullSquad(levels = [3, 3, 2, 3, 2, 2]) {
  return ['warden', 'harpooner', 'tidecaller', 'mender', 'runner', 'bombardier']
    .map((cls, i) => ({ cls, name: WARDEN_NAMES[cls], level: levels[i], xp: 40 }));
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
  battle.queue = rest.slice(0, 8).map((u) => u.id);
}

export function stageShot(name, seed, ctx) {
  const { G, ui, startBattle, gotoCampaign, freshCampaign, present,
    refreshBattleUi, computeMoveTiles, setMode, updateHover, refreshIntents } = ctx;

  if (name === 'campaign') {
    G.campaign = freshCampaign(seed);
    G.campaign.progress = 3;
    G.campaign.squad = fullSquad();
    G.campaign.boons = [BOONS[0], BOONS[3]];
    G.campaign.stats.kills = 23;
    gotoCampaign();
    return;
  }

  const mapIdx = name === 'tide' ? 2 : name === 'boss' ? 5 : 4;
  G.campaign = freshCampaign(seed);
  G.campaign.progress = mapIdx;
  G.campaign.squad = fullSquad();
  G.campaign.boons = [BOONS[0], BOONS[4]];
  startBattle(mapIdx);
  G.battleToken++;               // freeze the auto-advance; we stage by hand
  G.busy = false;
  ui.el.banner.classList.add('hidden');
  const battle = G.battle;
  ui.clearLog();

  if (name === 'battle') {
    // The Sunken Choir, round 3: Miren the Tidecaller lines up a Breaker
    // Wave on the Reef Golem and the soaked Husk Crab beside it.
    battle.round = 3; battle.tide = 1;
    place(battle, 'warden', 6, 4, 0.68).status.shield = 8;
    place(battle, 'harpooner', 5, 8, 0.9);
    const miren = place(battle, 'tidecaller', 6, 5, 0.85);
    place(battle, 'mender', 4, 5, 1);
    place(battle, 'runner', 6, 6, 0.62).status.poison = 2;
    place(battle, 'bombardier', 3, 8, 0.8);
    place(battle, 'reefgolem', 8, 4, 0.7);
    place(battle, 'huskcrab', 8, 5, 0.55).status.soaked = 2;
    place(battle, 'skitter', 8, 2, 0.6);
    place(battle, 'spitter', 11, 4, 1);
    place(battle, 'acolyte', 10, 2, 0.8);
    setActive(battle, miren);
    refreshIntents(battle);
    ui.logLine('— Round 3 · Silence the choir — rout them all —');
    ui.logLine('Sella pins the Skitter to the reef for 9.');
    ui.logLine('Venom Eel spits at Pip — poisoned!');
    ui.logLine('Bram raises his Bulwark. Adjacent horrors must face him.');
    ui.logLine('◉ Drowned Acolyte intends: Black Mend Reef Golem');
    computeMoveTiles();
    setMode('skill:wave');
    updateHover({ x: 8, y: 4 });
    G.floaters.push({ x: 7.5 * 64, y: 3 * 64 + 8, text: '-9', color: '#ff8a7a', big: false, life: 30, delay: 0 });
    G.floaters.push({ x: 8.5 * 64, y: 6 * 64 - 4, text: '💧 SOAKED', color: '#57c7ff', big: false, life: 30, delay: 0 });
    refreshBattleUi();
    updateHover({ x: 8, y: 4 });
    return;
  }

  if (name === 'tide') {
    // Beacon Reef, round 5: the tide has taken the sandbars, one beacon
    // burns, and Hask lobs powder onto the coral where horrors cluster.
    battle.round = 5; battle.tide = 2;
    battle.beacons[0].lit = true;
    place(battle, 'warden', 4, 4, 0.75);
    place(battle, 'harpooner', 3, 5, 1);
    place(battle, 'tidecaller', 7, 6, 0.8);
    place(battle, 'mender', 4, 6, 0.9);
    place(battle, 'runner', 6, 5, 0.7);
    const hask = place(battle, 'bombardier', 5, 4, 0.88);
    place(battle, 'huskcrab', 8, 4, 0.8);
    place(battle, 'skitter', 8, 3, 1);
    place(battle, 'spitter', 6, 1, 0.65);
    place(battle, 'acolyte', 10, 5, 1);
    place(battle, 'skitter', 9, 6, 0.5);
    setActive(battle, hask);
    refreshIntents(battle);
    ui.logLine('— Round 5 · Light both tide beacons —');
    ui.logLine('🌊 The tide rises to 2! Low ground floods.');
    ui.logLine('Pip lights a tide beacon! (1/2)');
    ui.logLine('The shallows are gone. Only coral, perches and beacons stand dry.');
    computeMoveTiles();
    setMode('skill:lob');
    updateHover({ x: 8, y: 4 });
    ui.showBanner('🌊 THE TIDE RISES', 'Tide 2/2 — the sandbars are gone', 60000);
    refreshBattleUi();
    updateHover({ x: 8, y: 4 });
    return;
  }

  // boss: the Mother of Tides, cracked and tolling — two rows telegraphed,
  // Skitters summoned, Bram deciding where to stand.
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
  battle.telegraphs.push({ rows: [4, 5], fromId: mother.id });
  setActive(battle, bram);
  refreshIntents(battle);
  ui.logLine('— Round 6 · Silence the Mother of Tides —');
  ui.logLine('♩ The bell cracks — her tolling quickens (+2 attack)!');
  ui.logLine('The sea answers her call! Skitters surface.');
  ui.logLine('The bell tolls — a wall of water is coming. Clear those rows!');
  computeMoveTiles();
  setMode('idle');
  updateHover({ x: 9, y: 4 });
  refreshBattleUi();
  updateHover({ x: 9, y: 4 });
  void present;
}
