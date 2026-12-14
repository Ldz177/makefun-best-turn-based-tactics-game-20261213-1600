// Canvas renderer: the board, terrain, unit sprites (all drawn with paths —
// no image assets), range overlays, telegraphs, particles and floating
// combat text. The palette is a drowning archipelago at dusk: deep teal sea,
// warm sand and coral, brass lantern-light. Every class and horror has its
// own silhouette so the grid reads at a glance, even shrunk in a thumbnail.

import { TERRAIN, STATUS_INFO } from './data.js';
import { MAP_W, MAP_H } from './maps.js';
import { tileHash } from './rng.js';

export const TILE = 64;
export const BOARD_W = MAP_W * TILE;
export const BOARD_H = MAP_H * TILE;

const INK = '#12262e';
const SAND = ['#dec08a', '#d3ae72', '#e8ca96'];
const WATER = '#17617a';
const WATER_DEEP = '#0d4258';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
}
function poly(ctx, pts, color) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function line(ctx, x0, y0, x1, y1, color, w = 2) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke();
}

// ------------------------------------------------------------------- tiles
function drawWater(ctx, px, py, x, y, time, deep) {
  const g = ctx.createLinearGradient(px, py, px, py + TILE);
  g.addColorStop(0, deep ? WATER_DEEP : WATER);
  g.addColorStop(1, deep ? '#09303f' : '#12506a');
  ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(160,230,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const wy = py + 14 + i * 18 + Math.sin(time * 1.6 + x * 1.3 + y + i * 2.1) * 2.5;
    const wx = px + 8 + tileHash(x, y, i) * 18;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 9, wy - 4, wx + 18, wy);
    ctx.quadraticCurveTo(wx + 27, wy + 4, wx + 36, wy);
    ctx.stroke();
  }
  if (deep && tileHash(x, y, 9) > 0.72) {
    ellipse(ctx, px + 16 + tileHash(x, y, 3) * 32, py + 20 + tileHash(x, y, 4) * 24, 7, 3, 'rgba(200,245,255,0.18)');
  }
}

function drawSandBase(ctx, px, py, x, y, tone = 0) {
  ctx.fillStyle = SAND[Math.floor(tileHash(x, y, 1) * 3 + tone) % 3];
  ctx.fillRect(px, py, TILE, TILE);
  // wet sheen at the bottom edge + speckles and shells
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fillRect(px, py + TILE - 7, TILE, 7);
  for (let i = 0; i < 7; i++) {
    const sx = px + 6 + tileHash(x, y, 10 + i) * 52;
    const sy = py + 6 + tileHash(x, y, 20 + i) * 52;
    ellipse(ctx, sx, sy, 1.6, 1.1, 'rgba(146,110,64,0.5)');
  }
  if (tileHash(x, y, 7) > 0.8) {
    const sx = px + 14 + tileHash(x, y, 8) * 36, sy = py + 14 + tileHash(x, y, 9) * 36;
    ctx.beginPath(); ctx.arc(sx, sy, 4, Math.PI, 0);
    ctx.fillStyle = '#fff3e0'; ctx.fill();
    ctx.strokeStyle = 'rgba(190,140,90,0.8)'; ctx.lineWidth = 1; ctx.stroke();
  }
}

