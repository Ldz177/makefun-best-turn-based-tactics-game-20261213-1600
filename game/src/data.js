// TIDEBOUND — static game data: 14 terrains, 10 Warden classes, 11 horrors
// + 3 elites + boss, 18 boons, 24 equipment pieces. Everything the engine,
// AI, renderer and UI need to agree on lives here so balance changes touch
// one file. Names and fiction are original: the Lantern Wardens hold a
// drowning archipelago against the Hollow Tide, and the sea itself is a
// combatant — every second round the tide rises and low ground floods, so
// where you stand matters as much as who you hit.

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
  'm': { id: 'mangrove',name: 'Mangrove roots', elev: 1, move: 2, cover: 20, def: 1, pass: true, desc: 'Tangled roots: -20 accuracy to be hit, +1 defence, slow going.' },
  'v': { id: 'vent',    name: 'Ember vent', elev: 2, move: 2, cover: 0, def: 0, pass: true, hazard: 3, desc: 'Volcanic vent: whoever stands here at round start takes 3 fire damage. Stays dry.' },
  'i': { id: 'ice',     name: 'Ice floe',   elev: 1, move: 1, cover: 0, def: 0, pass: true, eva: 12, desc: 'Slick ice: +12 evasion while standing here, but it floods at tide 2.' },
  'r': { id: 'wreck',   name: 'Wreck deck', elev: 2, move: 2, cover: 15, def: 2, pass: true, desc: 'Broken hull plating: -15 accuracy to be hit, +2 defence, dry until the peak.' },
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
  // Stormcaller
  chain:      { name: 'Chain Lightning', icon: 'ϟ', cd: 3, range: [1, 3], target: 'enemy', power: 0.9, fx: ['chain', 'soaked'], desc: '90% damage; lightning jumps to the nearest horror within 2 tiles (60%). Soaks both.' },
  tempest:    { name: 'Tempest Ward', icon: '🌀', cd: 4, range: [0, 0], target: 'self', aoe: 1, power: 0.7, fx: ['push:2', 'soaked'], desc: 'A ring of storm-wind: 70% damage to adjacent horrors, pushed 2 tiles and Soaked.' },
  // Duelist
  lunge:      { name: 'Piercing Lunge', icon: '🗡', cd: 2, range: [1, 2], target: 'enemy', power: 1.15, fx: ['root'], desc: 'A fencing lunge from 2 tiles: 115% damage and Root. Ignores cover.' },
  riposte:    { name: 'Riposte Stance', icon: '🤺', cd: 4, range: [0, 0], target: 'self', power: 0, fx: ['shield:10', 'riposte'], desc: 'Gain a 10-point shield; counterattacks deal 150% damage for 2 rounds.' },
  // Engineer
  sentry:     { name: 'Sentry Mine', icon: '⚙', cd: 2, range: [1, 2], target: 'tile', power: 0, fx: ['mine:18'], desc: 'Plant a heavy sentry mine: the next horror to step adjacent takes 18 damage.' },
  repair:     { name: 'Field Repair', icon: '🔧', cd: 3, range: [0, 2], target: 'ally', power: 1.1, fx: ['heal', 'shield:8'], desc: 'Patch an ally up: heal 110% of attack and add an 8-point shield.' },
  // Oracle
  foresight:  { name: 'Foresight', icon: '🔮', cd: 3, range: [0, 3], target: 'ally', power: 0, fx: ['bless', 'shield:6'], desc: 'Bless an ally (+3 damage, +10 accuracy for 3 rounds) and shield them for 6.' },
  starfall:   { name: 'Starfall', icon: '☄', cd: 3, range: [2, 4], target: 'tile', aoe: 1, power: 0.9, fx: ['marked', 'soaked'], desc: 'A drowned star crashes down: 90% damage in a plus, Marking and Soaking horrors.' },
  // Enemies
  snap:       { name: 'Claw Snap', icon: '🦀', cd: 2, range: [1, 1], target: 'enemy', power: 1.15, fx: ['snapsoaked'], desc: 'Heavy claws. +6 damage against Soaked targets.' },
  spit:       { name: 'Venom Spit', icon: '☣', cd: 2, range: [2, 3], target: 'enemy', power: 0.8, fx: ['poison'], desc: '80% damage and Poison (4 damage per round, 3 rounds).' },
  curse:      { name: 'Drowning Curse', icon: '◉', cd: 3, range: [1, 3], target: 'enemy', power: 0.6, fx: ['marked'], desc: 'Mark a Warden: +4 damage from every Hollow Tide attack.' },
  darkmend:   { name: 'Black Mend', icon: '✚', cd: 2, range: [0, 2], target: 'ally', power: 1.8, fx: ['heal'], desc: 'Knit a fellow horror back together.' },
  slam:       { name: 'Reef Slam', icon: '⬣', cd: 3, range: [0, 0], target: 'self', aoe: 1, power: 0.9, fx: ['push:1'], desc: 'Slam the reef: 90% damage to everything adjacent, pushed 1 tile.' },
  drownblade:{ name: 'Drowned Blade', icon: '🗡', cd: 3, range: [1, 1], target: 'enemy', power: 1.1, fx: ['stun'], desc: 'A rusted greatsword: 110% damage and Stun.' },
  leech:     { name: 'Lantern Leech', icon: '🪱', cd: 3, range: [1, 3], target: 'enemy', power: 0.7, fx: ['pull:1', 'marked'], desc: 'Drags a Warden 1 tile closer and Marks them for the deep.' },
  maul:      { name: 'Tide Maul', icon: '🐺', cd: 3, range: [1, 1], target: 'enemy', power: 0.65, fx: ['double'], desc: 'Two snapping bites at 65% damage each.' },
  hexmend:   { name: 'Coral Hex', icon: '🪸', cd: 3, range: [1, 3], target: 'enemy', power: 0.7, fx: ['poison', 'marked'], desc: '70% damage, Poison and Marked.' },
  kegburst:  { name: 'Powder Keg Burst', icon: '🧨', cd: 3, range: [0, 0], target: 'self', aoe: 1, power: 1.0, fx: ['burn', 'push:1'], desc: 'Detonates its powder keg: 100% damage to adjacent Wardens, Burning, pushed 1.' },
  sting:     { name: 'Glass Sting', icon: '🪼', cd: 3, range: [2, 3], target: 'enemy', power: 0.75, fx: ['soaked', 'stun'], desc: '75% damage, Soaked and Stunned.' },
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
  bless:  { icon: '🔮', name: 'Blessed', color: '#c9b8ff', desc: '+3 damage and +10 accuracy.' },
  riposte:{ icon: '🤺', name: 'Riposte', color: '#ffd9a8', desc: 'Counterattacks deal 150% damage.' },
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
  stormcaller: {
    name: 'Stormcaller', role: 'Chain lightning', glyph: 'ϟ', color: '#b8a8ff', dark: '#3d2d7a',
    hp: 25, atk: 13, def: 1, spd: 8, move: 4, range: [1, 3], acc: 87, eva: 12, crit: 18,
    weapon: 'Copper storm-rod', skills: ['chain', 'tempest'],
    desc: 'Calls the storm down in arcs. Soaked horrors conduct beautifully.',
  },
  duelist: {
    name: 'Duelist', role: 'Counter · lunge', glyph: '🤺', color: '#ffd9a8', dark: '#7a4d1d',
    hp: 31, atk: 12, def: 3, spd: 10, move: 5, range: [1, 1], acc: 94, eva: 20, crit: 22,
    weapon: 'Brass rapier', skills: ['lunge', 'riposte'],
    desc: 'Fences the tide one horror at a time — and punishes every reply.',
  },
  engineer: {
    name: 'Engineer', role: 'Mines · repair', glyph: '⚙', color: '#a8d8b8', dark: '#2d5a3d',
    hp: 30, atk: 10, def: 4, spd: 5, move: 4, range: [1, 2], acc: 86, eva: 8, crit: 8,
    weapon: 'Wrench & rivet gun', skills: ['sentry', 'repair'],
    desc: 'Keeps the lanterns, the causeways and the Wardens bolted together.',
  },
  oracle: {
    name: 'Oracle', role: 'Bless · starfall', glyph: '🔮', color: '#e8b8ff', dark: '#5a2d7a',
    hp: 24, atk: 11, def: 1, spd: 7, move: 4, range: [1, 3], acc: 88, eva: 14, crit: 12,
    weapon: 'Drowned astrolabe', skills: ['foresight', 'starfall'],
    desc: 'Reads the tide in dead stars and tells you where not to stand.',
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
  knight: {
    name: 'Drowned Knight', role: 'Armoured duellist', glyph: '🗡', color: '#a8b8c8', dark: '#3d4a5a',
    hp: 38, atk: 11, def: 6, spd: 5, move: 4, range: [1, 1], acc: 88, eva: 6, crit: 12,
    weapon: 'Rusted greatsword', skills: ['drownblade'], xp: 55,
    desc: 'Still keeping an oath to a fleet that sank a century ago.',
  },
  leech: {
    name: 'Lantern Leech', role: 'Pull · mark', glyph: '🪱', color: '#d88ab8', dark: '#6e2d4d',
    hp: 24, atk: 9, def: 2, spd: 6, move: 4, range: [1, 3], acc: 86, eva: 12, crit: 8,
    weapon: 'Lamprey maw', skills: ['leech'], xp: 40,
    desc: 'It does not want your blood. It wants your light, and it pulls.',
  },
  hound: {
    name: 'Tide Hound', role: 'Fast mauler', glyph: '🐺', color: '#7ab8d8', dark: '#2d4d6e',
    hp: 22, atk: 10, def: 1, spd: 12, move: 6, range: [1, 1], acc: 90, eva: 18, crit: 15,
    weapon: 'Barnacle fangs', skills: ['maul'], xp: 35,
    desc: 'A harbour dog, once. The tide taught it new tricks.',
  },
  witch: {
    name: 'Coral Witch', role: 'Hex · mend', glyph: '🪸', color: '#ff9ac8', dark: '#7a2d5a',
    hp: 26, atk: 10, def: 2, spd: 6, move: 4, range: [1, 3], acc: 87, eva: 10, crit: 10,
    weapon: 'Coral hex', skills: ['hexmend', 'darkmend'], xp: 50,
    desc: 'She sings to the coral, and the coral sings back, wrong.',
  },
  kegcrab: {
    name: 'Powder-Keg Crab', role: 'Explosive brute', glyph: '🧨', color: '#ffb84d', dark: '#7a4d14',
    hp: 34, atk: 11, def: 4, spd: 4, move: 3, range: [1, 1], acc: 84, eva: 4, crit: 10,
    weapon: 'Stolen powder keg', skills: ['kegburst', 'snap'], xp: 55,
    desc: 'Do not stand next to it. It knows what the keg is for.',
  },
  jelly: {
    name: 'Glass Jelly', role: 'Stun · soak', glyph: '🪼', color: '#aee9ff', dark: '#2d6e8a',
    hp: 20, atk: 10, def: 0, spd: 7, move: 4, range: [2, 3], acc: 88, eva: 16, crit: 10,
    weapon: 'Glass tentacles', skills: ['sting'], xp: 40,
    desc: 'Beautiful, transparent, and full of yesterday\u2019s lightning.',
  },
  elite_crab: {
    name: '👑 Barnacle King', role: 'ELITE · chapter terror', glyph: '👑', color: '#ff8a5d', dark: '#7a2d14',
    hp: 72, atk: 13, def: 8, spd: 4, move: 3, range: [1, 1], acc: 88, eva: 4, crit: 12,
    weapon: 'Crown of barnacles', skills: ['snap', 'slam'], xp: 160, elite: true,
    desc: 'The husk-crabs crowned the biggest of them. He accepts tribute in Wardens.',
  },
  elite_witch: {
    name: '👑 Choir Mother', role: 'ELITE · chapter terror', glyph: '👑', color: '#e88aff', dark: '#5a1d7a',
    hp: 58, atk: 13, def: 4, spd: 7, move: 4, range: [1, 3], acc: 90, eva: 12, crit: 15,
    weapon: 'Black choir', skills: ['hexmend', 'darkmend', 'curse'], xp: 170, elite: true,
    desc: 'Every acolyte you silenced was singing her name.',
  },
  elite_knight: {
    name: '👑 The Sunken Admiral', role: 'ELITE · chapter terror', glyph: '👑', color: '#d8e4f0', dark: '#2d3a4a',
    hp: 78, atk: 14, def: 7, spd: 6, move: 4, range: [1, 2], acc: 92, eva: 8, crit: 18,
    weapon: 'Admiral\u2019s sabre', skills: ['drownblade', 'grasp'], xp: 190, elite: true,
    desc: 'He went down with his ship. He has decided you will too.',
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
  { id: 'vitality', icon: '❤', name: 'Salt Vitality',    desc: 'All Wardens +8 max HP.' },
  { id: 'swift',    icon: '💨', name: 'Gull Swiftness',   desc: 'All Wardens +2 speed (act earlier).' },
  { id: 'keen',     icon: '🎯', name: 'Keen Lanterns',    desc: 'All Wardens +6 accuracy, +6 crit.' },
  { id: 'power',    icon: '⚔', name: 'Heavy Hands',      desc: 'All Wardens +2 attack.' },
  { id: 'focus',    icon: '🧭', name: 'Tide Focus',       desc: 'Warden skill cooldowns are 1 round shorter (min 1).' },
  { id: 'venom',    icon: '☣', name: 'Eel Venom',        desc: 'Warden hits have a 35% chance to Poison.' },
  { id: 'lifesteal',icon: '🩸', name: 'Harbour Leech',    desc: 'Wardens mend 4 HP whenever they fell a horror.' },
  { id: 'aegis',    icon: '⬢', name: 'Dawn Aegis',       desc: 'Wardens start every battle with a 9-point shield.' },
  { id: 'scholar',  icon: '📚', name: 'Chart Scholar',    desc: 'Wardens gain +50% XP.' },
];

// --------------------------------------------------------------- equipment
// 24 pieces; after each victory draft 1 of 3 and give it to a Warden.
// bonus is merged into that Warden's stats by the engine every battle.
export const EQUIPMENT = [
  { id: 'g1', icon: '🗡', name: 'Whalebone Dirk', slot: 'Weapon', bonus: { atk: 2, crit: 6 }, desc: '+2 attack, +6 crit.' },
  { id: 'g2', icon: '🔱', name: 'Admiral\u2019s Trident', slot: 'Weapon', bonus: { atk: 3 }, desc: '+3 attack.' },
  { id: 'g3', icon: '🏹', name: 'Gull-Feather Bow', slot: 'Weapon', bonus: { atk: 1, acc: 10 }, desc: '+1 attack, +10 accuracy.' },
  { id: 'g4', icon: '🔨', name: 'Bell-Metal Maul', slot: 'Weapon', bonus: { atk: 2, hp: 4 }, desc: '+2 attack, +4 HP.' },
  { id: 'g5', icon: 'ϟ', name: 'Copper Storm-Rod', slot: 'Weapon', bonus: { atk: 2, spd: 1 }, desc: '+2 attack, +1 speed.' },
  { id: 'g6', icon: '🧨', name: 'Dry Powder Horn', slot: 'Weapon', bonus: { atk: 2, crit: 4 }, desc: '+2 attack, +4 crit.' },
  { id: 'g7', icon: '🛡', name: 'Brass Tower Shield', slot: 'Armour', bonus: { def: 2, hp: 4 }, desc: '+2 defence, +4 HP.' },
  { id: 'g8', icon: '🦀', name: 'Husk-Crab Plate', slot: 'Armour', bonus: { def: 3, spd: -1 }, desc: '+3 defence, -1 speed.' },
  { id: 'g9', icon: '🪸', name: 'Coral Mail', slot: 'Armour', bonus: { def: 1, hp: 8 }, desc: '+1 defence, +8 HP.' },
  { id: 'g10', icon: '🧥', name: 'Oilskin Greatcoat', slot: 'Armour', bonus: { def: 1, eva: 6 }, desc: '+1 defence, +6 evasion.' },
  { id: 'g11', icon: '⛑', name: 'Diver\u2019s Helm', slot: 'Armour', bonus: { def: 2, acc: 4 }, desc: '+2 defence, +4 accuracy.' },
  { id: 'g12', icon: '🐚', name: 'Conch Pauldrons', slot: 'Armour', bonus: { hp: 10, def: 1 }, desc: '+10 HP, +1 defence.' },
  { id: 'g13', icon: '🥾', name: 'Reef-Runner Boots', slot: 'Boots', bonus: { move: 1, eva: 4 }, desc: '+1 movement, +4 evasion.' },
  { id: 'g14', icon: '🩴', name: 'Ice-Floe Sandals', slot: 'Boots', bonus: { move: 1, spd: 1 }, desc: '+1 movement, +1 speed.' },
  { id: 'g15', icon: '⚓', name: 'Anchor Greaves', slot: 'Boots', bonus: { def: 2, hp: 6, move: 0 }, desc: '+2 defence, +6 HP.' },
  { id: 'g16', icon: '🧭', name: 'Tide Compass', slot: 'Trinket', bonus: { acc: 8, spd: 1 }, desc: '+8 accuracy, +1 speed.' },
  { id: 'g17', icon: '🔮', name: 'Drowned Astrolabe', slot: 'Trinket', bonus: { atk: 1, crit: 8 }, desc: '+1 attack, +8 crit.' },
  { id: 'g18', icon: '🏮', name: 'Pocket Lantern', slot: 'Trinket', bonus: { hp: 6, acc: 5 }, desc: '+6 HP, +5 accuracy.' },
  { id: 'g19', icon: '🪝', name: 'Barbed Gaff', slot: 'Weapon', bonus: { atk: 1, crit: 10 }, desc: '+1 attack, +10 crit.' },
  { id: 'g20', icon: '💎', name: 'Tideglass Charm', slot: 'Trinket', bonus: { eva: 10, spd: 1 }, desc: '+10 evasion, +1 speed.' },
  { id: 'g21', icon: '🧤', name: 'Sailor\u2019s Grip Gloves', slot: 'Armour', bonus: { atk: 1, def: 1, hp: 4 }, desc: '+1 attack, +1 defence, +4 HP.' },
  { id: 'g22', icon: '🎩', name: 'Keeper\u2019s Hat', slot: 'Trinket', bonus: { hp: 8, eva: 5 }, desc: '+8 HP, +5 evasion.' },
  { id: 'g23', icon: '📿', name: 'Pearl Prayer Beads', slot: 'Trinket', bonus: { atk: 2, hp: 4 }, desc: '+2 attack, +4 HP.' },
  { id: 'g24', icon: '👑', name: 'Barnacle Crown', slot: 'Trinket', bonus: { atk: 2, def: 2, hp: 6 }, desc: '+2 attack, +2 defence, +6 HP. Fit for a king.' },
];

export const WARDEN_NAMES = {
  warden: 'Bram', harpooner: 'Sella', tidecaller: 'Miren',
  mender: 'Odette', runner: 'Pip', bombardier: 'Hask',
  stormcaller: 'Vex', duelist: 'Cato', engineer: 'Nell', oracle: 'Sybil',
};
