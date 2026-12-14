// TIDEBOUND — main: campaign flow (6 story maps, 72-node Grand Campaign,
// daily seed, endless waves, skirmishes), battle turn scheduling, input
// (mouse + keyboard), animation loop, and turning engine events into
// particles, floating numbers, sound and log lines. Rules live in
// engine.js, generation in gen.js, enemy brains in ai.js, drawing in
// render.js, DOM panels in ui.js.

import { Battle } from './engine.js';
import { planEnemyActivation, planKeeperActivation, refreshIntents } from './ai.js';
import { CLASSES, SKILLS, BOONS, EQUIPMENT, WARDEN_NAMES } from './data.js';
import { CAMPAIGN, MAP_W, MAP_H } from './maps.js';
import { genCampaign, genDaily, genEndless, genSkirmish, dailySeed, verifyAll } from './gen.js';
import { Rng } from './rng.js';
import { drawBoard, drawSeascape, drawArchipelago, TILE } from './render.js';
import * as ui from './ui.js';
import { ensureAudio, sfx, muted, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (id) => document.getElementById(id);

const G = {
  screen: 'title',
  campaign: null,
  battle: null,
  battleCtx: null,         // {kind: story|grand|daily|endless|skirmish, map}
  campMode: 'story',
  grandNodes: null,
  battleToken: 0,
  mode: 'idle',            // idle | attack | skill:<id>
  hover: null,
  cursor: null,
  busy: false,
  particles: [],
  floaters: [],
  shake: 0,
  dangerOn: false,
  dangerSet: null,
  moveTiles: null,
  targetTiles: [],
  aoeTiles: [],
  pathPreview: [],
  undo: null,
  time: 0,
  shotMode: false,
};
window.__tidebound = G;

// ------------------------------------------------------------------ scaling
function fitStage() {
  const s = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  ui.el.app.style.transform = `translate(-50%, -50%) scale(${s})`;
}
window.addEventListener('resize', fitStage);
fitStage();

// ----------------------------------------------------------------- campaign
function freshCampaign(seed) {
  return {
    seed,
    progress: 0,
    squad: ['warden', 'harpooner', 'tidecaller', 'mender']
      .map((cls) => ({ cls, name: WARDEN_NAMES[cls], level: 1, xp: 0, gear: null })),
    boons: [],               // boon objects owned
    stats: { kills: 0 },
    grandDone: [],           // cleared Grand Campaign node ids (of 72)
    lineup: ['warden', 'harpooner', 'stormcaller', 'mender', 'duelist', 'oracle'],
    roster: {},              // cls -> {level, xp, gear} for generated modes
    endlessBest: 0,
    dailyDone: [],
  };
}
function ensureCampaignShape(c) {
  const fresh = freshCampaign(c?.seed ?? randomSeed());
  return { ...fresh, ...c, stats: { ...fresh.stats, ...(c?.stats ?? {}) } };
}
/** Squad templates for a generated battle, from the chosen 6-class lineup. */
function lineupSquad() {
  return G.campaign.lineup.map((cls) => {
    const story = G.campaign.squad.find((t) => t.cls === cls);
    const saved = G.campaign.roster[cls] ?? {};
    return {
      cls, name: WARDEN_NAMES[cls],
      level: Math.max(story?.level ?? 1, saved.level ?? 1),
      xp: saved.xp ?? story?.xp ?? 0,
      gear: saved.gear ?? story?.gear ?? null,
    };
  });
}
function saveCampaign() {
  try { localStorage.setItem('tidebound-campaign', JSON.stringify(G.campaign)); } catch { /* ignore */ }
}
function loadCampaign() {
  try {
    const raw = localStorage.getItem('tidebound-campaign');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function gotoCampaign(mode = G.campMode) {
  G.campMode = mode;
  G.screen = 'campaign';
  G.battle = null;
  G.battleToken++;
  ui.hideOverlay();
  ui.showScreen('campaign');
  ui.renderCampaign(G.campaign, (mapIdx) => showBriefing(mapIdx));
  document.querySelectorAll('.mode-tab').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  const grand = mode === 'grand';
  ui.el.grandPanel.classList.toggle('hidden', !grand);
  ui.el.campaignNodes.classList.toggle('hidden', grand);
  if (grand) {
    G.grandNodes = genCampaign(G.campaign.seed);
    ui.renderGrand(G.campaign, G.grandNodes, (map) => showLineup(map, 'grand'));
  }
  saveCampaign();
}

function showBriefing(mapIdx) {
  ui.showOverlay(ui.briefingHtml(CAMPAIGN[mapIdx]));
  $('ov-start').addEventListener('click', () => { sfx.click(); startBattle(mapIdx, 'story'); });
  $('ov-back').addEventListener('click', () => { sfx.click(); gotoCampaign('story'); });
}

/** Briefing + pick any 6 of the 10 classes, then fight a generated map. */
function showLineup(map, kind) {
  const render = () => {
    ui.showOverlay(ui.lineupHtml(map, G.campaign.lineup));
    document.querySelectorAll('[data-lineup]').forEach((card) => {
      card.addEventListener('click', () => {
        const cls = card.dataset.lineup;
        const i = G.campaign.lineup.indexOf(cls);
        if (i >= 0) G.campaign.lineup.splice(i, 1);
        else if (G.campaign.lineup.length < 6) G.campaign.lineup.push(cls);
        else { ui.showToast('Six Wardens only — click one to bench them first.'); return; }
        sfx.click(); saveCampaign(); render();
      });
    });
    $('ov-start').addEventListener('click', () => { sfx.click(); startBattle(map, kind); });
    $('ov-back').addEventListener('click', () => { sfx.click(); gotoCampaign(kind === 'grand' ? 'grand' : 'story'); });
  };
  render();
}

function startMode(kind) {
  if (!G.campaign) G.campaign = ensureCampaignShape(loadCampaign()) ?? freshCampaign(randomSeed());
  if (kind === 'grand') return gotoCampaign('grand');
  if (kind === 'daily') return showLineup(genDaily(dailySeed()), 'daily');
  if (kind === 'endless') return showLineup(genEndless(G.campaign.seed), 'endless');
  if (kind === 'skirmish') {
    const seed = ui.el.seedInput.value.trim() || randomSeed();
    return showLineup(genSkirmish(seed), 'skirmish');
  }
  return gotoCampaign('story');
}

// ------------------------------------------------------------------- battle
function startBattle(mapIdx, kind = 'story') {
  ui.hideOverlay();
  G.screen = 'battle';
  G.battleToken++;
  const token = G.battleToken;
  const map = typeof mapIdx === 'object' ? mapIdx : CAMPAIGN[mapIdx];
  G.battleCtx = { kind, map, mapIdx };
  const rng = new Rng(`${G.campaign.seed}-${map.id ?? `map${mapIdx}`}`);
  const squad = kind === 'story' ? G.campaign.squad : lineupSquad();
  G.battle = new Battle(mapIdx, squad, new Set(G.campaign.boons.map((b) => b.id)), rng);
  G.mode = 'idle'; G.busy = false; G.undo = null;
  G.particles = []; G.floaters = []; G.dangerSet = null;
  ui.showScreen('battle');
  ui.clearLog();
  ui.logLine(`⚓ ${map.name} — ${map.objectiveText}.`);
  ui.showBanner(map.title, map.objectiveText, 1900);
  sfx.bell();
  present(G.battle.startRound());
  refreshIntents(G.battle);
  refreshBattleUi();
  setTimeout(() => { if (token === G.battleToken) advance(token); }, 650);
}

function refreshBattleUi() {
  if (!G.battle) return;
  ui.renderTopBar(G.battle);
  ui.renderUnitCards(G.battle,
    (unit) => { if (!G.busy) ui.renderInspect(G.battle, unit, { x: unit.x, y: unit.y }); },
    (unit) => { if (!G.busy) { G.cursor = { x: unit.x, y: unit.y }; ui.renderInspect(G.battle, unit, G.cursor); } });
  ui.renderActions(
    { battle: G.battle, mode: G.mode, busy: G.busy, canUndo: !!G.undo },
    actionCallbacks,
  );
  if (G.dangerOn) G.dangerSet = G.battle.threatTiles();
}

async function advance(token) {
  const battle = G.battle;
  if (!battle || token !== G.battleToken) return;
  if (battle.result) return onBattleEnd();
  const { unit, events } = battle.nextActivation();
  present(events);
  refreshIntents(battle);
  if (battle.result) { refreshBattleUi(); return onBattleEnd(); }
  if (!unit) {
    present(battle.startRound());
    refreshIntents(battle);
    refreshBattleUi();
    if (battle.result) return onBattleEnd();
    if (battle.round > 1) ui.showBanner(`Round ${battle.round}`,
      battle.tide > 0 ? `🌊 Tide ${battle.tide}/${battle.map.tideMax}` : battle.map.objectiveText, 1050);
    await sleep(420);
    return advance(token);
  }
  refreshBattleUi();
  if (unit.side === 'player') {
    G.busy = false;
    G.mode = 'idle';
    G.undo = null;
    G.cursor = { x: unit.x, y: unit.y };
    computeMoveTiles();
    ui.renderInspect(battle, unit, { x: unit.x, y: unit.y });
    refreshBattleUi();
    sfx.turn();
    return;
  }
  // Keeper or Hollow Tide activation, animated step by step.
  G.busy = true;
  G.moveTiles = null; G.targetTiles = []; G.aoeTiles = []; G.pathPreview = [];
  ui.renderInspect(battle, unit, { x: unit.x, y: unit.y });
  refreshBattleUi();
  await sleep(unit.side === 'keeper' ? 380 : 520);
  if (token !== G.battleToken) return;
  if (unit.side === 'keeper') {
    const plan = planKeeperActivation(battle, unit);
    if (plan.path.length > 1) {
      present(battle.moveUnit(unit, plan.path));
      await waitForMove(unit);
    }
  } else {
    const plan = planEnemyActivation(battle, unit);
    if (plan.path.length > 1) {
      present(battle.moveUnit(unit, plan.path));
      await waitForMove(unit);
    }
    if (token !== G.battleToken) return;
    if (unit.alive && !battle.result) {
      const a = plan.action;
      if (a.type === 'attack' && a.target.alive) present(battle.basicAttack(unit, a.target));
      else if (a.type === 'shrine') present(battle.attackShrine(unit));
      else if (a.type === 'skill') {
        present(battle.useSkill(unit, a.skillId, {
          x: a.x ?? a.target.x, y: a.y ?? a.target.y, unit: a.target,
        }));
      }
      await sleep(560);
    }
  }
  if (token !== G.battleToken) return;
  present(battle.endActivation(unit));
  refreshIntents(battle);
  refreshBattleUi();
  await sleep(240);
  advance(token);
}

function waitForMove(unit) {
  return new Promise((resolve) => {
    const check = () => {
      if (!unit.animPath || unit.animPath.length === 0) resolve();
      else setTimeout(check, 40);
    };
    check();
  });
}

function onBattleEnd() {
  const battle = G.battle;
  G.busy = true;
  G.moveTiles = null; G.targetTiles = [];
  refreshBattleUi();
  const win = battle.result === 'victory';
  if (win) { sfx.victory(); ui.showBanner('🏆 VICTORY', battle.resultReason, 2200); }
  else { sfx.defeat(); ui.showBanner('💀 DEFEAT', battle.resultReason, 2200); }
  setTimeout(() => {
    const ctx = G.battleCtx ?? { kind: 'story', map: battle.map, mapIdx: battle.mapIdx };
    // Sync levels/XP/gear back to the persistent roster either way.
    for (const u of battle.units.filter((x) => x.side === 'player')) {
      const saved = G.campaign.roster[u.cls] ?? {};
      G.campaign.roster[u.cls] = { level: Math.max(saved.level ?? 1, u.level), xp: u.xp, gear: u.gear?.id ?? saved.gear ?? null };
      const t = G.campaign.squad.find((s) => s.cls === u.cls);
      if (t) { t.level = u.level; t.xp = u.xp; if (u.gear) t.gear = u.gear.id; }
    }
    G.campaign.stats.kills += battle.stats.kills;
    if (ctx.kind === 'endless') {
      G.campaign.endlessBest = Math.max(G.campaign.endlessBest ?? 0, battle.wave);
    }
    if (win) {
      let recruitNote = '';
      if (ctx.kind === 'story') {
        const recruit = battle.map.recruitAfter;
        if (recruit && !G.campaign.squad.some((t) => t.cls === recruit)) {
          G.campaign.squad.push({ cls: recruit, name: WARDEN_NAMES[recruit], level: 1, xp: 0, gear: null });
          recruitNote = `<p class="center" style="color:#ffd94d">🏮 ${WARDEN_NAMES[recruit]} the ${CLASSES[recruit].name} joins the Wardens!</p>`;
        }
        G.campaign.progress = Math.max(G.campaign.progress, ctx.mapIdx + 1);
      } else if (ctx.kind === 'grand' && !G.campaign.grandDone.includes(ctx.map.id)) {
        G.campaign.grandDone.push(ctx.map.id);
        recruitNote = `<p class="center" style="color:#ffd94d">🗺 Grand Campaign: ${G.campaign.grandDone.length}/72 nodes cleared!</p>`;
      } else if (ctx.kind === 'daily' && !G.campaign.dailyDone.includes(ctx.map.id)) {
        G.campaign.dailyDone.push(ctx.map.id);
        recruitNote = `<p class="center" style="color:#ffd94d">☀ Daily Tide cleared — same seed, same flood, beaten.</p>`;
      }
      saveCampaign();
      ui.showOverlay(ui.resultHtml(battle, true).replace(
        '<div class="ov-buttons">', `${recruitNote}<div class="ov-buttons">`));
      $('ov-next').addEventListener('click', () => draftGear());
      $('ov-map').addEventListener('click', () => gotoCampaign(ctx.kind === 'grand' ? 'grand' : 'story'));
    } else {
      saveCampaign();
      const endlessNote = ctx.kind === 'endless'
        ? `<p class="center" style="color:#ffd94d">♾ You held ${battle.wave} wave${battle.wave === 1 ? '' : 's'} (best: ${G.campaign.endlessBest}).</p>` : '';
      ui.showOverlay(ui.resultHtml(battle, false).replace(
        '<div class="ov-buttons">', `${endlessNote}<div class="ov-buttons">`));
      $('ov-retry').addEventListener('click', () => startBattle(ctx.mapIdx, ctx.kind));
      $('ov-map').addEventListener('click', () => gotoCampaign(ctx.kind === 'grand' ? 'grand' : 'story'));
    }
  }, 1500);
}

function draftGear() {
  const rng = new Rng(`${G.campaign.seed}-gear${G.campaign.stats.kills}-${Date.now()}`);
  const choices = rng.shuffle(EQUIPMENT).slice(0, 3);
  ui.showOverlay(ui.equipmentHtml(choices));
  document.querySelectorAll('[data-gear]').forEach((card) => {
    card.addEventListener('click', () => {
      const gear = choices[Number(card.dataset.gear)];
      sfx.click();
      const squad = G.battleCtx?.kind === 'story' ? G.campaign.squad : lineupSquad();
      ui.showOverlay(ui.gearRecipientHtml(gear, squad));
      document.querySelectorAll('[data-recipient]').forEach((rc) => {
        rc.addEventListener('click', () => {
          const t = squad[Number(rc.dataset.recipient)];
          const saved = G.campaign.roster[t.cls] ?? { level: t.level, xp: t.xp };
          G.campaign.roster[t.cls] = { ...saved, gear: gear.id };
          const story = G.campaign.squad.find((s) => s.cls === t.cls);
          if (story) story.gear = gear.id;
          saveCampaign();
          sfx.levelup();
          ui.showToast(`${gear.icon} ${gear.name} → ${t.name} (${gear.desc})`);
          draftBoon();
        });
      });
    });
  });
}

function draftBoon() {
  const owned = new Set(G.campaign.boons.map((b) => b.id));
  const pool = BOONS.filter((b) => !owned.has(b.id));
  if (!pool.length) return afterBoon();
  if (G.battleCtx?.kind === 'story' && G.campaign.progress >= CAMPAIGN.length) return afterBoon();
  const rng = new Rng(`${G.campaign.seed}-boon${G.campaign.progress}-${Date.now()}`);
  const choices = rng.shuffle(pool).slice(0, 3);
  ui.showOverlay(ui.boonHtml(choices));
  document.querySelectorAll('[data-boon]').forEach((card) => {
    card.addEventListener('click', () => {
      const boon = choices[Number(card.dataset.boon)];
      G.campaign.boons.push(boon);
      saveCampaign();
      sfx.levelup();
      ui.showToast(`${boon.icon} ${boon.name} — ${boon.desc}`);
      afterBoon();
    });
  });
}

function afterBoon() {
  if (G.battleCtx?.kind === 'story' && G.campaign.progress >= CAMPAIGN.length) {
    ui.showOverlay(ui.campaignWinHtml(G.campaign.stats, G.campaign.seed));
    $('ov-again').addEventListener('click', () => {
      G.campaign = freshCampaign(ui.el.seedInput.value.trim() || randomSeed());
      gotoCampaign();
    });
    $('ov-title').addEventListener('click', gotoTitle);
    return;
  }
  gotoCampaign(G.battleCtx?.kind === 'grand' ? 'grand' : 'story');
}

function gotoTitle() {
  G.screen = 'title';
  G.battleToken++;
  ui.hideOverlay();
  ui.showScreen('title');
  refreshContinue();
}
function randomSeed() {
  const words = ['lantern', 'tide', 'coral', 'bell', 'gull', 'reef', 'harbour', 'dusk', 'salt', 'ember'];
  return `${words[Math.floor(Math.random() * words.length)]}-${Math.floor(Math.random() * 900 + 100)}`;
}
function refreshContinue() {
  const saved = loadCampaign();
  $('btn-continue').disabled = !saved;
  $('btn-continue').textContent = saved
    ? `🏮 Continue — ${CAMPAIGN[Math.min(saved.progress, 5)].name}`
    : '🏮 Continue (no voyage yet)';
}

// ------------------------------------------------------- event presentation
function burst(x, y, color, count = 14, shape = 'dot', speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 55,
      life: 0.55 + Math.random() * 0.5, maxLife: 0.9,
      color, size: 2.4 + Math.random() * 3.4, shape, grav: shape === 'drop' ? 340 : 190,
    });
  }
}
function ring(x, y, color, size = 34) {
  G.particles.push({ x, y, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, color, size, shape: 'ring', grav: 0 });
}
function floater(x, y, text, color, big = false, delay = 0) {
  G.floaters.push({ x, y, text, color, big, life: 1.25, delay });
}
const tileCenter = (x, y) => [(x + 0.5) * TILE, (y + 0.5) * TILE];

