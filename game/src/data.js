// TIDEBOUND — static game data: terrain, classes, skills, enemies, boons.
// Everything the engine, AI, renderer and UI need to agree on lives here so
// balance changes touch one file. Names and fiction are original: the Lantern
// Wardens hold a drowning archipelago against the Hollow Tide, and the sea
// itself is a combatant — every second round the tide rises and low ground
// floods, so where you stand matters as much as who you hit.

// ---------------------------------------------------------------- terrain
// elev: tide floods a tile when tideLevel > elev. move: entry cost.
// cover: hit-chance penalty for attackers shooting into the tile.
// def: flat damage reduction for a unit standing there. blocks: line of sight.
export const TERRAIN = {
  '.': { id: 'sand',    name: 'Sandbar',    elev: 1, move: 1, cover: 0,  def: 0, pass: true,  desc: 'Firm wet sand. Floods when the tide reaches 2.' },
  ',': { id: 'shallows',name: 'Shallows',   elev: 0, move: 2, cover: 0,  def: 0, pass: true,  desc: 'Ankle-deep water. Slow going, and the first ground the tide takes.' },
  '~': { id: 'deep',    name: 'Deep water', elev: -1, move: 99, cover: 0, def: 0, pass: false, desc: 'Too deep to wade. Only the Hollow Tide swims here.' },
  '^': { id: 'perch',   name: 'Perch rock', elev: 3, move: 2, cover: 10, def: 1, pass: true,  desc: 'High ground: +10 accuracy, +1 range for ranged attacks, never floods.' },
  '=': { id: 'causeway',name: 'Causeway',   elev: 2, move: 1, cover: 0,  def: 0, pass: true,  desc: 'Old brass-bound stone. Stays dry until the tide peaks.' },
  'c': { id: 'coral',   name: 'Coral cover',elev: 1, move: 2, cover: 25, def: 1, pass: true,  desc: 'Branching coral: attackers suffer -25 accuracy against you.' },
  'k': { id: 'kelp',    name: 'Kelp bed',   elev: 0, move: 2, cover: 15, def: 0, pass: true,  desc: 'Concealing kelp: -15 accuracy to be hit, but it floods early.' },
  '#': { id: 'reefwall',name: 'Reef wall',  elev: 3, move: 99, cover: 0, def: 0, pass: false, blocks: true, desc: 'A wall of living reef. Blocks movement and sight.' },
  'S': { id: 'shrine',  name: 'Lantern shrine', elev: 2, move: 1, cover: 10, def: 1, pass: true, desc: 'A warded lantern. Wardens standing here mend 4 HP each round.' },
  'B': { id: 'beacon',  name: 'Tide beacon', elev: 2, move: 1, cover: 0, def: 0, pass: true, desc: 'End a Warden activation here to light the beacon.' },
};

