// DOM interface layer: top bar and turn order, squad cards, inspector,
// damage forecast, battle log, action bar, banners and overlay cards
// (briefing, help, pause, victory, boon draft). The canvas board is
// render.js; game flow and input live in main.js, which passes callbacks in.

import { SKILLS, TERRAIN, CLASSES, ENEMIES, EQUIPMENT, WARDEN_NAMES } from './data.js';
import { CAMPAIGN } from './maps.js';
import { CHAPTERS } from './gen.js';
import { drawUnitSprite, NODE_POS } from './render.js';

const $ = (id) => document.getElementById(id);
export const el = {
  app: $('app'),
  title: $('screen-title'), campaign: $('screen-campaign'), battle: $('screen-battle'),
  titleCanvas: $('title-canvas'), campaignCanvas: $('campaign-canvas'),
  board: $('board'), banner: $('banner'), toast: $('toast'),
  mapName: $('map-name'), objective: $('objective-line'),
  turnOrder: $('turn-order'), roundBox: $('round-box'), tideBox: $('tide-box'),
  squadCards: $('squad-cards'), enemyCards: $('enemy-cards'),
  inspect: $('inspect'), forecast: $('forecast'), log: $('log'),
  activeInfo: $('active-info'), actions: $('actions'), hint: $('hint'),
  overlay: $('overlay'), overlayCard: $('overlay-card'),
  campaignNodes: $('campaign-nodes'), campaignSquad: $('campaign-squad'),
  campaignBoons: $('campaign-boons'), campaignMeta: $('campaign-meta'),
  grandPanel: $('grand-panel'), modeTabs: $('mode-tabs'),
  seedInput: $('seed-input'),
};

export function showScreen(name) {
  el.title.classList.toggle('hidden', name !== 'title');
  el.campaign.classList.toggle('hidden', name !== 'campaign');
  el.battle.classList.toggle('hidden', name !== 'battle');
}

/** Small canvas portrait of a unit (or class id), drawn by the sprite code. */
export function portrait(unitOrCls, size = 40, side = 'player') {
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const unit = typeof unitOrCls === 'string'
    ? { cls: unitOrCls, facing: side === 'player' ? 1 : -1, id: 3, flash: 0,
        color: (CLASSES[unitOrCls] ?? ENEMIES[unitOrCls]).color,
        dark: (CLASSES[unitOrCls] ?? ENEMIES[unitOrCls]).dark,
        boss: unitOrCls === 'mother' }
    : unitOrCls;
  const ctx = canvas.getContext('2d');
  drawUnitSprite(ctx, unit, size / 2, size - 3, (size / 62) * (unit.boss ? 0.66 : 1), 1.2, { still: true });
  return canvas;
}

function hpBar(unit) {
  const frac = Math.max(0, unit.hp / unit.maxhp) * 100;
  const shield = Math.min(100, (unit.status.shield / unit.maxhp) * 100);
  return `<div class="hpbar ${unit.side === 'enemy' ? 'enemy' : ''}">
    <i style="width:${frac}%"></i>
    ${shield ? `<span class="shield-part" style="width:${shield}%"></span>` : ''}
  </div>`;
}

// --------------------------------------------------------------- top bar
export function renderTopBar(battle) {
  el.mapName.textContent = battle.map.name;
  let objective = battle.map.objectiveText;
  if (battle.map.objective === 'defend') {
    objective += ` · shrine ${Math.max(0, battle.shrine.hp)}/${battle.shrine.maxhp} HP · round ${Math.min(battle.round, battle.map.defendRounds)}/${battle.map.defendRounds}`;
  }
  if (battle.map.objective === 'seize') {
    objective += ` · beacons ${battle.beacons.filter((b) => b.lit).length}/${battle.beacons.length} lit`;
  }
  el.objective.textContent = objective;
  el.roundBox.innerHTML = `ROUND<br><b>${Math.max(1, battle.round)}</b>`;
  const every = battle.map.tideEvery;
  const nextRise = battle.tide >= battle.map.tideMax
    ? 'at its peak'
    : `rises in ${every - ((Math.max(1, battle.round) - 1) % every)} rd`;
  el.tideBox.innerHTML = `🌊 TIDE <b>${battle.tide}/${battle.map.tideMax}</b><br>${nextRise}`;
  // turn order: active first, then the queue, then those who already acted
  const ordered = [];
  if (battle.active) ordered.push(battle.active);
  for (const id of battle.queue) {
    const u = battle.byId(id);
    if (u?.alive) ordered.push(u);
  }
  const shown = new Set(ordered.map((u) => u.id));
  const acted = battle.units.filter((u) => u.alive && !shown.has(u.id));
  el.turnOrder.innerHTML = '';
  for (const u of [...ordered, ...acted].slice(0, 15)) {
    const chip = document.createElement('div');
    chip.className = `turn-chip ${u.side === 'enemy' ? 'enemy' : ''} ${battle.activeId === u.id ? 'active' : ''} ${acted.includes(u) ? 'done' : ''}`;
    chip.title = `${u.name} (${u.role}) · SPD ${u.spd} · HP ${u.hp}/${u.maxhp}`;
    chip.appendChild(portrait(u, 36));
    const bar = document.createElement('div');
    bar.className = 'chip-hp';
    bar.innerHTML = `<i style="width:${Math.max(0, (u.hp / u.maxhp) * 100)}%"></i>`;
    chip.appendChild(bar);
    el.turnOrder.appendChild(chip);
  }
}