/** Turn engine events into log lines, particles, floaters and sound. */
function present(events) {
  let stagger = 0;
  for (const e of events) {
    const [cx, cy] = e.x !== undefined ? tileCenter(e.x, e.y) : [0, 0];
    switch (e.type) {
      case 'log': ui.logLine(e.text); break;
      case 'move':
        e.unit.animPath = e.path.slice(1).map((p) => ({ x: p.x, y: p.y }));
        sfx.step();
        break;
      case 'shove': e.unit.animPath = [{ x: e.x, y: e.y }]; sfx.splash(); break;
      case 'attack': sfx.swing(); break;
      case 'skillcast': ring(cx, cy, '#aef4f2', 30); break;
      case 'damage':
        floater(cx, cy - 26, `-${e.amount}`, e.crit ? '#ffd94d' : '#ff8a7a', e.crit, stagger);
        burst(cx, cy - 14, e.crit ? '#ffd94d' : '#ff7a6b', e.crit ? 22 : 13, 'spark');
        if (e.crit) { sfx.crit(); G.shake = Math.max(G.shake, 0.55); } else sfx.hit();
        stagger += 0.09;
        break;
      case 'miss':
        floater(cx, cy - 26, 'MISS', '#cfe8f2', false, stagger);
        sfx.miss(); stagger += 0.09;
        break;
      case 'heal':
        if (e.amount > 0) {
          floater(cx, cy - 26, `+${e.amount}`, '#7be382', false, stagger);
          burst(cx, cy - 10, '#9be8a4', 12, 'dot', 70);
          sfx.heal(); stagger += 0.09;
        }
        break;
      case 'shieldgain':
        floater(cx, cy - 26, `⬢ +${e.amount}`, '#ffe9a8', false, stagger);
        ring(cx, cy - 14, '#ffe9a8', 30); sfx.shield(); stagger += 0.09;
        break;
      case 'shieldhit':
        floater(cx, cy - 40, `⬢-${e.amount}`, '#ffe9a8', false, stagger);
        break;
      case 'status': {
        const info = { poison: ['☣ POISON', '#9be15d'], burn: ['♨ BURNING', '#ff9a3d'], stun: ['✦ STUNNED', '#ffd94d'],
          root: ['⚓ ROOTED', '#c9a86a'], soaked: ['💧 SOAKED', '#57c7ff'], marked: ['◉ MARKED', '#ff5d7a'],
          taunt: ['⛨ BULWARK', '#ffd94d'], bless: ['🔮 BLESSED', '#c9b8ff'], riposte: ['🤺 RIPOSTE', '#ffd9a8'] }[e.status];
        if (info) floater(cx, cy - 44, info[0], info[1], false, stagger);
        break;
      }
      case 'death':
        burst(cx, cy - 16, e.unit.side === 'player' ? '#ffd94d' : '#7ae0ff', 30, 'drop', 170);
        ring(cx, cy - 12, '#ffffff', 44);
        sfx.death(); G.shake = Math.max(G.shake, 0.4);
        break;
      case 'xp': floater(cx + 22, cy - 40, `+${e.amount} XP`, '#aee9ff', false, stagger); break;
      case 'levelup':
        floater(cx, cy - 52, 'LEVEL UP!', '#ffd94d', true, stagger);
        burst(cx, cy - 20, '#ffd94d', 26, 'spark', 160); sfx.levelup();
        break;
      case 'aoe':
        ring(cx, cy, e.skill === 'lob' ? '#ff9a3d' : '#57c7ff', 86);
        burst(cx, cy, e.skill === 'lob' ? '#ffb84d' : '#7ae0ff', 30, e.skill === 'lob' ? 'spark' : 'drop', 210);
        if (e.skill === 'lob') { sfx.boom(); G.shake = Math.max(G.shake, 0.7); } else sfx.splash();
        break;
      case 'mineplant': floater(cx, cy - 20, '✹ MINE SET', '#ffe9a8'); sfx.click(); break;
      case 'mineboom':
        burst(cx, cy - 8, '#ffb84d', 34, 'spark', 240);
        ring(cx, cy - 8, '#ff9a3d', 70); sfx.boom(); G.shake = Math.max(G.shake, 0.8);
        break;
      case 'tide':
        ui.showBanner('🌊 THE TIDE RISES', `Tide ${e.tide} — low ground floods`, 1400);
        sfx.tide();
        break;
      case 'telegraph': sfx.bell(); G.shake = Math.max(G.shake, 0.35); break;
      case 'wavecrash':
        ui.showBanner('🌊 BELL TOLL WAVE', '', 1100);
        sfx.tide(); G.shake = Math.max(G.shake, 0.9);
        for (const row of e.rows) for (let x = 0; x < MAP_W; x += 2) {
          const [wx, wy] = tileCenter(x, row);
          burst(wx, wy, '#aee9ff', 10, 'drop', 190);
        }
        break;
      case 'summon':
        burst(cx, cy - 8, '#7ae0ff', 20, 'drop', 150);
        ring(cx, cy, '#7ae0ff', 40); sfx.splash();
        e.unit.renderX = e.x; e.unit.renderY = e.y;
        break;
      case 'beacon':
        burst(cx, cy - 26, '#ffb84d', 34, 'spark', 190);
        ring(cx, cy - 20, '#ffd94d', 60); sfx.beacon();
        ui.showToast('🔥 Beacon lit!');
        break;
      case 'bossphase':
        ui.showBanner(e.phase === 2 ? '♩ THE BELL CRACKS' : '♩ ENRAGED', e.unit.name, 1500);
        sfx.bell(); G.shake = Math.max(G.shake, 0.7);
        break;
      case 'dash': ring(cx, cy - 12, '#ff8fb2', 34); sfx.swing(); break;
      case 'chain':
        floater(cx, cy - 48, 'ϟ CHAIN!', '#ffe97a', true);
        burst(cx, cy - 16, '#ffe97a', 20, 'spark', 200); sfx.crit();
        break;
      case 'wave':
        ui.showBanner(`♾ WAVE ${e.wave}`, 'The tide does not stop', 1500);
        sfx.tide();
        break;
      case 'stunned': floater(cx, cy - 44, '✦ STUNNED', '#ffd94d'); break;
      case 'round': break;
      case 'battleend': break;
      default: break;
    }
  }
}