// ------------------------------------------------------------------ skills
// target: enemy | ally | tile | self | line. power multiplies attack (or heal).
// fx tags are interpreted by engine.applySkill: push, pull, stun, poison,
// soaked, marked, shield, heal, cleanse, mine, summon, wave, dash, root.
export const SKILLS = {
  // Warden
  shieldbash: { name: 'Shield Bash', icon: '⛨', cd: 3, range: [1, 1], target: 'enemy', power: 0.7, fx: ['stun'], desc: 'Slam with the tower shield: 70% damage and Stun (lose next activation).' },
  bulwark:    { name: 'Bulwark', icon: '⬢', cd: 4, range: [0, 0], target: 'self', power: 0, fx: ['shield:14', 'taunt'], desc: 'Gain a 14-point shield. Adjacent enemies must target you if they can.' },
  // Harpooner
  pierce:     { name: 'Piercing Harpoon', icon: '➶', cd: 3, range: [2, 4], target: 'line', power: 1.0, fx: ['pierce'], desc: 'A harpoon through everything in a straight line, ignoring cover.' },
  pin:        { name: 'Pinning Shot', icon: '⚓', cd: 3, range: [2, 3], target: 'enemy', power: 0.8, fx: ['root'], desc: '80% damage and Root: the target cannot move next activation.' },
  // Tidecaller
  wave:       { name: 'Breaker Wave', icon: '≈', cd: 3, range: [1, 3], target: 'tile', aoe: 1, power: 1.0, fx: ['push:2', 'soaked'], desc: 'A crashing wave: full damage in a plus, pushing enemies 2 tiles and Soaking them.' },
  undertow:   { name: 'Undertow', icon: '↺', cd: 3, range: [1, 3], target: 'enemy', power: 0.8, fx: ['pull:2', 'soaked'], desc: 'Drag an enemy 2 tiles toward you and Soak it (+3 damage taken from lightning & snaps).' },
  // Mender
  mend:       { name: 'Lantern Mend', icon: '✚', cd: 0, range: [0, 2], target: 'ally', power: 1.6, fx: ['heal', 'cleanse'], desc: 'Restore HP equal to 160% of attack and cleanse poison/stun.' },
  ward:       { name: 'Lantern Ward', icon: '☀', cd: 3, range: [0, 3], target: 'ally', power: 0, fx: ['shield:12'], desc: 'Wrap an ally in lantern-light: a 12-point shield.' },
  // Reef Runner
  flurry:     { name: 'Twin Flurry', icon: '✂', cd: 3, range: [1, 1], target: 'enemy', power: 0.65, fx: ['double'], desc: 'Two quick cuts at 65% damage each. Crits roll separately.' },
  dash:       { name: 'Reef Dash', icon: '➤', cd: 3, range: [0, 0], target: 'self', power: 0, fx: ['dash'], desc: 'Move again, up to your full movement. Does not use your action.' },
  // Bombardier
  lob:        { name: 'Powder Lob', icon: '✸', cd: 2, range: [2, 4], target: 'tile', aoe: 1, power: 1.1, fx: ['burn'], desc: 'Lobbed powder charge: 110% damage in a plus and Burning (3/round). Arcs over walls.' },
  mine:       { name: 'Tide Mine', icon: '✹', cd: 2, range: [1, 2], target: 'tile', power: 0, fx: ['mine'], desc: 'Plant a mine: the next enemy to step adjacent takes 12 damage.' },
  // Enemies
  snap:       { name: 'Claw Snap', icon: '🦀', cd: 2, range: [1, 1], target: 'enemy', power: 1.15, fx: ['snapsoaked'], desc: 'Heavy claws. +6 damage against Soaked targets.' },
  spit:       { name: 'Venom Spit', icon: '☣', cd: 2, range: [2, 3], target: 'enemy', power: 0.8, fx: ['poison'], desc: '80% damage and Poison (4 damage per round, 3 rounds).' },
  curse:      { name: 'Drowning Curse', icon: '◉', cd: 3, range: [1, 3], target: 'enemy', power: 0.6, fx: ['marked'], desc: 'Mark a Warden: +4 damage from every Hollow Tide attack.' },
  darkmend:   { name: 'Black Mend', icon: '✚', cd: 2, range: [0, 2], target: 'ally', power: 1.8, fx: ['heal'], desc: 'Knit a fellow horror back together.' },
  slam:       { name: 'Reef Slam', icon: '⬣', cd: 3, range: [0, 0], target: 'self', aoe: 1, power: 0.9, fx: ['push:1'], desc: 'Slam the reef: 90% damage to everything adjacent, pushed 1 tile.' },
  // Boss — the Mother of Tides
  grasp:      { name: 'Drowning Grasp', icon: '✋', cd: 3, range: [1, 3], target: 'enemy', power: 1.0, fx: ['pull:2', 'soaked'], desc: 'Tentacles drag a Warden into the shallows.' },
  calltide:   { name: 'Call the Tide', icon: '≋', cd: 4, range: [0, 0], target: 'self', power: 0, fx: ['summon:2', 'tideup'], desc: 'The sea answers: two Skitters surface and the tide rises at once.' },
  bellwave:   { name: 'Bell Toll Wave', icon: '♩', cd: 4, range: [0, 0], target: 'self', power: 1.2, fx: ['wavefront'], desc: 'Telegraphs two rows; next activation a wall of water crashes through them.' },
};