// ------------------------------------------------------------- unit cards
export function renderUnitCards(battle, onHover, onClick) {
  const build = (unit, compact = false) => {
    const card = document.createElement('div');
    const done = unit.side === 'player' && unit.moved && unit.acted;
    card.className = `unit-card ${battle.activeId === unit.id ? 'active' : ''} ${done ? 'done' : ''} ${unit.alive ? '' : 'dead'}`;
    card.appendChild(portrait(unit, compact ? 30 : 36));
    const statuses = battle.statusList(unit).map((s) => `<span title="${s.name}: ${s.desc}" style="color:${s.color}">${s.icon}</span>`).join(' ');
    const main = document.createElement('div');
    main.className = 'u-main';
    main.innerHTML = `
      <div class="u-name" style="color:${unit.color}">${unit.name}${unit.level > 1 ? ` <span style="color:#ffd94d">Lv${unit.level}</span>` : ''}</div>
      ${compact ? '' : `<div class="u-class">${unit.glyph} ${unit.role}</div>`}
      ${hpBar(unit)}
      <div class="u-hp"><span>${unit.alive ? `${unit.hp}/${unit.maxhp} HP` : 'fallen'}</span><span class="u-status">${statuses}</span></div>`;
    card.appendChild(main);
    card.addEventListener('mouseenter', () => onHover(unit));
    card.addEventListener('click', () => onClick(unit));
    return card;
  };
  el.squadCards.innerHTML = '';
  for (const u of battle.units.filter((u) => u.side !== 'enemy')) el.squadCards.appendChild(build(u));
  el.enemyCards.innerHTML = '';
  for (const u of battle.enemies()) el.enemyCards.appendChild(build(u, true));
  if (!battle.enemies().length) el.enemyCards.innerHTML = '<div style="font-size:13px;color:#9be8a4;padding:2px 4px">The water is calm…</div>';
}