// ------------------------------------------------------------ player actions
function computeMoveTiles() {
  const u = G.battle?.active;
  G.moveTiles = u && u.side === 'player' && !u.moved ? G.battle.reachable(u) : null;
  G.pathPreview = [];
}

function setMode(mode) {
  G.mode = mode;
  const battle = G.battle;
  const u = battle?.active;
  G.targetTiles = []; G.aoeTiles = [];
  ui.hideForecast();
  if (u && mode === 'attack') G.targetTiles = battle.targetTiles(u);
  if (u && mode.startsWith('skill:')) {
    const skillId = mode.slice(6);
    G.targetTiles = battle.targetTiles(u, skillId);
  }
  refreshBattleUi();
}

const actionCallbacks = {
  onAttack() {
    if (G.busy) return;
    sfx.select();
    setMode(G.mode === 'attack' ? 'idle' : 'attack');
  },
  onSkill(skillId) {
    if (G.busy) return;
    const battle = G.battle, u = battle.active;
    const skill = SKILLS[skillId];
    sfx.select();
    if (skill.target === 'self') {
      // Bulwark / Reef Dash resolve immediately.
      present(battle.useSkill(u, skillId, { x: u.x, y: u.y, unit: u }));
      if (skill.fx.includes('dash')) { G.undo = null; computeMoveTiles(); }
      afterPlayerAction();
      return;
    }
    setMode(G.mode === `skill:${skillId}` ? 'idle' : `skill:${skillId}`);
  },
  onWait() { if (!G.busy) endPlayerTurn(); },
  onUndo() {
    const battle = G.battle, u = battle.active;
    if (G.busy || !G.undo || !u || u.acted) return;
    u.x = G.undo.x; u.y = G.undo.y;
    u.animPath = [{ x: u.x, y: u.y }];
    u.moved = false;
    G.undo = null;
    computeMoveTiles();
    sfx.click();
    refreshBattleUi();
  },
  onCancel() { setMode('idle'); },
};