export const STATUS_INFO = {
  poison: { icon: '☣', name: 'Poisoned', color: '#9be15d', desc: '4 damage at the start of each activation.' },
  burn:   { icon: '♨', name: 'Burning', color: '#ff9a3d', desc: '3 damage at the start of each activation.' },
  stun:   { icon: '✦', name: 'Stunned', color: '#ffd94d', desc: 'Loses the next activation.' },
  root:   { icon: '⚓', name: 'Rooted', color: '#c9a86a', desc: 'Cannot move on the next activation.' },
  soaked: { icon: '💧', name: 'Soaked', color: '#57c7ff', desc: 'Takes +3 from snaps and lightning; tide damage doubled.' },
  marked: { icon: '◉', name: 'Marked', color: '#ff5d7a', desc: '+4 damage from every enemy attack.' },
  shield: { icon: '⬢', name: 'Shielded', color: '#ffe9a8', desc: 'Absorbs damage before HP.' },
  taunt:  { icon: '⛨', name: 'Bulwark', color: '#ffd94d', desc: 'Adjacent enemies must attack this unit.' },
};

// ----------------------------------------------------------------- classes
export const CLASSES = {
  warden: {
    name: 'Warden', role: 'Tank · control', glyph: '⛨', color: '#ffb84d', dark: '#8a5a1d',
    hp: 40, atk: 10, def: 5, spd: 5, move: 4, range: [1, 1], acc: 90, eva: 5, crit: 5,
    weapon: 'Tower shield & maul', skills: ['shieldbash', 'bulwark'],
    desc: 'Holds the causeway so others do not have to. Stuns, taunts, endures.',
  },
  harpooner: {
    name: 'Harpooner', role: 'Ranged · pierce', glyph: '➶', color: '#57c7ff', dark: '#1d5a7a',
    hp: 28, atk: 12, def: 2, spd: 7, move: 4, range: [2, 3], acc: 88, eva: 12, crit: 15,
    weapon: 'Whalebone harpoon', skills: ['pierce', 'pin'],
    desc: 'Pins horrors to the reef from three tiles out. Loves high ground.',
  },
  tidecaller: {
    name: 'Tidecaller', role: 'AoE · displacement', glyph: '≈', color: '#3ddad7', dark: '#14706e',
    hp: 26, atk: 12, def: 1, spd: 6, move: 4, range: [1, 2], acc: 86, eva: 10, crit: 10,
    weapon: 'Conch staff', skills: ['wave', 'undertow'],
    desc: 'Shoves the Hollow Tide back into deep water — or into your mines.',
  },
  mender: {
    name: 'Lantern Mender', role: 'Healer · shields', glyph: '✚', color: '#ffe9a8', dark: '#9a7b2d',
    hp: 28, atk: 8, def: 2, spd: 6, move: 4, range: [1, 2], acc: 84, eva: 10, crit: 5,
    weapon: 'Lantern pole', skills: ['mend', 'ward'],
    desc: 'Carries the light that keeps Wardens standing. Protect her.',
  },
  runner: {
    name: 'Reef Runner', role: 'Flanker · burst', glyph: '➤', color: '#ff8fb2', dark: '#8a2d4d',
    hp: 30, atk: 11, def: 2, spd: 11, move: 6, range: [1, 1], acc: 92, eva: 22, crit: 25,
    weapon: 'Twin coral knives', skills: ['flurry', 'dash'],
    desc: 'First to act, hardest to hit, gone before the tide turns.',
  },
  bombardier: {
    name: 'Bombardier', role: 'Artillery · mines', glyph: '✸', color: '#ff9a3d', dark: '#8a4d14',
    hp: 29, atk: 12, def: 3, spd: 4, move: 4, range: [2, 4], acc: 84, eva: 6, crit: 10,
    weapon: 'Deck mortar', skills: ['lob', 'mine'],
    desc: 'Arcs powder over reef walls and seeds the shallows with mines.',
  },
};