// --------------------------------------------------------------- inspector
export function renderInspect(battle, unit, tile) {
  if (!unit && !tile) {
    el.inspect.innerHTML = `<div class="inspect-desc">Hover the board to inspect units and terrain.
      <br><br>🎯 <b>Goal:</b> ${battle.map.objectiveText}.
      <br>🌊 The tide rises every ${battle.map.tideEvery} rounds (now ${battle.tide}/${battle.map.tideMax}).
      Low ground floods — coral and kelp break enemy aim, perch rocks extend range.</div>`;
    return;
  }
  let html = '';
  if (unit) {
    const statuses = battle.statusList(unit)
      .map((s) => `<span class="status-pill" style="border-color:${s.color};color:${s.color}" title="${s.desc}">${s.icon} ${s.name}${s.id === 'shield' ? ` ${unit.status.shield}` : ` ${s.turns}`}</span>`)
      .join('');
    const skillNames = unit.skills.map((s) => `${SKILLS[s].icon} ${SKILLS[s].name}${(unit.cds[s] ?? 0) > 0 ? ` (cd ${unit.cds[s]})` : ''}`).join(' · ');
    html += `<div class="inspect-head"><span id="inspect-portrait"></span>
      <div><div class="inspect-name" style="color:${unit.color}">${unit.name}</div>
      <div class="inspect-role">${unit.glyph} ${unit.role}${unit.level > 1 ? ` · Level ${unit.level}` : ''} · ${unit.weapon}</div>
      <div style="font-size:13px">${unit.hp}/${unit.maxhp} HP${unit.status.shield ? ` · ⬢ ${unit.status.shield} shield` : ''}</div></div></div>
      <div class="stat-grid">
        <div>ATTACK<b>${unit.atk}</b></div><div>DEFENCE<b>${unit.def}</b></div>
        <div>MOVE<b>${unit.move}</b></div><div>SPEED<b>${unit.spd}</b></div>
        <div>RANGE<b>${unit.range[0]}–${unit.range[1]}</b></div><div>ACCURACY<b>${unit.acc}</b></div>
        <div>EVASION<b>${unit.eva}</b></div><div>CRIT<b>${unit.crit}%</b></div>
      </div>
      ${statuses ? `<div class="status-line">${statuses}</div>` : ''}
      ${unit.intent ? `<div class="intent-line">◉ Intent: <b>${unit.intent.text}</b></div>` : ''}
      <div class="inspect-desc">${unit.desc}${skillNames ? `<br><span style="color:#aee9ff">${skillNames}</span>` : ''}
      ${unit.gear ? `<br><span style="color:#ffd94d">${unit.gear.icon} ${unit.gear.name} — ${unit.gear.desc}</span>` : ''}
      ${unit.elite ? '<br><span style="color:#ffd94d">👑 ELITE — chapter terror, shielded.</span>' : ''}</div>`;
  }
  if (tile) {
    const t = TERRAIN[battle.charAt(tile.x, tile.y)];
    const flooded = battle.flooded(tile.x, tile.y);
    html += `<div class="inspect-terrain"><b>${t.name}</b>${flooded ? ' · 🌊 flooded' : ''} · elevation ${t.elev}
      ${t.pass ? `· move cost ${battle.moveCost(battle.active ?? { side: 'player', cls: '' }, tile.x, tile.y)}` : '· impassable'}
      ${t.cover ? `· cover −${t.cover} acc` : ''}${t.def ? `· +${t.def} def` : ''}<br>${t.desc}</div>`;
  }
  el.inspect.innerHTML = html;
  if (unit) $('inspect-portrait').appendChild(portrait(unit, 58));
}

// ---------------------------------------------------------------- forecast
export function renderForecast(battle, att, def, skillId) {
  if (!att || !def) { el.forecast.classList.add('hidden'); return; }
  const f = battle.forecast(att, def, skillId);
  const skill = skillId ? SKILLS[skillId] : null;
  el.forecast.classList.remove('hidden');
  el.forecast.classList.toggle('heal', !!f.heal);
  if (f.heal) {
    el.forecast.innerHTML = `<div class="f-title">${skill.icon} ${skill.name} → ${def.name}</div>
      <div class="f-row"><span>Restores</span><b>+${f.heal} HP</b></div>
      <div class="f-note">${skill.desc} Click to confirm.</div>`;
    return;
  }
  const cover = battle.terrainAt(def.x, def.y)?.cover ?? 0;
  const why = [
    cover && battle.dist(att, def) > 1 && !skill?.fx.includes('pierce') ? `cover −${cover}` : null,
    battle.terrainAt(att.x, att.y)?.id === 'perch' ? 'high ground +10' : null,
    def.eva ? `evasion −${def.eva}` : null,
    def.status.marked > 0 && att.side === 'enemy' ? 'marked +4 dmg' : null,
  ].filter(Boolean).join(' · ');
  el.forecast.innerHTML = `
    <div class="f-title">${skill ? `${skill.icon} ${skill.name}` : '⚔ Attack'}: ${att.name} → ${def.name}</div>
    <div class="f-row"><span>Hit chance</span><b>${f.hit}%</b></div>
    <div class="f-row"><span>Damage</span><b>${f.dmg}${f.lethal ? ' <span class="f-lethal">LETHAL</span>' : ''}</b></div>
    <div class="f-row"><span>Crit ${f.crit}%</span><b>${f.critDmg}</b></div>
    ${f.counter ? `<div class="f-row"><span>↩ Counter (${f.counter.hit}%)</span><b>${f.counter.dmg}</b></div>` : ''}
    <div class="f-note">${why ? `${why}. ` : ''}${skill ? skill.desc : 'Click to strike.'}</div>`;
}
export function hideForecast() { el.forecast.classList.add('hidden'); }