function afterPlayerAction() {
  const battle = G.battle;
  refreshIntents(battle);
  computeMoveTiles();
  G.targetTiles = []; G.aoeTiles = [];
  ui.hideForecast();
  refreshBattleUi();
  if (battle.result) { G.busy = true; setTimeout(onBattleEnd, 900); return; }
  const u = battle.active;
  if (u && u.side === 'player' && u.moved && u.acted) {
    G.busy = true;
    setTimeout(() => { G.busy = false; endPlayerTurn(); }, 620);
  }
}

function endPlayerTurn() {
  const battle = G.battle;
  const u = battle.active;
  if (!u || u.side !== 'player') return;
  G.mode = 'idle'; G.undo = null;
  G.moveTiles = null; G.targetTiles = []; G.aoeTiles = []; G.pathPreview = [];
  ui.hideForecast();
  present(battle.endActivation(u));
  refreshIntents(battle);
  refreshBattleUi();
  advance(G.battleToken);
}

function playerMoveTo(cell) {
  const battle = G.battle, u = battle.active;
  G.undo = { x: u.x, y: u.y };
  present(battle.moveUnit(u, cell.path));
  computeMoveTiles();
  refreshBattleUi();
  if (battle.result) { G.busy = true; setTimeout(onBattleEnd, 700); }
}