export const ENEMIES = {
  huskcrab: {
    name: 'Husk Crab', role: 'Armoured melee', glyph: '🦀', color: '#e0654f', dark: '#6e2a1d',
    hp: 32, atk: 9, def: 6, spd: 3, move: 3, range: [1, 1], acc: 84, eva: 2, crit: 5,
    weapon: 'Husk claws', skills: ['snap'], xp: 30,
    desc: 'A drowned sailor still wearing his shell. Slow, hard, relentless.',
  },
  spitter: {
    name: 'Venom Eel', role: 'Ranged · poison', glyph: '☣', color: '#9be15d', dark: '#3d6420',
    hp: 21, atk: 9, def: 1, spd: 6, move: 4, range: [2, 3], acc: 86, eva: 14, crit: 8,
    weapon: 'Venom sacs', skills: ['spit'], xp: 30,
    desc: 'Spits from the kelp and lets the poison do the walking.',
  },
  acolyte: {
    name: 'Drowned Acolyte', role: 'Support · curse', glyph: '◉', color: '#b48cff', dark: '#4d2d8a',
    hp: 23, atk: 8, def: 2, spd: 5, move: 4, range: [1, 2], acc: 84, eva: 8, crit: 5,
    weapon: 'Black prayer', skills: ['darkmend', 'curse'], xp: 40,
    desc: 'Mends its kin and marks Wardens for the deep.',
  },
  skitter: {
    name: 'Skitter', role: 'Swarm flanker', glyph: '✳', color: '#ff5d7a', dark: '#7a1d33',
    hp: 15, atk: 8, def: 0, spd: 11, move: 6, range: [1, 1], acc: 88, eva: 20, crit: 15,
    weapon: 'Needle legs', skills: [], xp: 20,
    desc: 'Fast, fragile, and never alone. +2 damage per adjacent Skitter.',
  },
  reefgolem: {
    name: 'Reef Golem', role: 'Siege brute', glyph: '⬣', color: '#c9a86a', dark: '#5f4a24',
    hp: 44, atk: 11, def: 8, spd: 2, move: 3, range: [1, 1], acc: 82, eva: 0, crit: 5,
    weapon: 'Living reef', skills: ['slam'], xp: 60,
    desc: 'A walking breakwater. Do not stand next to it in a group.',
  },
  mother: {
    name: 'Mother of Tides', role: 'BOSS · the Drowned Bell', glyph: '♩', color: '#7ae0ff', dark: '#14425e',
    hp: 118, atk: 12, def: 5, spd: 6, move: 3, range: [1, 3], acc: 88, eva: 5, crit: 10,
    weapon: 'Bell & tentacle', skills: ['grasp', 'calltide', 'bellwave'], xp: 300, boss: true,
    desc: 'The bell that sank with the fleet, grown vast and patient. She tolls, and the sea stands up.',
  },
  keeper: {
    name: 'Lantern Keeper', role: 'Escort', glyph: '☀', color: '#ffe9a8', dark: '#9a7b2d',
    hp: 40, atk: 4, def: 3, spd: 4, move: 3, range: [1, 1], acc: 70, eva: 5, crit: 0,
    weapon: 'Old lantern', skills: [], xp: 0,
    desc: 'Old Tam, last keeper of the drowned light. Get him to the shrine.',
  },
};

// ------------------------------------------------------------------- boons
// One chosen after each victory; they stack across the campaign.
export const BOONS = [
  { id: 'boots',    icon: '🥾', name: 'Dry Boots',        desc: 'Wardens ignore flooded-tile damage and slow.' },
  { id: 'lanterns', icon: '🏮', name: 'Brighter Lanterns', desc: 'All healing and shields +40%.' },
  { id: 'powder',   icon: '🧨', name: 'Hot Powder',       desc: 'Bombardier & Tidecaller damage +3.' },
  { id: 'eyes',     icon: '👁', name: 'Gull Eyes',        desc: 'All Wardens +8 accuracy, +8 crit.' },
  { id: 'plating',  icon: '🛡', name: 'Brass Plating',    desc: 'All Wardens +2 defence.' },
  { id: 'sails',    icon: '⛵', name: 'Tailwind Sails',   desc: 'All Wardens +1 movement.' },
  { id: 'second',   icon: '🌊', name: 'Second Wind',      desc: 'Wardens mend 3 HP at the start of their activation.' },
  { id: 'barbs',    icon: '🪝', name: 'Barbed Hooks',     desc: 'Counterattacks deal full damage instead of half.' },
  { id: 'charts',   icon: '🗺', name: 'Tide Charts',      desc: 'The tide rises one round later on every map.' },
];

export const WARDEN_NAMES = {
  warden: 'Bram', harpooner: 'Sella', tidecaller: 'Miren',
  mender: 'Odette', runner: 'Pip', bombardier: 'Hask',
};