// --------------------------------------------------------------------- log
export function clearLog() { el.log.innerHTML = ''; }
export function logLine(text) {
  const div = document.createElement('div');
  if (text.startsWith('—')) div.className = 'log-round';
  else if (/falls|Defeat|smashes|stunned|flood|wave|WAVE/i.test(text)) div.className = 'log-bad';
  else if (/Victory|lights|level|heal|mend/i.test(text)) div.className = 'log-good';
  div.textContent = text;
  el.log.appendChild(div);
  while (el.log.children.length > 90) el.log.firstChild.remove();
  el.log.scrollTop = el.log.scrollHeight;
}

// --------------------------------------------------------------- action bar
/**
 * state: {battle, mode, busy, canUndo}
 * callbacks: {onAttack, onSkill(id), onWait, onUndo, onCancel}
 */
export function renderActions(state, cb) {
  const { battle, mode, busy } = state;
  const u = battle.active;
  el.actions.innerHTML = '';
  if (!u || battle.result) {
    el.activeInfo.innerHTML = '<div class="a-name">—</div>';
    el.hint.innerHTML = '';
    return;
  }
  if (u.side !== 'player') {
    el.activeInfo.innerHTML = `<div class="a-name" style="color:${u.color}">${u.glyph} ${u.name}</div>
      <div class="a-sub">${u.side === 'keeper' ? 'Old Tam shuffles toward the shrine…' : 'The Hollow Tide moves…'}</div>`;
    el.hint.innerHTML = u.intent ? `◉ Intent: <b>${u.intent.text}</b>` : '';
    return;
  }
  el.activeInfo.innerHTML = `<div class="a-name" style="color:${u.color}">${u.glyph} ${u.name}</div>
    <div class="a-sub">${u.role} · ${u.hp}/${u.maxhp} HP<br>${u.moved ? 'moved ✓' : 'can move'} · ${u.acted ? 'acted ✓' : 'can act'}</div>`;
  const mk = (icon, name, sub, fn, opts = {}) => {
    const b = document.createElement('button');
    b.className = `action-btn ${opts.selected ? 'selected' : ''} ${opts.end ? 'end-turn' : ''}`;
    b.disabled = !!opts.disabled || busy;
    b.title = opts.title ?? '';
    b.innerHTML = `<div class="ab-icon">${icon}</div><div class="ab-name">${name}</div><div class="ab-sub">${sub}</div>`;
    b.addEventListener('click', fn);
    el.actions.appendChild(b);
    return b;
  };
  mk('⚔', 'Attack', `${u.weapon} · rng ${u.range[0]}–${u.range[1]} [1]`, cb.onAttack,
    { disabled: u.acted, selected: mode === 'attack', title: 'Basic attack. Hover an enemy for the forecast.' });
  u.skills.forEach((skillId, i) => {
    const s = SKILLS[skillId];
    const cd = u.cds[skillId] ?? 0;
    const free = s.fx.includes('dash');
    mk(s.icon, s.name, cd > 0 ? `cooldown ${cd}` : `${free ? 'free · ' : ''}rng ${s.range[0]}–${s.range[1]} [${i + 2}]`,
      () => cb.onSkill(skillId),
      { disabled: cd > 0 || (u.acted && !free), selected: mode === `skill:${skillId}`, title: s.desc });
  });
  if (state.canUndo) mk('↩', 'Undo Move', '[U]', cb.onUndo, { title: 'Take back the move (before acting).' });
  mk('🏮', 'End Turn', '[Space]', cb.onWait, { end: true, title: 'End this Warden\u2019s activation.' });
  el.hint.innerHTML = mode === 'attack' ? 'Click a <b>red</b> enemy to strike · <b>Esc</b> cancel'
    : mode?.startsWith('skill:') ? `Click a target for <b>${SKILLS[mode.slice(6)].name}</b> · <b>Esc</b> cancel`
    : u.moved && u.acted ? 'Done — <b>Space</b> to end turn'
    : 'Click a <b>teal</b> tile to move · <b>T</b> danger zone';
}

// ------------------------------------------------------------ banner/toast
let bannerTimer = null;
export function showBanner(title, sub = '', ms = 1500) {
  el.banner.innerHTML = `<div class="banner-inner">${title}${sub ? `<div class="banner-sub">${sub}</div>` : ''}</div>`;
  el.banner.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.banner.classList.add('hidden'), ms);
}
let toastTimer = null;
export function showToast(text, ms = 3200) {
  el.toast.textContent = text;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), ms);
}