function boardTileFromEvent(ev) {
  const rect = ui.el.board.getBoundingClientRect();
  const scaleX = ui.el.board.width / rect.width;
  const scaleY = ui.el.board.height / rect.height;
  const x = Math.floor((ev.clientX - rect.left) * scaleX / TILE);
  const y = Math.floor((ev.clientY - rect.top) * scaleY / TILE);
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  return { x, y };
}

function updateHover(tile) {
  G.hover = tile;
  const battle = G.battle;
  if (!battle || !tile) { G.pathPreview = []; G.aoeTiles = []; return; }
  const u = battle.active;
  const occupant = battle.unitAt(tile.x, tile.y);
  ui.renderInspect(battle, occupant ?? (u?.side === 'player' ? u : null), tile);
  // path preview
  G.pathPreview = [];
  if (G.mode === 'idle' && G.moveTiles) {
    const cell = G.moveTiles.get(`${tile.x},${tile.y}`);
    if (cell && cell.path.length > 1) G.pathPreview = cell.path;
  }
  // AoE preview + forecast
  G.aoeTiles = [];
  ui.hideForecast();
  if (!u || u.side !== 'player' || G.busy) return;
  if (G.mode === 'attack' && occupant?.side === 'enemy' &&
      G.targetTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
    ui.renderForecast(battle, u, occupant, null);
  }
  if (G.mode.startsWith('skill:')) {
    const skillId = G.mode.slice(6);
    const skill = SKILLS[skillId];
    const inRange = G.targetTiles.some((t) => t.x === tile.x && t.y === tile.y);
    if (!inRange) return;
    if (skill.aoe && skill.target === 'tile') {
      G.aoeTiles = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]
        .map(([dx, dy]) => ({ x: tile.x + dx, y: tile.y + dy }))
        .filter((t) => t.x >= 0 && t.y >= 0 && t.x < MAP_W && t.y < MAP_H);
      if (occupant?.side === 'enemy') ui.renderForecast(battle, u, occupant, skillId);
    } else if (skill.target === 'line') {
      const dx = Math.sign(tile.x - u.x), dy = Math.sign(tile.y - u.y);
      G.aoeTiles = [];
      let x = u.x + dx, y = u.y + dy;
      while (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) {
        G.aoeTiles.push({ x, y });
        if (battle.terrainAt(x, y)?.blocks) break;
        x += dx; y += dy;
      }
      if (occupant?.side === 'enemy') ui.renderForecast(battle, u, occupant, skillId);
    } else if (occupant && ((skill.target === 'enemy' && occupant.side === 'enemy') ||
               (skill.target === 'ally' && occupant.side !== 'enemy'))) {
      ui.renderForecast(battle, u, occupant, skillId);
    }
  }
}