function drawTile(ctx, battle, x, y, time) {
  const px = x * TILE, py = y * TILE;
  const ch = battle.charAt(x, y);
  const t = TERRAIN[ch];
  const flooded = battle.flooded(x, y);

  if (ch === '~') { drawWater(ctx, px, py, x, y, time, true); return; }
  if (ch === ',' || ch === 'k') {
    // shallows: sand under a sheet of moving water
    drawSandBase(ctx, px, py, x, y);
    ctx.fillStyle = 'rgba(38,140,170,0.46)';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,240,255,0.5)'; ctx.lineWidth = 2;
    const wy = py + 20 + Math.sin(time * 2 + x + y * 2) * 3;
    ctx.beginPath(); ctx.moveTo(px + 6, wy);
    ctx.quadraticCurveTo(px + 20, wy - 5, px + 34, wy);
    ctx.quadraticCurveTo(px + 48, wy + 5, px + 58, wy); ctx.stroke();
    if (ch === 'k') { // kelp strands
      for (let i = 0; i < 5; i++) {
        const kx = px + 10 + i * 11 + tileHash(x, y, i) * 5;
        ctx.strokeStyle = i % 2 ? '#2e7d4f' : '#3fa065';
        ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(kx, py + 58);
        ctx.quadraticCurveTo(kx + Math.sin(time * 1.8 + i + x) * 6, py + 36, kx + Math.sin(time * 1.8 + i * 2) * 8, py + 14);
        ctx.stroke();
        ellipse(ctx, kx + Math.sin(time * 1.8 + i * 2) * 8, py + 13, 4, 6, '#57b877');
      }
    }
  } else if (ch === '=') {
    ctx.fillStyle = '#9a8a72'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#ab9a7e'; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = 'rgba(90,74,52,0.65)'; ctx.lineWidth = 2;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    line(ctx, px + 3, py + TILE / 2, px + TILE - 3, py + TILE / 2, 'rgba(90,74,52,0.45)', 2);
    // brass rivets
    for (const [rx, ry] of [[9, 9], [55, 9], [9, 55], [55, 55]]) ellipse(ctx, px + rx, py + ry, 2.6, 2.6, '#d9a84e');
  } else if (ch === '^') {
    drawSandBase(ctx, px, py, x, y);
    // raised rock plateau with a lit top face
    poly(ctx, [[px + 6, py + 54], [px + 14, py + 20], [px + 50, py + 20], [px + 58, py + 54]], '#8a7a63');
    poly(ctx, [[px + 14, py + 20], [px + 50, py + 20], [px + 54, py + 34], [px + 10, py + 34]], '#c9b18a');
    poly(ctx, [[px + 10, py + 34], [px + 54, py + 34], [px + 58, py + 54], [px + 6, py + 54]], '#77664e');
    ctx.strokeStyle = 'rgba(70,56,38,0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 20, py + 40); ctx.lineTo(px + 30, py + 50); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 44, py + 38); ctx.lineTo(px + 38, py + 50); ctx.stroke();
    // little flag of high ground
    line(ctx, px + 50, py + 20, px + 50, py + 6, '#5f4a24', 2);
    poly(ctx, [[px + 50, py + 6], [px + 61, py + 10], [px + 50, py + 14]], '#ffb84d');
  } else if (ch === '#') {
    drawWater(ctx, px, py, x, y, time, false);
    const rock = (cx, cy, r, c) => poly(ctx, [
      [cx - r, cy + r * 0.7], [cx - r * 0.6, cy - r * 0.5], [cx, cy - r],
      [cx + r * 0.7, cy - r * 0.4], [cx + r, cy + r * 0.7],
    ], c);
    rock(px + 20, py + 38, 19, '#5d6b66');
    rock(px + 44, py + 34, 22, '#6d7d76');
    rock(px + 33, py + 26, 15, '#82938a');
    // coral crust on top
    for (let i = 0; i < 4; i++) {
      const cx = px + 16 + tileHash(x, y, i) * 34, cy = py + 14 + tileHash(x, y, i + 5) * 12;
      line(ctx, cx, cy + 8, cx - 4, cy, '#ff8fb2', 3);
      line(ctx, cx, cy + 8, cx + 5, cy - 2, '#ff6b8a', 3);
      ellipse(ctx, cx - 4, cy, 2.6, 2.6, '#ffc2d4');
      ellipse(ctx, cx + 5, cy - 2, 2.6, 2.6, '#ffc2d4');
    }
    ctx.strokeStyle = 'rgba(220,250,255,0.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(px + 32, py + 52, 26, 6, 0, 0, Math.PI); ctx.stroke();
  } else if (ch === 'c') {
    drawSandBase(ctx, px, py, x, y);
    // branching coral cover
    const branch = (cx, cy, len, ang, w, c) => {
      const ex = cx + Math.cos(ang) * len, ey = cy + Math.sin(ang) * len;
      line(ctx, cx, cy, ex, ey, c, w);
      ellipse(ctx, ex, ey, w * 0.62, w * 0.62, '#ffd9e4');
      if (len > 9) {
        branch(ex, ey, len * 0.68, ang - 0.55, w * 0.72, c);
        branch(ex, ey, len * 0.68, ang + 0.5, w * 0.72, c);
      }
    };
    branch(px + 20, py + 56, 20, -Math.PI / 2 - 0.25, 6, '#f2708a');
    branch(px + 44, py + 58, 24, -Math.PI / 2 + 0.2, 7, '#e85d7d');
    ellipse(ctx, px + 32, py + 58, 24, 6, 'rgba(190,120,90,0.35)');
  } else if (ch === 'm') {
    drawSandBase(ctx, px, py, x, y);
    ctx.fillStyle = 'rgba(38,110,80,0.35)'; ctx.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 4; i++) { // mangrove trunks + canopy
      const tx = px + 12 + i * 14 + tileHash(x, y, i) * 6;
      line(ctx, tx, py + 58, tx - 5, py + 34, '#5a4630', 3.4);
      line(ctx, tx, py + 58, tx + 6, py + 36, '#5a4630', 3);
      ellipse(ctx, tx, py + 22, 13, 10, i % 2 ? '#2e7d4f' : '#3fa065');
      ellipse(ctx, tx - 4, py + 17, 8, 6, '#57b877');
    }
  } else if (ch === 'v') {
    ctx.fillStyle = '#4a3a34'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#5a463c'; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
    const glow = 0.7 + Math.sin(time * 5 + x * 2 + y) * 0.3;
    ellipse(ctx, px + 32, py + 36, 17, 11, `rgba(255,110,40,${0.75 * glow})`);
    ellipse(ctx, px + 32, py + 36, 10, 6, `rgba(255,190,80,${glow})`);
    ellipse(ctx, px + 32, py + 36, 4.5, 2.8, '#fff3d8');
    line(ctx, px + 8, py + 52, px + 24, py + 40, 'rgba(255,140,60,0.8)', 2.4);
    line(ctx, px + 56, py + 14, px + 42, py + 28, 'rgba(255,140,60,0.8)', 2.4);
    ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb84d'; ctx.fillText('♨ VENT', px + 32, py + 13);
  } else if (ch === 'i') {
    const g = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    g.addColorStop(0, '#cfeef8'); g.addColorStop(1, '#9fd4e8');
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 8 + tileHash(x, y, i) * 20, py + 12 + i * 18);
      ctx.lineTo(px + 30 + tileHash(x, y, i + 4) * 24, py + 20 + i * 16);
      ctx.stroke();
    }
    ellipse(ctx, px + 20 + tileHash(x, y, 8) * 24, py + 18, 9, 4, 'rgba(255,255,255,0.65)');
  } else if (ch === 'r') {
    ctx.fillStyle = '#7a5a3a'; ctx.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 4; i++) { // hull planks
      ctx.fillStyle = i % 2 ? '#8a6a44' : '#6e4f30';
      ctx.fillRect(px + 2, py + 3 + i * 15, TILE - 4, 12);
    }
    ctx.strokeStyle = 'rgba(50,34,18,0.7)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    line(ctx, px + 10, py + 56, px + 30, py + 12, 'rgba(60,40,20,0.55)', 3);
    for (const [rx, ry] of [[10, 10], [54, 10], [10, 54], [54, 54]]) ellipse(ctx, px + rx, py + ry, 2.6, 2.6, '#c8ccd0');
    ellipse(ctx, px + 46, py + 30, 8, 8, 'rgba(120,60,40,0.5)'); // rust
  } else {
    drawSandBase(ctx, px, py, x, y);
    if (ch === 'S') drawShrine(ctx, px, py, time, battle.shrine);
    if (ch === 'B') {
      const lit = battle.beacons.find((b) => b.x === x && b.y === y)?.lit;
      drawBeacon(ctx, px, py, time, lit);
    }
  }

  if (flooded) {
    ctx.fillStyle = 'rgba(23,110,150,0.52)';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(190,240,255,0.65)'; ctx.lineWidth = 2;
    const wy = py + 16 + Math.sin(time * 2.4 + x * 2 + y) * 3;
    ctx.beginPath(); ctx.moveTo(px + 4, wy);
    ctx.quadraticCurveTo(px + 20, wy - 5, px + 34, wy);
    ctx.quadraticCurveTo(px + 48, wy + 5, px + 60, wy); ctx.stroke();
  }
  // grid line
  ctx.strokeStyle = 'rgba(18,38,46,0.16)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawShrine(ctx, px, py, time, shrine) {
  const cx = px + 32, base = py + 56;
  ellipse(ctx, cx, base, 22, 6, 'rgba(120,90,50,0.4)');
  poly(ctx, [[cx - 13, base], [cx - 8, py + 26], [cx + 8, py + 26], [cx + 13, base]], '#8a7a63');
  poly(ctx, [[cx - 16, py + 28], [cx, py + 12], [cx + 16, py + 28]], '#5f4a24');
  const flicker = 0.85 + Math.sin(time * 7) * 0.08 + Math.sin(time * 13.7) * 0.05;
  const glow = ctx.createRadialGradient(cx, py + 34, 2, cx, py + 34, 34 * flicker);
  glow.addColorStop(0, 'rgba(255,214,120,0.85)');
  glow.addColorStop(0.4, 'rgba(255,170,60,0.35)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, py + 34, 34 * flicker, 0, Math.PI * 2); ctx.fill();
  rr(ctx, cx - 7, py + 26, 14, 17, 3);
  ctx.fillStyle = '#3a2c14'; ctx.fill();
  ellipse(ctx, cx, py + 34, 4.2, 6, '#ffd94d');
  ellipse(ctx, cx, py + 36, 2, 3.4, '#fff6d8');
  if (shrine && shrine.maxhp < 900) { // defend-objective HP bar
    rr(ctx, px + 8, py + 2, 48, 7, 3); ctx.fillStyle = 'rgba(10,24,30,0.75)'; ctx.fill();
    const frac = Math.max(0, shrine.hp / shrine.maxhp);
    rr(ctx, px + 9.5, py + 3.5, 45 * frac, 4, 2);
    ctx.fillStyle = frac > 0.4 ? '#ffd94d' : '#ff5d5d'; ctx.fill();
  }
}

function drawBeacon(ctx, px, py, time, lit) {
  const cx = px + 32;
  ellipse(ctx, cx, py + 56, 20, 6, 'rgba(120,90,50,0.4)');
  poly(ctx, [[cx - 10, py + 56], [cx - 5, py + 34], [cx + 5, py + 34], [cx + 10, py + 56]], '#77664e');
  const bob = Math.sin(time * 2) * 2;
  const crystal = [[cx, py + 8 + bob], [cx + 9, py + 24 + bob], [cx, py + 38 + bob], [cx - 9, py + 24 + bob]];
  if (lit) {
    const glow = ctx.createRadialGradient(cx, py + 23, 2, cx, py + 23, 40);
    glow.addColorStop(0, 'rgba(255,190,80,0.8)');
    glow.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(cx, py + 23, 40, 0, Math.PI * 2); ctx.fill();
    poly(ctx, crystal, '#ffb84d');
    poly(ctx, [[cx, py + 8 + bob], [cx + 9, py + 24 + bob], [cx, py + 24 + bob]], '#ffe9a8');
    // flame
    const fl = Math.sin(time * 9) * 2;
    poly(ctx, [[cx - 5, py + 16], [cx + fl, py - 2], [cx + 5, py + 16]], 'rgba(255,150,50,0.9)');
    poly(ctx, [[cx - 2.5, py + 15], [cx + fl * 0.6, py + 4], [cx + 2.5, py + 15]], '#ffe9a8');
  } else {
    poly(ctx, crystal, '#7d94a0');
    poly(ctx, [[cx, py + 8 + bob], [cx + 9, py + 24 + bob], [cx, py + 24 + bob]], '#a8bfca');
    ctx.font = 'bold 13px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(18,38,46,0.75)';
    ctx.fillText('light me', cx, py + 63);
  }
}