// ---------------------------------------------------------------- overlays
export function showOverlay(html) {
  el.overlayCard.innerHTML = html;
  el.overlay.classList.remove('hidden');
}
export function hideOverlay() { el.overlay.classList.add('hidden'); }
export function overlayVisible() { return !el.overlay.classList.contains('hidden'); }

export function briefingHtml(map) {
  return `<div class="ov-kicker">${map.name.toUpperCase()}</div>
    <h2>${map.title}</h2>
    <p>${map.briefing}</p>
    <p class="center" style="color:#aee9ff">🎯 <b>${map.objectiveText}</b> · 🌊 tide rises every ${map.tideEvery} rounds, up to ${map.tideMax}</p>
    <div class="ov-buttons"><button class="btn btn-big btn-primary" id="ov-start">⚔ To Battle</button>
    <button class="btn btn-big" id="ov-back">Voyage Map</button></div>`;
}

export function helpHtml() {
  return `<div class="ov-kicker">HOW TO PLAY</div><h2>Hold the Lanterns</h2>
  <p>Wardens and horrors act one at a time in <b>speed order</b> (top bar). On a Warden's activation:
  move along the teal tiles, then attack or use a skill — in either order. Hover any enemy in range
  for an exact <b>damage forecast</b>, including the counterattack you would eat.</p>
  <table class="help-table">
    <tr><td>🌊 The tide</td><td>Rises every few rounds and floods low ground: caught units take damage, flooded tiles slow movement. Shallows and kelp go first; causeways, shrines and perch rocks stay dry longest. Dry Boots (a boon) ignore it.</td></tr>
    <tr><td>Terrain (14)</td><td>Coral −25 acc · mangrove −20/+1 def · wreck deck −15/+2 def · kelp −15 · perch +10 acc/+1 range · ice floe +12 evasion · ember vent burns campers for 3 · reef walls block sight · shrines mend.</td></tr>
    <tr><td>Modes</td><td><b>Story</b> 6 hand-built maps · <b>Grand Campaign</b> 72 seeded battlefields (8 chapters × 9, all open) · <b>Daily Tide</b> one seed per day · <b>Endless Tide</b> escalating waves · <b>Skirmish</b> any seed you type. Pick any 6 of the 10 Warden classes for generated battles.</td></tr>
    <tr><td>Spoils</td><td>After each victory: draft 1 of 3 <b>equipment</b> pieces (24 in the pool) for a Warden, then 1 of 3 <b>boons</b> (18 in the pool). Both stack for the voyage.</td></tr>
    <tr><td>◉ Intents</td><td>Every horror shows what it wants: the badge on the board and the inspector line. They focus Menders, finish the wounded, and smash shrines.</td></tr>
    <tr><td>⚠ Danger zone</td><td>Press <b>T</b> to paint every tile the Hollow Tide could hit next round.</td></tr>
    <tr><td>Mouse</td><td>Click to move / target · hover to inspect · right-click or Esc cancels targeting.</td></tr>
    <tr><td>Keyboard</td><td><b>Arrows/WASD</b> cursor · <b>Enter</b> confirm · <b>1</b> attack · <b>2/3</b> skills · <b>Space</b> end turn · <b>U</b> undo move · <b>T</b> danger zone · <b>H</b> help · <b>Esc</b> pause.</td></tr>
    <tr><td>Campaign</td><td>10 Warden classes vs 11 horrors, 3 crowned elites and the Mother of Tides. Wardens level up and keep their gear. Fallen Wardens rekindle for the next map — but if every lantern goes out, the voyage ends.</td></tr>
  </table>
  <div class="ov-buttons"><button class="btn btn-big btn-primary" id="ov-close">Back</button></div>`;
}