function boardClick(tile) {
  const battle = G.battle;
  if (!battle || G.busy || battle.result || !tile) return;
  const u = battle.active;
  if (!u || u.side !== 'player') return;
  ensureAudio();
  const occupant = battle.unitAt(tile.x, tile.y);

  if (G.mode === 'attack') {
    if (occupant?.side === 'enemy' && G.targetTiles.some((t) => t.x === tile.x && t.y === tile.y)) {
      G.mode = 'idle';
      present(battle.basicAttack(u, occupant));
      afterPlayerAction();
    } else setMode('idle');
    return;
  }
  if (G.mode.startsWith('skill:')) {
    const skillId = G.mode.slice(6);
    const skill = SKILLS[skillId];
    const inRange = G.targetTiles.some((t) => t.x === tile.x && t.y === tile.y);
    if (!inRange) { setMode('idle'); return; }
    if (skill.target === 'enemy' && occupant?.side !== 'enemy') { ui.showToast('Choose an enemy target.'); return; }
    if (skill.target === 'ally' && (!occupant || occupant.side === 'enemy')) { ui.showToast('Choose an ally to help.'); return; }
    if (skill.fx.some((f) => f.startsWith('mine')) && (occupant || !battle.terrainAt(tile.x, tile.y).pass)) {
      ui.showToast('Mines need an empty, passable tile.'); return;
    }
    G.mode = 'idle';
    present(battle.useSkill(u, skillId, { x: tile.x, y: tile.y, unit: occupant }));
    afterPlayerAction();
    return;
  }
  // idle: attack an in-range enemy directly, else move
  if (occupant?.side === 'enemy' && !u.acted) {
    const tiles = battle.targetTiles(u);
    if (tiles.some((t) => t.x === tile.x && t.y === tile.y)) {
      present(battle.basicAttack(u, occupant));
      afterPlayerAction();
      return;
    }
    ui.showToast(`${occupant.name} is out of range — move closer or pick a skill.`);
    return;
  }
  if (G.moveTiles) {
    const cell = G.moveTiles.get(`${tile.x},${tile.y}`);
    if (cell && (cell.x !== u.x || cell.y !== u.y)) { playerMoveTo(cell); return; }
  }
  if (occupant) ui.renderInspect(battle, occupant, tile);
}