// ------------------------------------------------------------------ sprites
const SKIN = '#f2c79b';

/** Draw one unit centred at (cx, baseY). scale 1 ≈ one tile. Facing flips. */
export function drawUnitSprite(ctx, unit, cx, baseY, scale, time, opts = {}) {
  const f = unit.facing ?? 1;
  const bob = opts.still ? 0 : Math.sin(time * 2.6 + (unit.id ?? 0) * 1.7) * 1.6;
  const s = scale * (unit.boss ? 1.45 : unit.elite ? 1.28 : 1);
  const spriteCls = { elite_crab: 'huskcrab', elite_witch: 'witch', elite_knight: 'knight' }[unit.cls] ?? unit.cls;
  ctx.save();
  ctx.translate(cx, baseY + bob * scale);
  ctx.scale(f * s, s);
  // soft shadow
  ellipse(ctx, 0, 1, 17, 5, 'rgba(10,30,38,0.35)');
  const c = unit.color, dark = unit.dark;
  switch (spriteCls) {
    case 'warden': {
      poly(ctx, [[-9, 0], [-11, -26], [7, -26], [9, 0]], dark);            // coat
      poly(ctx, [[-9, 0], [-11, -26], [-2, -26], [-2, 0]], c);
      ellipse(ctx, -1, -33, 8, 8.5, SKIN);                                  // head
      ctx.beginPath(); ctx.arc(-1, -35, 9, Math.PI, 0); ctx.fillStyle = '#8a8f96'; ctx.fill(); // helm
      poly(ctx, [[-3, -44], [7, -50], [4, -42]], '#ff5d5d');               // plume
      rr(ctx, 4, -34, 17, 34, 5); ctx.fillStyle = '#b07a2e'; ctx.fill();    // tower shield
      rr(ctx, 7, -31, 11, 28, 4); ctx.fillStyle = '#d9a84e'; ctx.fill();
      ellipse(ctx, 12.5, -17, 4.5, 6, '#ffe9a8');
      line(ctx, -12, -24, -19, -38, '#6b4a26', 4);                          // maul
      rr(ctx, -24, -46, 11, 10, 2); ctx.fillStyle = '#8a8f96'; ctx.fill();
      break;
    }
    case 'harpooner': {
      poly(ctx, [[-8, 0], [-7, -27], [6, -27], [8, 0]], dark);
      poly(ctx, [[-8, 0], [-7, -27], [0, -27], [0, 0]], c);
      ellipse(ctx, 0, -34, 7.5, 8, SKIN);
      ctx.beginPath(); ctx.arc(0, -36, 8, Math.PI * 0.95, Math.PI * 2.05); ctx.fillStyle = '#2d4a5e'; ctx.fill(); // hair
      rr(ctx, -8, -39, 16, 4.5, 2); ctx.fillStyle = '#ff5d7a'; ctx.fill();  // headband
      line(ctx, -16, -6, 20, -44, '#d8c9a3', 3.4);                          // harpoon
      poly(ctx, [[20, -44], [13, -42], [17, -36]], '#e8f2f6');
      line(ctx, -16, -6, -20, 2, 'rgba(240,230,200,0.8)', 1.6);             // rope
      ellipse(ctx, 8, -22, 4.5, 5, SKIN);
      break;
    }
    case 'tidecaller': {
      poly(ctx, [[-13, 0], [-6, -30], [6, -30], [13, 0]], dark);            // robe
      poly(ctx, [[-13, 0], [-6, -30], [0, -30], [-3, 0]], c);
      ctx.strokeStyle = 'rgba(220,255,255,0.75)'; ctx.lineWidth = 2.4;      // wave hem
      ctx.beginPath(); ctx.moveTo(-11, -6);
      ctx.quadraticCurveTo(-5, -11, 0, -6); ctx.quadraticCurveTo(5, -11, 11, -6); ctx.stroke();
      ellipse(ctx, 0, -37, 7.5, 8, SKIN);
      ctx.beginPath(); ctx.arc(0, -39, 9.5, Math.PI * 0.9, Math.PI * 2.1); ctx.fillStyle = '#14706e'; ctx.fill(); // wave hair
      poly(ctx, [[-9, -38], [-14, -26], [-7, -28]], '#14706e');
      line(ctx, 13, 0, 16, -42, '#6b4a26', 3.4);                            // staff
      const pulse = 0.75 + Math.sin(time * 4) * 0.25;
      ellipse(ctx, 16, -46, 7 * pulse + 3, 7 * pulse + 3, 'rgba(61,218,215,0.35)');
      ellipse(ctx, 16, -46, 5.5, 5.5, '#aef4f2');
      poly(ctx, [[12, -50], [21, -52], [17, -43]], '#fff3e0');              // conch
      break;
    }
    case 'mender': {
      poly(ctx, [[-11, 0], [-7, -29], [7, -29], [11, 0]], dark);
      poly(ctx, [[-11, 0], [-7, -29], [0, -29], [-2, 0]], '#f4e3b8');
      ellipse(ctx, 0, -36, 7.5, 8, SKIN);
      ctx.beginPath(); ctx.arc(0, -38, 10, Math.PI * 0.85, Math.PI * 2.15); ctx.fillStyle = c; ctx.fill(); // hood
      poly(ctx, [[-10, -36], [-13, -22], [-6, -26]], c);
      line(ctx, 12, 0, 14, -48, '#6b4a26', 3.2);                            // lantern pole
      line(ctx, 14, -48, 22, -48, '#6b4a26', 3);
      const flick = 0.85 + Math.sin(time * 8 + 2) * 0.12;
      const glow = ctx.createRadialGradient(22, -38, 2, 22, -38, 26 * flick);
      glow.addColorStop(0, 'rgba(255,220,140,0.9)'); glow.addColorStop(1, 'rgba(255,180,70,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(22, -38, 26 * flick, 0, Math.PI * 2); ctx.fill();
      rr(ctx, 16, -47, 12, 17, 3); ctx.fillStyle = '#3a2c14'; ctx.fill();
      ellipse(ctx, 22, -38, 3.6, 5.4, '#ffd94d');
      break;
    }
    case 'runner': {
      poly(ctx, [[-10, 0], [-6, -20], [8, -24], [11, 0]], dark);            // crouched coat
      poly(ctx, [[-10, 0], [-6, -20], [2, -22], [1, 0]], c);
      ellipse(ctx, 5, -30, 7.5, 8, SKIN);
      ctx.beginPath(); ctx.arc(5, -32, 8.5, Math.PI * 0.9, Math.PI * 2.1); ctx.fillStyle = '#33222e'; ctx.fill();
      const scarf = Math.sin(time * 5) * 3;                                  // flowing scarf
      poly(ctx, [[0, -26], [-18, -30 + scarf], [-20, -22 + scarf], [-2, -20]], '#ff5d7a');
      line(ctx, 10, -18, 20, -26, '#e8f2f6', 3);                            // knives
      line(ctx, 9, -12, 18, -8, '#e8f2f6', 3);
      ellipse(ctx, 10, -17, 4, 4.4, SKIN);
      break;
    }
    case 'bombardier': {
      ellipse(ctx, 0, -15, 13, 15, dark);                                   // round coat
      ellipse(ctx, -3, -16, 9, 13, c);
      ellipse(ctx, 1, -36, 8, 8.5, SKIN);
      rr(ctx, -8, -45, 18, 6, 3); ctx.fillStyle = '#5f4a24'; ctx.fill();    // cap
      ellipse(ctx, -2, -37, 4, 4, 'rgba(140,220,255,0.85)');                // goggles
      ellipse(ctx, 6, -37, 4, 4, 'rgba(140,220,255,0.85)');
      ctx.save(); ctx.translate(-13, -30); ctx.rotate(-0.6);                // mortar tube
      rr(ctx, -5, -16, 10, 24, 4); ctx.fillStyle = '#4a5560'; ctx.fill();
      ellipse(ctx, 0, -16, 5, 3, '#222a30');
      ctx.restore();
      ellipse(ctx, 12, -8, 5.5, 5.5, '#33302c');                            // powder ball
      line(ctx, 12, -13, 15, -17, '#d9a84e', 2);
      break;
    }
    case 'stormcaller': {
      poly(ctx, [[-12, 0], [-6, -31], [6, -31], [12, 0]], dark);
      poly(ctx, [[-12, 0], [-6, -31], [0, -31], [-3, 0]], c);
      ellipse(ctx, 0, -38, 7.5, 8, SKIN);
      poly(ctx, [[-9, -42], [0, -58], [10, -42], [4, -38], [-4, -38]], dark); // storm hood
      line(ctx, 13, 0, 16, -44, '#8a6a3a', 3.2);
      const zap = 0.7 + Math.sin(time * 9) * 0.3;
      poly(ctx, [[16, -56], [11, -44], [15, -44], [12, -34], [21, -46], [17, -46]], `rgba(255,230,120,${zap})`);
      ellipse(ctx, 16, -46, 8, 8, 'rgba(184,168,255,0.35)');
      break;
    }
    case 'duelist': {
      poly(ctx, [[-7, 0], [-6, -28], [6, -28], [9, 0]], dark);
      poly(ctx, [[-7, 0], [-6, -28], [0, -28], [0, 0]], c);
      ellipse(ctx, 1, -35, 7.5, 8, SKIN);
      ctx.beginPath(); ctx.arc(1, -37, 8.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fillStyle = '#3a2a1a'; ctx.fill();
      rr(ctx, -8, -41, 17, 4, 2); ctx.fillStyle = '#c9553e'; ctx.fill(); // sash band
      line(ctx, -4, -20, 14, -30, '#ffd9a8', 3); // sash
      line(ctx, 8, -22, 26, -34, '#e8f2f6', 2.8); // rapier
      ellipse(ctx, 9, -23, 4.5, 4.5, '#d9a84e');
      line(ctx, -8, -24, -17, -14, SKIN, 3.6);
      break;
    }
    case 'engineer': {
      poly(ctx, [[-10, 0], [-8, -27], [7, -27], [10, 0]], dark);
      poly(ctx, [[-10, 0], [-8, -27], [0, -27], [-1, 0]], c);
      rr(ctx, -19, -30, 10, 22, 3); ctx.fillStyle = '#6e4f30'; ctx.fill(); // toolbox pack
      ellipse(ctx, -14, -34, 4.5, 4.5, '#c8ccd0');
      ellipse(ctx, 0, -35, 7.5, 8, SKIN);
      rr(ctx, -9, -44, 18, 6, 3); ctx.fillStyle = '#c9553e'; ctx.fill(); // cap
      poly(ctx, [[6, -40], [16, -38], [6, -36]], '#a83e2c');
      ellipse(ctx, -2, -36, 3.8, 3.8, 'rgba(140,220,255,0.9)'); // goggles
      ellipse(ctx, 5, -36, 3.8, 3.8, 'rgba(140,220,255,0.9)');
      line(ctx, 9, -18, 20, -28, '#9aa4ac', 4); // wrench
      ellipse(ctx, 21, -29, 4.6, 4.6, '#c8ccd0');
      break;
    }
    case 'oracle': {
      poly(ctx, [[-13, 0], [-6, -32], [6, -32], [13, 0]], dark);
      poly(ctx, [[-13, 0], [-6, -32], [0, -32], [-3, 0]], c);
      for (const [sx, sy] of [[-7, -14], [5, -20], [-2, -7]]) ellipse(ctx, sx, sy, 1.8, 1.8, '#fff3d8'); // stars
      ellipse(ctx, 0, -39, 7.5, 8, SKIN);
      ctx.beginPath(); ctx.arc(0, -41, 10.5, Math.PI * 0.8, Math.PI * 2.2); ctx.fillStyle = dark; ctx.fill();
      ellipse(ctx, 0, -48, 3, 3, '#ffd94d');
      const orb = 0.8 + Math.sin(time * 3.6) * 0.2;
      ellipse(ctx, 15, -26, 9 * orb, 9 * orb, 'rgba(232,184,255,0.4)');
      ellipse(ctx, 15, -26, 5.4, 5.4, '#e8b8ff');
      ellipse(ctx, 13.5, -28, 1.8, 1.8, '#ffffff');
      line(ctx, 6, -20, 12, -24, SKIN, 3.6);
      break;
    }
    case 'knight': {
      poly(ctx, [[-11, 0], [-10, -30], [8, -30], [11, 0]], dark);
      poly(ctx, [[-11, 0], [-10, -30], [-1, -30], [-1, 0]], c);
      rr(ctx, -8, -46, 15, 17, 5); ctx.fillStyle = '#8a9aa8'; ctx.fill(); // helm
      rr(ctx, -6, -38, 11, 3.4, 1.6); ctx.fillStyle = INK; ctx.fill(); // visor
      ellipse(ctx, -3, -36.5, 1.6, 1.6, '#7ae0ff'); ellipse(ctx, 3, -36.5, 1.6, 1.6, '#7ae0ff');
      poly(ctx, [[-2, -46], [-12, -56], [-6, -44]], '#3d6e8a'); // plume
      line(ctx, 10, -24, 24, -44, '#d8e4f0', 4); // greatsword
      line(ctx, 6, -18, 14, -26, '#8a6a3a', 3.4);
      ellipse(ctx, 0, -18, 4.5, 5.5, 'rgba(122,224,255,0.55)'); // drowned glow
      break;
    }
    case 'leech': {
      ctx.strokeStyle = dark; ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-16, -3);
      ctx.quadraticCurveTo(-18, -20, -4, -24);
      ctx.quadraticCurveTo(8, -27, 11, -40); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 8.5;
      ctx.beginPath(); ctx.moveTo(-16, -4);
      ctx.quadraticCurveTo(-18, -21, -4, -25);
      ctx.quadraticCurveTo(8, -28, 11, -41); ctx.stroke();
      ellipse(ctx, 13, -43, 8, 7, c);
      ellipse(ctx, 17, -43, 4.6, 4.6, '#5a1d3a'); // lamprey maw
      ellipse(ctx, 17, -43, 2.2, 2.2, '#ffd9de');
      const glow = ctx.createRadialGradient(0, -18, 2, 0, -18, 20);
      glow.addColorStop(0, 'rgba(255,220,140,0.75)'); glow.addColorStop(1, 'rgba(255,180,70,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -18, 20, 0, Math.PI * 2); ctx.fill();
      ellipse(ctx, -2, -18, 4, 5.4, '#ffd94d'); // stolen light
      break;
    }
    case 'hound': {
      for (const lx of [-13, -6, 8, 14]) line(ctx, lx, -10, lx - 2, 0, dark, 3.6);
      ellipse(ctx, 0, -16, 19, 10.5, dark);
      ellipse(ctx, -3, -19, 14, 7.5, c);
      ellipse(ctx, 17, -26, 9, 7.5, c); // head
      poly(ctx, [[22, -30], [31, -25], [22, -20]], dark); // snout
      poly(ctx, [[24, -22], [27, -17], [29, -22]], '#fff3e0'); // fang
      poly(ctx, [[12, -32], [8, -42], [17, -34]], dark); // ear
      ellipse(ctx, 18, -28, 2.2, 2.2, '#ffe9a8'); ellipse(ctx, 18, -28, 1.1, 1.1, INK);
      const wag = Math.sin(time * 7) * 4;
      line(ctx, -17, -20, -27, -30 + wag, dark, 4); // tail
      for (const sx of [-10, 0, 9]) ellipse(ctx, sx, -25, 3, 2.4, '#e8dcc0'); // barnacles
      break;
    }
    case 'witch': {
      poly(ctx, [[-13, 0], [-7, -33], [7, -33], [13, 0]], dark);
      poly(ctx, [[-13, 0], [-7, -33], [0, -33], [-3, 0]], c);
      ellipse(ctx, 0, -40, 7.5, 8.5, '#efe9dc');
      ellipse(ctx, -2.8, -42, 1.7, 2.6, INK); ellipse(ctx, 2.8, -42, 1.7, 2.6, INK);
      for (const sx of [-9, 0, 9]) { // coral crown
        line(ctx, sx, -46, sx - 4, -58, '#ff8fb2', 3.6);
        line(ctx, sx, -46, sx + 5, -60, '#ff6b8a', 3.6);
        ellipse(ctx, sx - 4, -58, 2.8, 2.8, '#ffc2d4');
        ellipse(ctx, sx + 5, -60, 2.8, 2.8, '#ffc2d4');
      }
      ellipse(ctx, 15, -24, 6, 6, 'rgba(255,154,200,0.45)');
      ellipse(ctx, 15, -24, 3.6, 3.6, '#ffd9ec');
      break;
    }
    case 'kegcrab': {
      for (let i = 0; i < 3; i++) {
        line(ctx, -12, -6 - i * 2, -22, 0 - i * 3, dark, 3.4);
        line(ctx, 12, -6 - i * 2, 22, 0 - i * 3, dark, 3.4);
      }
      ctx.beginPath(); ctx.ellipse(0, -15, 20, 14, 0, Math.PI, 0); ctx.fillStyle = c; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -15, 20, 14, 0, 0, Math.PI); ctx.fillStyle = dark; ctx.fill();
      rr(ctx, -9, -44, 18, 20, 5); ctx.fillStyle = '#8a6a44'; ctx.fill(); // keg
      rr(ctx, -9, -38, 18, 3.4, 1.6); ctx.fillStyle = '#5f4a24'; ctx.fill();
      rr(ctx, -9, -30, 18, 3.4, 1.6); ctx.fillStyle = '#5f4a24'; ctx.fill();
      ctx.font = 'bold 10px Georgia, serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#3a2c14'; ctx.fillText('POWDER', 0, -33);
      const spark = Math.sin(time * 11) > 0;
      ellipse(ctx, 0, -47, 2.6, 2.6, spark ? '#ffd94d' : '#ff8a3d');
      for (const sx of [-6, 6]) { line(ctx, sx, -26, sx * 1.4, -34, dark, 3); ellipse(ctx, sx * 1.4, -35, 3, 3, '#ffe9a8'); }
      break;
    }
    case 'jelly': {
      for (let i = 0; i < 5; i++) {
        const tx = -14 + i * 7, sway = Math.sin(time * 3 + i * 1.4) * 5;
        ctx.strokeStyle = 'rgba(140,220,255,0.8)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, -24);
        ctx.quadraticCurveTo(tx + sway, -12, tx + sway * 1.5, 0); ctx.stroke();
      }
      const dome = ctx.createLinearGradient(0, -54, 0, -20);
      dome.addColorStop(0, 'rgba(200,245,255,0.92)');
      dome.addColorStop(1, 'rgba(110,190,235,0.75)');
      ctx.beginPath();
      ctx.moveTo(-19, -22);
      ctx.quadraticCurveTo(-20, -52, 0, -54);
      ctx.quadraticCurveTo(20, -52, 19, -22);
      ctx.quadraticCurveTo(9, -16, 0, -22);
      ctx.quadraticCurveTo(-9, -16, -19, -22);
      ctx.closePath(); ctx.fillStyle = dome; ctx.fill();
      ctx.strokeStyle = 'rgba(230,250,255,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
      ellipse(ctx, -6, -38, 2.6, 3.4, '#0d2b3a'); ellipse(ctx, 6, -38, 2.6, 3.4, '#0d2b3a');
      ellipse(ctx, 0, -29, 4, 5, `rgba(255,230,140,${0.6 + Math.sin(time * 5) * 0.3})`);
      break;
    }
    case 'keeper': {
      poly(ctx, [[-10, 0], [-7, -28], [7, -28], [10, 0]], '#5e5240');
      ellipse(ctx, 0, -36, 7.5, 8, '#e8b98d');
      poly(ctx, [[-6, -32], [6, -32], [3, -18], [-3, -18]], '#e8e4da');     // beard
      rr(ctx, -9, -46, 18, 5, 2); ctx.fillStyle = '#3a2c14'; ctx.fill();    // hat brim
      rr(ctx, -6, -54, 12, 9, 2); ctx.fillStyle = '#4a3a1c'; ctx.fill();
      line(ctx, 13, 0, 15, -40, '#6b4a26', 3);
      const glow = ctx.createRadialGradient(15, -44, 2, 15, -44, 24);
      glow.addColorStop(0, 'rgba(255,220,140,0.9)'); glow.addColorStop(1, 'rgba(255,180,70,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(15, -44, 24, 0, Math.PI * 2); ctx.fill();
      rr(ctx, 10, -52, 11, 15, 3); ctx.fillStyle = '#3a2c14'; ctx.fill();
      ellipse(ctx, 15.5, -44, 3.2, 5, '#ffd94d');
      break;
    }
    case 'huskcrab': {
      for (let i = 0; i < 3; i++) {                                          // legs
        line(ctx, -12, -6 - i * 2, -22, 0 - i * 3, dark, 3.4);
        line(ctx, 12, -6 - i * 2, 22, 0 - i * 3, dark, 3.4);
      }
      ctx.beginPath(); ctx.ellipse(0, -16, 21, 15, 0, Math.PI, 0); ctx.fillStyle = c; ctx.fill(); // shell dome
      ctx.beginPath(); ctx.ellipse(0, -16, 21, 15, 0, 0, Math.PI); ctx.fillStyle = dark; ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,200,0.5)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, -17, 14, 10, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      for (const sx of [-6, 6]) {                                            // eye stalks
        line(ctx, sx, -28, sx * 1.4, -38, dark, 3);
        ellipse(ctx, sx * 1.4, -39, 3.4, 3.4, '#ffe9a8');
        ellipse(ctx, sx * 1.4, -39, 1.6, 1.6, INK);
      }
      for (const sx of [-1, 1]) {                                            // claws
        const lift = Math.sin(time * 3 + sx) * 2;
        ellipse(ctx, sx * 24, -20 + lift, 9, 7.5, c);
        poly(ctx, [[sx * 24, -27 + lift], [sx * 33, -32 + lift], [sx * 29, -21 + lift]], c);
        poly(ctx, [[sx * 24, -13 + lift], [sx * 32, -10 + lift], [sx * 27, -18 + lift]], dark);
      }
      break;
    }
    case 'spitter': {
      ctx.strokeStyle = dark; ctx.lineWidth = 11; ctx.lineCap = 'round';    // serpent body
      ctx.beginPath(); ctx.moveTo(-14, -2);
      ctx.quadraticCurveTo(-16, -18, -2, -20);
      ctx.quadraticCurveTo(10, -22, 10, -36); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(-14, -3);
      ctx.quadraticCurveTo(-16, -19, -2, -21);
      ctx.quadraticCurveTo(10, -23, 10, -37); ctx.stroke();
      poly(ctx, [[-4, -24], [-14, -34], [-1, -32]], '#57b877');             // fins
      poly(ctx, [[6, -30], [0, -42], [12, -38]], '#57b877');
      ellipse(ctx, 12, -40, 8, 6.5, c);                                      // head
      poly(ctx, [[17, -44], [26, -40], [17, -36]], dark);                    // jaw
      ellipse(ctx, 13, -43, 2.6, 2.6, '#ffe9a8');
      ellipse(ctx, 13, -43, 1.3, 1.3, INK);
      ellipse(ctx, 6, -33, 4.6, 5.4, 'rgba(155,225,93,0.85)');               // venom sac
      break;
    }
    case 'acolyte': {
      poly(ctx, [[-12, 0], [-7, -34], [7, -34], [12, 0]], dark);
      poly(ctx, [[-12, 0], [-7, -34], [0, -34], [-3, 0]], c);
      ctx.strokeStyle = 'rgba(220,200,255,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-9, -8); ctx.quadraticCurveTo(0, -13, 9, -8); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -40, 11.5, Math.PI * 0.75, Math.PI * 2.25); ctx.fillStyle = dark; ctx.fill(); // hood
      poly(ctx, [[-11, -38], [-13, -24], [-6, -28]], dark);
      poly(ctx, [[11, -38], [13, -24], [6, -28]], dark);
      ellipse(ctx, 0, -41, 7, 9, '#efe9dc');                                 // drowned mask
      ellipse(ctx, -2.8, -43, 1.7, 2.6, INK);
      ellipse(ctx, 2.8, -43, 1.7, 2.6, INK);
      ellipse(ctx, 0, -36, 2, 3, INK);
      const orb = 0.8 + Math.sin(time * 3.4) * 0.2;
      ellipse(ctx, 15, -24, 8 * orb, 8 * orb, 'rgba(180,140,255,0.35)');
      ellipse(ctx, 15, -24, 4.4, 4.4, '#d9c2ff');
      line(ctx, 8, -20, 13, -23, SKIN, 3.6);
      break;
    }
    case 'skitter': {
      for (let i = 0; i < 4; i++) {
        const wig = Math.sin(time * 9 + i * 1.6) * 2.4;
        line(ctx, -8, -8, -19, -2 - i * 3 + wig, dark, 2.8);
        line(ctx, 8, -8, 19, -2 - i * 3 - wig, dark, 2.8);
      }
      ellipse(ctx, 0, -13, 12.5, 10, c);
      ellipse(ctx, -3, -16, 7, 5.5, '#ff8fa5');
      for (const sx of [-4.5, 0, 4.5]) {
        ellipse(ctx, sx, -19, 2.2, 2.2, '#ffe9a8');
        ellipse(ctx, sx, -19, 1.1, 1.1, INK);
      }
      poly(ctx, [[-6, -6], [-2, -1], [-1, -7]], '#fff3e0');                  // fangs
      poly(ctx, [[6, -6], [2, -1], [1, -7]], '#fff3e0');
      break;
    }
    case 'reefgolem': {
      poly(ctx, [[-16, 0], [-18, -30], [-6, -42], [10, -42], [18, -28], [16, 0]], '#6d7d76');
      poly(ctx, [[-16, 0], [-18, -30], [-6, -42], [-2, 0]], '#82938a');
      poly(ctx, [[-20, -26], [-28, -8], [-20, -4], [-15, -20]], '#5d6b66');  // arms
      poly(ctx, [[20, -26], [28, -8], [20, -4], [15, -20]], '#5d6b66');
      ellipse(ctx, -24, -6, 7, 6, '#77664e');
      ellipse(ctx, 24, -6, 7, 6, '#77664e');
      ellipse(ctx, 0, -24, 6.5, 8, 'rgba(255,150,60,0.35)');                 // glowing core
      ellipse(ctx, 0, -24, 4, 5.4, '#ffb84d');
      ellipse(ctx, -5, -38, 2.4, 2.4, '#ffe9a8');                            // eyes
      ellipse(ctx, 5, -38, 2.4, 2.4, '#ffe9a8');
      for (const sx of [-13, 12]) {                                          // coral shoulders
        line(ctx, sx, -40, sx - 4, -50, '#ff8fb2', 3.4);
        line(ctx, sx, -40, sx + 5, -52, '#ff6b8a', 3.4);
        ellipse(ctx, sx - 4, -50, 2.8, 2.8, '#ffc2d4');
        ellipse(ctx, sx + 5, -52, 2.8, 2.8, '#ffc2d4');
      }
      break;
    }
    case 'mother': {
      // tentacles first, waving
      for (let i = 0; i < 6; i++) {
        const tx = -22 + i * 9;
        const sway = Math.sin(time * 2.2 + i * 1.3) * 6;
        ctx.strokeStyle = i % 2 ? 'rgba(90,180,220,0.75)' : 'rgba(60,140,190,0.8)';
        ctx.lineWidth = 5.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(tx, -26);
        ctx.quadraticCurveTo(tx + sway, -12, tx + sway * 1.6, 1);
        ctx.stroke();
      }
      // the bell dome
      const dome = ctx.createLinearGradient(0, -72, 0, -22);
      dome.addColorStop(0, 'rgba(170,235,255,0.92)');
      dome.addColorStop(0.6, 'rgba(90,190,230,0.78)');
      dome.addColorStop(1, 'rgba(50,130,190,0.85)');
      ctx.beginPath();
      ctx.moveTo(-27, -24);
      ctx.quadraticCurveTo(-29, -66, 0, -70);
      ctx.quadraticCurveTo(29, -66, 27, -24);
      ctx.quadraticCurveTo(14, -17, 0, -24);
      ctx.quadraticCurveTo(-14, -17, -27, -24);
      ctx.closePath(); ctx.fillStyle = dome; ctx.fill();
      ctx.strokeStyle = 'rgba(220,250,255,0.8)'; ctx.lineWidth = 2; ctx.stroke();
      // the drowned bell inside her
      poly(ctx, [[-9, -30], [-7, -48], [7, -48], [9, -30]], '#c9973f');
      poly(ctx, [[-9, -30], [-7, -48], [0, -48], [0, -30]], '#e8bc62');
      ellipse(ctx, 0, -27, 3.4, 4, '#8a6420');
      // eyes + coral crown
      ellipse(ctx, -11, -52, 3.2, 4, '#0d2b3a');
      ellipse(ctx, 11, -52, 3.2, 4, '#0d2b3a');
      ellipse(ctx, -12, -53.5, 1.2, 1.5, '#dff6ff');
      ellipse(ctx, 10, -53.5, 1.2, 1.5, '#dff6ff');
      for (const sx of [-16, 0, 16]) {
        line(ctx, sx, -66, sx - 4, -78, '#ff8fb2', 3.6);
        line(ctx, sx, -66, sx + 5, -80, '#ff6b8a', 3.6);
        ellipse(ctx, sx - 4, -78, 3, 3, '#ffc2d4');
        ellipse(ctx, sx + 5, -80, 3, 3, '#ffc2d4');
      }
      // glow spots
      for (let i = 0; i < 5; i++) {
        ellipse(ctx, -18 + i * 9, -38 - (i % 2) * 10, 2.4, 2.4, `rgba(190,245,255,${0.5 + Math.sin(time * 3 + i) * 0.3})`);
      }
      break;
    }
    default: {
      ellipse(ctx, 0, -18, 12, 16, c);
      ellipse(ctx, 0, -38, 8, 8, SKIN);
    }
  }
  if (unit.elite) { // golden crown marks chapter terrors at a glance
    poly(ctx, [[-11, -52], [-11, -63], [-5, -56], [0, -66], [5, -56], [11, -63], [11, -52]], '#ffd94d');
    ellipse(ctx, 0, -58, 2.6, 2.6, '#ff5d7a');
  }
  ctx.restore();
  if (unit.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ellipse(ctx, cx, baseY - 24 * scale, 20 * scale, 26 * scale, '#ffffff');
    ctx.restore();
  }
}

// ------------------------------------------------------------ board scene
/**
 * view: {battle, time, hover, cursor, moveTiles:Map, targetTiles:[], aoeTiles:[],
 *        pathPreview:[], danger:Set|null, particles:[], floaters:[], shake}
 */
export function drawBoard(ctx, view) {
  const { battle, time } = view;
  ctx.save();
  if (view.shake > 0) {
    const m = view.shake * 7;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) drawTile(ctx, battle, x, y, time);

  // boss wave telegraph rows
  for (const tg of battle.telegraphs) {
    for (const row of tg.rows) {
      ctx.fillStyle = `rgba(255,60,80,${0.2 + Math.sin(time * 6) * 0.09})`;
      ctx.fillRect(0, row * TILE, BOARD_W, TILE);
      ctx.strokeStyle = 'rgba(255,90,110,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 7]);
      ctx.strokeRect(1, row * TILE + 1, BOARD_W - 2, TILE - 2);
      ctx.setLineDash([]);
      ctx.font = 'bold 17px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#8f0f26';
      ctx.fillText('🌊 WAVE INCOMING', 8, row * TILE + 21);
    }
  }

  // danger zone (enemy threat) under everything else
  if (view.danger) {
    ctx.fillStyle = 'rgba(255,70,70,0.16)';
    for (const k of view.danger) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
    }
  }

  // movement range
  if (view.moveTiles) {
    const pulse = 0.4 + Math.sin(time * 5) * 0.09;
    for (const cell of view.moveTiles.values()) {
      ctx.fillStyle = `rgba(64,224,208,${pulse})`;
      rr(ctx, cell.x * TILE + 3, cell.y * TILE + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(190,255,248,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  // attack / skill target range
  if (view.targetTiles?.length) {
    for (const t of view.targetTiles) {
      ctx.fillStyle = 'rgba(255,70,70,0.34)';
      rr(ctx, t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,170,0.95)'; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  // AoE preview
  if (view.aoeTiles?.length) {
    for (const t of view.aoeTiles) {
      ctx.fillStyle = `rgba(255,150,40,${0.52 + Math.sin(time * 8) * 0.13})`;
      rr(ctx, t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4, 10); ctx.fill();
      ctx.strokeStyle = '#ffd9a8'; ctx.lineWidth = 2.2; ctx.stroke();
    }
  }
  // path preview dots
  if (view.pathPreview?.length > 1) {
    ctx.fillStyle = '#eafffb';
    for (const p of view.pathPreview.slice(1)) {
      ellipse(ctx, p.x * TILE + 32, p.y * TILE + 32, 5, 5, 'rgba(234,255,251,0.95)');
      ellipse(ctx, p.x * TILE + 32, p.y * TILE + 32, 2.4, 2.4, '#0e7a72');
    }
  }
  // mines
  for (const mine of battle.mines) {
    const cx = mine.x * TILE + 32, cy = mine.y * TILE + 40;
    ellipse(ctx, cx, cy, 11, 8, '#33302c');
    ellipse(ctx, cx - 3, cy - 3, 4, 3, '#5a554c');
    const blink = Math.sin(time * 6) > 0.4;
    ellipse(ctx, cx, cy - 8, 3, 3, blink ? '#ff4040' : '#7a2020');
    ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9a8'; ctx.fillText('MINE', cx, cy + 20);
  }

  // units sorted by row so lower ones overlap upper ones
  const units = [...battle.units].sort((a, b) => a.renderY - b.renderY);
  for (const u of units) {
    if (!u.alive && u.deathT >= 1) continue;
    const cx = (u.renderX + 0.5) * TILE;
    const baseY = (u.renderY + 1) * TILE - 5;
    const isActive = battle.activeId === u.id;
    const done = u.side === 'player' && u.moved && u.acted && !isActive;
    // team ring
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2, u.boss ? 34 : 21, u.boss ? 10 : 7, 0, 0, Math.PI * 2);
    ctx.strokeStyle = u.side === 'player' ? 'rgba(255,200,90,0.95)'
      : u.side === 'keeper' ? 'rgba(255,240,190,0.95)' : 'rgba(255,90,110,0.9)';
    ctx.lineWidth = isActive ? 3.4 : 2.2;
    ctx.stroke();
    if (isActive) {
      const bounce = Math.abs(Math.sin(time * 4.5)) * 7;
      poly(ctx, [[cx - 9, baseY - 62 - bounce], [cx + 9, baseY - 62 - bounce], [cx, baseY - 50 - bounce]], '#ffd94d');
      ctx.strokeStyle = 'rgba(255,217,77,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 27 + Math.sin(time * 5) * 3, 9, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.save();
    if (!u.alive) ctx.globalAlpha = Math.max(0, 1 - u.deathT);
    if (done) ctx.globalAlpha = 0.62;
    drawUnitSprite(ctx, u, cx, baseY, 1, time);
    ctx.restore();
    if (u.alive) drawUnitHud(ctx, battle, u, cx, baseY, time);
  }

  // hover / keyboard cursor
  const cursor = view.cursor ?? view.hover;
  if (cursor) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    rr(ctx, cursor.x * TILE + 2, cursor.y * TILE + 2, TILE - 4, TILE - 4, 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(20,60,70,0.8)'; ctx.lineWidth = 1.2;
    rr(ctx, cursor.x * TILE + 5, cursor.y * TILE + 5, TILE - 10, TILE - 10, 6); ctx.stroke();
  }

  drawParticles(ctx, view.particles ?? []);
  drawFloaters(ctx, view.floaters ?? []);
  const vig = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.42, BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.85);
  vig.addColorStop(0, 'rgba(6,26,36,0)');
  vig.addColorStop(1, 'rgba(6,26,36,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  ctx.restore();
}

function drawUnitHud(ctx, battle, u, cx, baseY, time) {
  const w = u.boss ? 74 : 46;
  const x = cx - w / 2, y = baseY + 5;
  rr(ctx, x - 1.5, y - 1.5, w + 3, 9, 4);
  ctx.fillStyle = 'rgba(8,22,28,0.82)'; ctx.fill();
  const frac = Math.max(0, u.hp / u.maxhp);
  rr(ctx, x, y, w * frac, 6, 3);
  ctx.fillStyle = u.side === 'enemy' ? (frac > 0.45 ? '#ff7a6b' : '#ff4040')
    : frac > 0.45 ? '#7be382' : frac > 0.22 ? '#ffd94d' : '#ff5d5d';
  ctx.fill();
  if (u.status.shield > 0) {
    const sw = Math.min(w, (u.status.shield / u.maxhp) * w);
    rr(ctx, x, y - 5, sw, 3.6, 2); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  }
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(8,22,28,0.9)'; ctx.lineWidth = 3;
  const label = `${u.hp}/${u.maxhp}`;
  ctx.strokeText(label, cx, y + 6);
  ctx.fillText(label, cx, y + 6);
  // name tag for boss / keeper
  if (u.boss || u.side === 'keeper') {
    ctx.font = 'bold 13px Georgia, serif';
    ctx.strokeText(u.name, cx, baseY - (u.boss ? 132 : 66));
    ctx.fillStyle = u.boss ? '#aee9ff' : '#ffe9a8';
    ctx.fillText(u.name, cx, baseY - (u.boss ? 132 : 66));
  }
  // status icons row
  const statuses = battle.statusList(u).filter((s) => s.id !== 'shield');
  statuses.forEach((s, i) => {
    const sx = cx - ((statuses.length - 1) * 17) / 2 + i * 17;
    const sy = baseY - (u.boss ? 104 : 58);
    ellipse(ctx, sx, sy, 8.5, 8.5, 'rgba(8,22,28,0.8)');
    ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = s.color;
    ctx.fillText(s.icon, sx, sy + 4);
  });
  // enemy intent badge
  if (u.side === 'enemy' && u.intent) {
    const bx = cx + 24, by = baseY - 52;
    ellipse(ctx, bx, by, 10.5, 10.5, 'rgba(90,16,28,0.92)');
    ctx.strokeStyle = '#ff8fa5'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(bx, by, 10.5, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd9de';
    ctx.fillText(u.intent.icon, bx, by + 4.5);
  }
  // level pips for Wardens
  if (u.side === 'player' && u.level > 1) {
    ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.strokeStyle = 'rgba(8,22,28,0.9)'; ctx.lineWidth = 3;
    ctx.strokeText(`Lv${u.level}`, cx - 26, baseY - 44);
    ctx.fillText(`Lv${u.level}`, cx - 26, baseY - 44);
  }
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    if (p.shape === 'ring') {
      ctx.strokeStyle = p.color; ctx.lineWidth = 3 * a + 0.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a), 0, Math.PI * 2); ctx.stroke();
    } else if (p.shape === 'drop') {
      ellipse(ctx, p.x, p.y, p.size * 0.6, p.size, p.color);
    } else if (p.shape === 'spark') {
      line(ctx, p.x, p.y, p.x - p.vx * 0.03, p.y - p.vy * 0.03, p.color, 2.4);
    } else {
      ellipse(ctx, p.x, p.y, p.size * a + 0.6, p.size * a + 0.6, p.color);
    }
    ctx.restore();
  }
}

export function drawFloaters(ctx, floaters) {
  for (const f of floaters) {
    const a = Math.min(1, f.life / 0.35);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `bold ${f.big ? 30 : 20}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(8,22,28,0.92)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

// ------------------------------------------------------- title / campaign
/** Dusk seascape behind the title and campaign map: moon, isles, lighthouse. */
export function drawSeascape(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a2e42');
  sky.addColorStop(0.45, '#14506a');
  sky.addColorStop(0.72, '#c96f4a');
  sky.addColorStop(0.78, '#e89a5a');
  sky.addColorStop(0.8, '#17617a');
  sky.addColorStop(1, '#0a3549');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  // stars
  for (let i = 0; i < 90; i++) {
    const sx = tileHash(i, 3, 1) * w, sy = tileHash(i, 7, 2) * h * 0.42;
    ctx.globalAlpha = 0.35 + tileHash(i, 1, 3) * 0.6;
    ellipse(ctx, sx, sy, 1.4, 1.4, '#dff4ff');
  }
  ctx.globalAlpha = 1;
  // moon + reflection
  ellipse(ctx, w * 0.905, h * 0.15, 32, 32, '#f6ecd2');
  ellipse(ctx, w * 0.905 - 11, h * 0.15 - 6, 28, 28, 'rgba(20,80,106,0.55)');
  ctx.fillStyle = 'rgba(246,236,210,0.25)';
  for (let i = 0; i < 12; i++) {
    const ry = h * 0.82 + i * (h * 0.015);
    const rw = 26 + i * 7 + Math.sin(time * 2 + i) * 8;
    ctx.fillRect(w * 0.905 - rw / 2, ry, rw, 2.6);
  }
  // distant isles
  const isle = (cx, cy, rw, rh, c) => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rw, rh, 0, Math.PI, 0);
    ctx.closePath(); ctx.fillStyle = c; ctx.fill();
  };
  isle(w * 0.16, h * 0.8, w * 0.2, h * 0.13, '#0e3d52');
  isle(w * 0.58, h * 0.81, w * 0.26, h * 0.1, '#0c364a');
  isle(w * 0.3, h * 0.86, w * 0.3, h * 0.12, '#082a3c');
  // lighthouse on the left isle, sweeping beam
  const lx = w * 0.13, ly = h * 0.68;
  poly(ctx, [[lx - 11, ly + 70], [lx - 7, ly], [lx + 7, ly], [lx + 11, ly + 70]], '#e8e0cc');
  poly(ctx, [[lx - 9, ly + 46], [lx + 9, ly + 46], [lx + 10, ly + 62], [lx - 10, ly + 62]], '#c9553e');
  poly(ctx, [[lx - 8, ly + 18], [lx + 8, ly + 18], [lx + 9, ly + 32], [lx - 9, ly + 32]], '#c9553e');
  rr(ctx, lx - 8, ly - 14, 16, 15, 3); ctx.fillStyle = '#2c2114'; ctx.fill();
  ellipse(ctx, lx, ly - 6, 5, 6, '#ffd94d');
  poly(ctx, [[lx - 11, ly - 14], [lx, ly - 26], [lx + 11, ly - 14]], '#5f4a24');
  const beamAng = Math.sin(time * 0.35) * 0.5 - 0.12;
  ctx.save();
  ctx.translate(lx, ly - 6); ctx.rotate(beamAng);
  const beam = ctx.createLinearGradient(0, 0, w * 0.55, 0);
  beam.addColorStop(0, 'rgba(255,224,150,0.5)');
  beam.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = beam;
  poly(ctx, [[0, -5], [w * 0.55, -46], [w * 0.55, 46], [0, 5]], beam);
  ctx.restore();
  // foreground waves
  ctx.strokeStyle = 'rgba(170,230,255,0.4)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 16; i++) {
    const wy = h * 0.84 + tileHash(i, 5, 6) * h * 0.14;
    const wx = tileHash(i, 9, 4) * w + Math.sin(time * 1.4 + i) * 12;
    ctx.beginPath(); ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + 16, wy - 5, wx + 34, wy);
    ctx.quadraticCurveTo(wx + 50, wy + 5, wx + 66, wy); ctx.stroke();
  }
}

/** Campaign node positions (fractions of the map canvas). */
export const NODE_POS = [
  [0.14, 0.72], [0.3, 0.5], [0.45, 0.68], [0.6, 0.44], [0.75, 0.62], [0.89, 0.36],
];

export function drawArchipelago(ctx, w, h, time, progress) {
  drawSeascape(ctx, w, h, time);
  // dotted voyage route
  ctx.strokeStyle = 'rgba(255,233,168,0.75)';
  ctx.lineWidth = 3; ctx.setLineDash([2, 11]); ctx.lineCap = 'round';
  ctx.beginPath();
  NODE_POS.forEach(([fx, fy], i) => {
    const x = fx * w, y = fy * h;
    if (i === 0) ctx.moveTo(x, y);
    else {
      const [px, py] = NODE_POS[i - 1];
      ctx.quadraticCurveTo((px * w + x) / 2, Math.min(py * h, y) - 46, x, y);
    }
  });
  ctx.stroke(); ctx.setLineDash([]);
  // islands under each node
  NODE_POS.forEach(([fx, fy], i) => {
    const x = fx * w, y = fy * h;
    ellipse(ctx, x, y + 16, 56, 17, 'rgba(6,32,44,0.55)');
    ctx.beginPath(); ctx.ellipse(x, y + 14, 52, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = i <= progress ? '#e2c48d' : '#8a9a94'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x, y + 10, 40, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = i <= progress ? '#ecd7ab' : '#a3b3ab'; ctx.fill();
    // palm / coral / rock dressing varies per island
    if (i % 3 === 0) {
      ctx.strokeStyle = '#6b4a26'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 22, y + 10);
      ctx.quadraticCurveTo(x - 18, y - 14, x - 10, y - 24); ctx.stroke();
      for (let k = 0; k < 5; k++) {
        const a = -0.4 - k * 0.55;
        ctx.strokeStyle = '#3fa065'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(x - 10, y - 24);
        ctx.quadraticCurveTo(x - 10 + Math.cos(a) * 16, y - 24 + Math.sin(a) * 12 - 6,
          x - 10 + Math.cos(a) * 26, y - 24 + Math.sin(a) * 16 + 6);
        ctx.stroke();
      }
    } else if (i % 3 === 1) {
      poly(ctx, [[x - 34, y + 12], [x - 24, y - 16], [x - 12, y + 12]], '#6d7d76');
      line(ctx, x + 24, y + 10, x + 20, y - 8, '#ff8fb2', 4);
      line(ctx, x + 24, y + 10, x + 31, y - 6, '#ff6b8a', 4);
    } else {
      // mini lantern shrine
      poly(ctx, [[x + 18, y + 12], [x + 22, y - 8], [x + 30, y - 8], [x + 34, y + 12]], '#8a7a63');
      ellipse(ctx, x + 26, y - 13, 4.5, 6, '#ffd94d');
      const glow = ctx.createRadialGradient(x + 26, y - 13, 2, x + 26, y - 13, 26);
      glow.addColorStop(0, 'rgba(255,214,120,0.7)'); glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x + 26, y - 13, 26, 0, Math.PI * 2); ctx.fill();
    }
    if (i === NODE_POS.length - 1) {
      // the Drowned Bell looms over the last island
      ctx.beginPath();
      ctx.moveTo(x - 30, y - 34);
      ctx.quadraticCurveTo(x - 32, y - 82, x, y - 86);
      ctx.quadraticCurveTo(x + 32, y - 82, x + 30, y - 34);
      ctx.quadraticCurveTo(x + 15, y - 27, x, y - 34);
      ctx.quadraticCurveTo(x - 15, y - 27, x - 30, y - 34);
      ctx.closePath();
      ctx.fillStyle = 'rgba(90,190,230,0.55)'; ctx.fill();
      ctx.strokeStyle = 'rgba(220,250,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
      poly(ctx, [[x - 8, y - 40], [x - 6, y - 58], [x + 6, y - 58], [x + 8, y - 40]], 'rgba(201,151,63,0.9)');
    }
  });
}