export function resultHtml(battle, campaign) {
  const win = battle.result === 'victory';
  const s = battle.stats;
  return `<div class="ov-kicker">${battle.map.name.toUpperCase()}</div>
    <h2>${win ? '🏆 Victory' : '💀 Defeat'}</h2>
    <p class="center">${battle.resultReason}</p>
    <div class="ov-stats">
      <div>ROUNDS<b>${battle.round}</b></div>
      <div>HORRORS FELLED<b>${s.kills}</b></div>
      <div>DAMAGE DEALT<b>${s.damageDealt}</b></div>
      <div>HEALING<b>${s.heals}</b></div>
      <div>WARDENS STANDING<b>${battle.players().length}</b></div>
    </div>
    ${win && campaign ? `<p class="center" style="color:#aee9ff">The voyage continues — claim equipment, then a boon.</p>` : ''}
    <div class="ov-buttons">
      ${win
        ? '<button class="btn btn-big btn-primary" id="ov-next">🎒 Claim Spoils</button>'
        : '<button class="btn btn-big btn-primary" id="ov-retry">↻ Retry Battle</button>'}
      <button class="btn btn-big" id="ov-map">Voyage Map</button>
    </div>`;
}

export function boonHtml(boons) {
  return `<div class="ov-kicker">THE SEA PROVIDES</div><h2>Choose a Boon</h2>
    <p class="center">One gift, kept for the rest of the voyage.</p>
    <div class="boon-row">${boons.map((b, i) => `
      <button class="boon-card" data-boon="${i}">
        <div class="b-icon">${b.icon}</div>
        <div class="b-name">${b.name}</div>
        <div class="b-desc">${b.desc}</div>
      </button>`).join('')}
    </div>`;
}

export function equipmentHtml(items) {
  return `<div class="ov-kicker">SPOILS OF THE TIDE · 24 PIECES IN THE POOL</div><h2>Choose Equipment</h2>
    <p class="center">One piece, given to a Warden of your choice. Stats apply every battle.</p>
    <div class="boon-row">${items.map((g, i) => `
      <button class="boon-card" data-gear="${i}">
        <div class="b-icon">${g.icon}</div>
        <div class="b-name">${g.name}</div>
        <div class="b-desc"><b style="color:#aee9ff">${g.slot}</b><br>${g.desc}</div>
      </button>`).join('')}
    </div>`;
}

export function gearRecipientHtml(gear, squad) {
  return `<div class="ov-kicker">WHO CARRIES IT?</div><h2>${gear.icon} ${gear.name}</h2>
    <p class="center">${gear.desc} Replaces any gear that Warden already carries.</p>
    <div class="lineup-row">${squad.map((t, i) => `
      <button class="lineup-card" data-recipient="${i}">
        <div class="l-name">${t.name}</div>
        <div class="l-class">${CLASSES[t.cls].glyph} ${CLASSES[t.cls].name} · Lv${t.level}</div>
        <div class="l-gear">${t.gear ? `now: ${EQUIPMENT.find((g) => g.id === t.gear)?.icon ?? ''} ${EQUIPMENT.find((g) => g.id === t.gear)?.name ?? ''}` : 'no gear yet'}</div>
      </button>`).join('')}
    </div>`;
}

/** Lineup picker: choose 6 of the 10 classes for a generated battle. */
export function lineupHtml(map, selected) {
  const cards = Object.entries(CLASSES).map(([cls, c]) => `
    <button class="lineup-card ${selected.includes(cls) ? 'picked' : ''}" data-lineup="${cls}">
      <div class="l-glyph" style="color:${c.color}">${c.glyph}</div>
      <div class="l-name">${WARDEN_NAMES[cls]}</div>
      <div class="l-class">${c.name}</div>
      <div class="l-gear">${c.role}</div>
    </button>`).join('');
  return `<div class="ov-kicker">${map.name.toUpperCase()}</div>
    <h2>${map.title}</h2>
    <p>${map.briefing}</p>
    <p class="center" style="color:#aee9ff">🎯 <b>${map.objectiveText}</b> · 🌊 tide every ${map.tideEvery} rounds, up to ${map.tideMax}
    · ${map.enemies.length} horrors</p>
    <p class="center"><b>Choose your 6 Wardens</b> <span style="color:#aee9ff">(${selected.length}/6 picked — click to swap)</span></p>
    <div class="lineup-row">${cards}</div>
    <div class="ov-buttons"><button class="btn btn-big btn-primary" id="ov-start" ${selected.length === 6 ? '' : 'disabled'}>⚔ To Battle</button>
    <button class="btn btn-big" id="ov-back">Voyage Map</button></div>`;
}