ui.el.board.addEventListener('mousemove', (ev) => {
  const tile = boardTileFromEvent(ev);
  if (tile && (tile.x !== G.hover?.x || tile.y !== G.hover?.y)) updateHover(tile);
});
ui.el.board.addEventListener('mouseleave', () => { G.hover = null; G.pathPreview = []; G.aoeTiles = []; ui.hideForecast(); });
ui.el.board.addEventListener('click', (ev) => {
  const tile = boardTileFromEvent(ev);
  G.cursor = tile;
  boardClick(tile);
});
ui.el.board.addEventListener('contextmenu', (ev) => { ev.preventDefault(); setMode('idle'); });

// ------------------------------------------------------------------ keyboard
document.addEventListener('keydown', (ev) => {
  ensureAudio();
  const key = ev.key.toLowerCase();
  if (G.screen !== 'battle') return;
  if (ui.overlayVisible()) {
    if (key === 'escape' || key === 'enter') { ui.hideOverlay(); }
    return;
  }
  const battle = G.battle;
  if (!battle) return;
  const moveCursor = (dx, dy) => {
    const base = G.cursor ?? G.hover ?? { x: battle.active?.x ?? 0, y: battle.active?.y ?? 0 };
    G.cursor = {
      x: Math.max(0, Math.min(MAP_W - 1, base.x + dx)),
      y: Math.max(0, Math.min(MAP_H - 1, base.y + dy)),
    };
    updateHover(G.cursor);
  };
  if (key === 'arrowleft' || key === 'a') moveCursor(-1, 0);
  else if (key === 'arrowright' || key === 'd') moveCursor(1, 0);
  else if (key === 'arrowup' || key === 'w') moveCursor(0, -1);
  else if (key === 'arrowdown' || key === 's') moveCursor(0, 1);
  else if (key === 't') toggleDanger();
  else if (key === 'enter' && G.cursor) boardClick(G.cursor);
  else if (key === ' ' || key === 'e') { ev.preventDefault(); actionCallbacks.onWait(); }
  else if (key === '1') actionCallbacks.onAttack();
  else if (key === '2' || key === '3') {
    const skillId = battle.active?.skills[Number(key) - 2];
    if (skillId) actionCallbacks.onSkill(skillId);
  }
  else if (key === 'u') actionCallbacks.onUndo();
  else if (key === 'h') showHelp();
  else if (key === 'm') toggleSound();
  else if (key === 'escape') {
    if (G.mode !== 'idle') setMode('idle');
    else showPause();
  }
});

function toggleDanger() {
  G.dangerOn = !G.dangerOn;
  $('btn-danger').classList.toggle('on', G.dangerOn);
  G.dangerSet = G.dangerOn && G.battle ? G.battle.threatTiles() : null;
  sfx.click();
}
function toggleSound() {
  setMuted(!muted);
  $('btn-sound').textContent = muted ? '🔇' : '🔊';
  if (!muted) { ensureAudio(); sfx.click(); }
}
function showHelp() {
  ui.showOverlay(ui.helpHtml());
  $('ov-close').addEventListener('click', () => ui.hideOverlay());
}
function showPause() {
  ui.showOverlay(`<div class="ov-kicker">PAUSED</div><h2>🏮 Lanterns Held</h2>
    <p class="center">${G.battle.map.name} · round ${G.battle.round} · ${G.battle.map.objectiveText}</p>
    <div class="ov-buttons">
      <button class="btn btn-big btn-primary" id="ov-resume">Resume</button>
      <button class="btn btn-big" id="ov-restart">↻ Restart Battle</button>
      <button class="btn btn-big" id="ov-quit">Voyage Map</button>
    </div>`);
  $('ov-resume').addEventListener('click', () => ui.hideOverlay());
  $('ov-restart').addEventListener('click', () => startBattle(G.battleCtx?.mapIdx ?? G.battle.mapIdx, G.battleCtx?.kind ?? 'story'));
  $('ov-quit').addEventListener('click', () => gotoCampaign(G.battleCtx?.kind === 'grand' ? 'grand' : 'story'));
}

// -------------------------------------------------------------------- chrome
$('btn-danger').addEventListener('click', toggleDanger);
$('btn-sound').addEventListener('click', toggleSound);
$('btn-help').addEventListener('click', showHelp);
$('btn-pause').addEventListener('click', showPause);
$('btn-sound').textContent = muted ? '🔇' : '🔊';
document.addEventListener('pointerdown', ensureAudio, { once: false });

$('btn-new').addEventListener('click', () => {
  ensureAudio(); sfx.click();
  G.campaign = freshCampaign(ui.el.seedInput.value.trim() || randomSeed());
  gotoCampaign('story');
});
$('btn-continue').addEventListener('click', () => {
  ensureAudio(); sfx.click();
  G.campaign = ensureCampaignShape(loadCampaign());
  gotoCampaign('story');
});
$('btn-how').addEventListener('click', () => { ensureAudio(); showHelp(); });
for (const kind of ['grand', 'daily', 'endless', 'skirmish']) {
  $(`btn-${kind}`).addEventListener('click', () => {
    ensureAudio(); sfx.click();
    if (!G.campaign) {
      const saved = loadCampaign();
      G.campaign = saved ? ensureCampaignShape(saved)
        : freshCampaign(ui.el.seedInput.value.trim() || randomSeed());
    }
    startMode(kind);
  });
}
document.querySelectorAll('.mode-tab').forEach((b) => {
  b.addEventListener('click', () => { sfx.click(); startMode(b.dataset.mode); });
});
$('btn-seed').addEventListener('click', () => { ui.el.seedInput.value = randomSeed(); sfx.click(); });
$('btn-campaign-title').addEventListener('click', gotoTitle);
ui.el.seedInput.value = randomSeed();
refreshContinue();
// Live proof, not a claim: validate all 72 nodes + 365 daily seeds now.
setTimeout(() => {
  const v = verifyAll(ui.el.seedInput.value.trim() || 'tidebound');
  const chip = $('verify-chip');
  if (chip) chip.textContent = `✓ ${v.nodesOk}/${v.nodesTotal} nodes + ${v.dailyOk}/${v.dailyTotal} daily seeds auto-verified playable`;
  G.verification = v;
}, 30);

// -------------------------------------------------------------- render loop
const boardCtx = ui.el.board.getContext('2d');
const titleCtx = ui.el.titleCanvas.getContext('2d');
const campaignCtx = ui.el.campaignCanvas.getContext('2d');
let lastFrame = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  G.time += dt;
  // unit render positions chase their logical tiles along animation paths
  if (G.battle) {
    for (const u of G.battle.units) {
      if (u.flash > 0) u.flash = Math.max(0, u.flash - dt * 3.2);
      if (!u.alive && u.deathT > 0 && u.deathT < 1) u.deathT = Math.min(1, u.deathT + dt * 1.4);
      if (u.animPath?.length) {
        const target = u.animPath[0];
        const dx = target.x - u.renderX, dy = target.y - u.renderY;
        const dist = Math.hypot(dx, dy);
        const step = dt * 7.5;
        if (dist <= step) {
          u.renderX = target.x; u.renderY = target.y;
          u.animPath.shift();
          if (Math.random() < 0.7) {
            const [px, py] = tileCenter(u.renderX, u.renderY);
            burst(px, py + 22, 'rgba(220,245,255,0.8)', 3, 'drop', 55);
          }
        } else {
          u.renderX += (dx / dist) * step;
          u.renderY += (dy / dist) * step;
          u.facing = dx !== 0 ? Math.sign(dx) : u.facing;
        }
      } else {
        u.renderX += (u.x - u.renderX) * Math.min(1, dt * 14);
        u.renderY += (u.y - u.renderY) * Math.min(1, dt * 14);
      }
    }
  }
  // particles & floaters
  for (const p of G.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += (p.grav ?? 0) * dt;
    p.vx *= 0.94;
  }
  G.particles = G.particles.filter((p) => p.life > 0);
  for (const f of G.floaters) {
    if (f.delay > 0) { f.delay -= dt; continue; }
    f.life -= dt;
    f.y -= dt * 34;
  }
  G.floaters = G.floaters.filter((f) => f.life > 0);
  G.shake = Math.max(0, G.shake - dt * 2.4);

  if (G.screen === 'title') drawSeascape(titleCtx, 1280, 800, G.time);
  else if (G.screen === 'campaign') {
    drawArchipelago(campaignCtx, 1280, 800, G.time, G.campaign?.progress ?? 0);
  } else if (G.screen === 'battle' && G.battle) {
    drawBoard(boardCtx, {
      battle: G.battle, time: G.time,
      hover: G.hover, cursor: G.cursor && G.cursor !== G.hover ? G.cursor : null,
      moveTiles: G.busy ? null : G.moveTiles,
      targetTiles: G.targetTiles, aoeTiles: G.aoeTiles,
      pathPreview: G.pathPreview,
      danger: G.dangerOn ? G.dangerSet : null,
      particles: G.particles,
      floaters: G.floaters.filter((f) => f.delay <= 0),
      shake: G.shake,
    });
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --------------------------------------------------------- screenshot scenes
const params = new URLSearchParams(location.search);
if (params.has('shot')) {
  G.shotMode = true;
  stageShot(params.get('shot'), params.get('seed') ?? 'tidebound', {
    G, ui, startBattle, gotoCampaign, freshCampaign, present, refreshBattleUi,
    computeMoveTiles, setMode, updateHover, refreshIntents, draftGear, startMode,
  });
} else if (params.has('seed')) {
  ui.el.seedInput.value = params.get('seed');
}