/** The 72-node Grand Campaign grid: 8 chapter rows x 9 nodes, all open. */
export function renderGrand(campaign, nodes, onNode) {
  const done = new Set(campaign.grandDone ?? []);
  el.grandPanel.innerHTML = `
    <div class="grand-head">🗺 <b>Grand Campaign — 72 seeded battlefields</b>
      <span>8 chapters × 9 nodes · every node open · ${done.size}/72 cleared · seed <b style="color:#ffd94d">${campaign.seed}</b></span></div>
    ${CHAPTERS.map((ch, c) => `
      <div class="grand-row">
        <div class="grand-chapter">${c + 1}. ${ch.name}</div>
        ${nodes.slice(c * 9, c * 9 + 9).map((n, i) => `
          <button class="grand-node ${done.has(n.id) ? 'done' : ''} ${i === 8 ? 'elite' : ''}"
            data-grand="${c * 9 + i}" title="${n.name} — ${n.objectiveText} · ${n.enemies.length} horrors · tide ${n.tideMax}">
            <b>${c + 1}-${i + 1}</b><span>${done.has(n.id) ? '🏮' : i === 8 ? '👑' : { rout: '⚔', defend: '🛡', seize: '🔥', escort: '☀', survive: '🌊' }[n.objective] ?? '⚔'}</span>
          </button>`).join('')}
      </div>`).join('')}`;
  el.grandPanel.querySelectorAll('[data-grand]').forEach((b) => {
    b.addEventListener('click', () => onNode(nodes[Number(b.dataset.grand)]));
  });
}

export function campaignWinHtml(stats, seed) {
  return `<div class="ov-kicker">THE ARCHIPELAGO SLEEPS DRY</div>
    <h2>🏮 Voyage Complete</h2>
    <p class="center">The Mother of Tides tolls once, far below, and is silent.
    Six lanterns burn on six islands, and the Wardens finally sleep through a whole night.</p>
    <div class="ov-stats">
      <div>SEED<b style="font-size:16px">${seed}</b></div>
      <div>HORRORS FELLED<b>${stats.kills}</b></div>
      <div>BATTLES WON<b>6 / 6</b></div>
    </div>
    <div class="ov-buttons"><button class="btn btn-big btn-primary" id="ov-again">⚓ New Voyage</button>
    <button class="btn btn-big" id="ov-title">Title</button></div>`;
}

// ---------------------------------------------------------------- campaign
export function renderCampaign(campaign, onNode) {
  el.campaignMeta.innerHTML = `Seed <b style="color:#ffd94d">${campaign.seed}</b> ·
    story ${Math.min(campaign.progress, 6)}/6 · grand ${(campaign.grandDone ?? []).length}/72 ·
    horrors felled ${campaign.stats.kills}${campaign.endlessBest ? ` · ♾ best wave ${campaign.endlessBest}` : ''}`;
  el.campaignNodes.innerHTML = '';
  CAMPAIGN.forEach((map, i) => {
    const [fx, fy] = NODE_POS[i];
    const node = document.createElement('button');
    const state = i < campaign.progress ? 'done' : i === campaign.progress ? 'reachable' : 'locked';
    node.className = `map-node ${state}`;
    node.style.left = `${fx * 1280}px`;
    node.style.top = `${fy * 800 - 12}px`;
    node.innerHTML = `<div class="node-num">${i < campaign.progress ? '🏮' : i === campaign.progress ? '⚓' : '🔒'}</div>
      <div class="node-name">${map.name}</div>
      <div class="node-obj">${map.objectiveText}</div>`;
    if (state === 'reachable') node.addEventListener('click', () => onNode(i));
    el.campaignNodes.appendChild(node);
  });
  el.campaignSquad.innerHTML = '';
  for (const t of campaign.squad) {
    const card = document.createElement('div');
    card.className = 'roster-card';
    card.appendChild(portrait(t.cls, 54));
    const div = document.createElement('div');
    const gear = EQUIPMENT.find((g) => g.id === t.gear);
    div.innerHTML = `<div class="r-name">${t.name}</div>
      <div class="r-class">${CLASSES[t.cls].name} · Lv${t.level}</div>
      <div class="r-stats">XP ${t.xp}/${t.level * 100}${gear ? `<br>${gear.icon} ${gear.name}` : ''}</div>`;
    card.appendChild(div);
    el.campaignSquad.appendChild(card);
  }
  const owned = campaign.boons.map((id) => `<div>✦ <b>${id.name}</b></div>`).join('');
  el.campaignBoons.innerHTML = `<b>Boons of the voyage</b>${owned || '<div style="color:#aee9ff">None yet — win a battle.</div>'}`;
}
