/** The HUD, drawn at native low-res pixels on a 2D overlay: score, ships, bombs, scanner, banners. */
import { DIFFICULTIES, RULES } from '../game/difficulty';
import type { Game } from '../game/Game';
import { CEILING_Y, deltaX, WORLD_W } from '../game/world';
import { drawText, drawTextCentred, textWidth } from '../render/font';
import type { Renderer } from '../render/Renderer';
import type { View } from '../render/view';
import type { Terrain } from '../game/terrain';
import { THEMES } from '../render/themes';
import { install } from './install';

const INK = '#f4f0ff';
const GOLD = '#ffd34a';
const DIM = '#9d8fc9';
const RED = '#ff5a4e';

/** Set by the app: touch controls on, phone held upright, and the notch insets in HUD pixels. */
export const hudOptions = { touch: false, portrait: false, safeL: 0, safeR: 0, muted: false };

/** Tappable regions drawn this frame (title screen), in HUD pixels. */
export const hudHits: { id: string; x: number; y: number; w: number; h: number }[] = [];

const DOT: Record<string, string> = {
  lander: '#5fd94e',
  mutant: '#ff5ce8',
  bomber: '#6f8cff',
  baiter: '#7cfff0',
  human: '#ffb08a',
  ship: '#ffffff',
};

/** A life: a little pixel heart, 7 × 6. */
function heartIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const rows = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  ctx.fillStyle = '#ff4a5e';
  rows.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) if (r[i] === '#') ctx.fillRect(x + i, y + j, 1, 1);
  });
  // Shine and a darker bottom edge.
  ctx.fillStyle = '#ffc2cc';
  ctx.fillRect(x + 1, y + 1, 1, 1);
  ctx.fillStyle = '#b8243a';
  ctx.fillRect(x + 2, y + 4, 1, 1);
  ctx.fillRect(x + 4, y + 4, 1, 1);
  ctx.fillRect(x + 3, y + 5, 1, 1);
}

function bombIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = GOLD;
  ctx.fillRect(x + 1, y, 1, 3);
  ctx.fillRect(x, y + 1, 3, 1);
}

function humanIcon(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y, 1, 1);
  ctx.fillRect(x, y + 1, 3, 2);
  ctx.fillRect(x, y + 3, 1, 1);
  ctx.fillRect(x + 2, y + 3, 1, 1);
}

export function drawHud(
  ctx: CanvasRenderingContext2D,
  g: Game,
  view: View,
  r: Renderer,
  terrain: Terrain,
  paused: boolean,
): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  const t = g.time;
  hudHits.length = 0;
  const L = 6 + hudOptions.safeL;
  const RX = W - 6 - hudOptions.safeR;

  if (hudOptions.portrait) {
    ctx.fillStyle = 'rgba(7, 3, 26, 0.88)';
    ctx.fillRect(0, 0, W, H);
    drawTextCentred(ctx, 'TURN YOUR', W / 2, Math.round(H * 0.42), GOLD);
    drawTextCentred(ctx, 'PHONE', W / 2, Math.round(H * 0.42) + 11, GOLD);
    drawTextCentred(ctx, 'SIDEWAYS', W / 2, Math.round(H * 0.42) + 22, GOLD);
    return;
  }

  if (g.phase === 'title') {
    drawTitle(ctx, g, W, H, t);
    drawInstall(ctx, W, H, L);
    return;
  }

  // Score + ships + bombs, top left.
  drawText(ctx, String(g.score).padStart(7, '0'), L, 5, INK);
  for (let i = 0; i < Math.min(g.lives, 6); i++) heartIcon(ctx, L + i * 9, 15);
  for (let i = 0; i < Math.min(g.bombs, 8); i++) bombIcon(ctx, L + i * 5, 23);

  // Wave + humans left, top right.
  const waveText = `WAVE ${g.wave}`;
  drawText(ctx, waveText, RX - textWidth(waveText), 5, INK);
  const diff = RULES[g.difficulty].label;
  drawText(ctx, diff, RX - textWidth(waveText) - 8 - textWidth(diff), 5, DIM);
  for (let i = 0; i < g.humans.length; i++) {
    const h = g.humans[i];
    const c =
      h.state === 'dead'
        ? '#4a3d66'
        : h.state === 'lifted' || h.state === 'grabbed'
          ? Math.floor(t * 6) % 2
            ? RED
            : '#ffb08a'
          : '#ffb08a';
    humanIcon(ctx, RX - (g.humans.length - i) * 5, 15, c);
  }

  drawScanner(ctx, g, terrain, W, THEMES[Math.max(0, view.theme)].scanner);
  if (g.boss) drawBossBar(ctx, g, W, H, t);
  if (view.mode === 'side') drawEdgeAlerts(ctx, g, r, W, H, t);
  else drawChaseAlerts(ctx, g, W, H, t);
  if (view.firstPerson > 0.5 && g.ship.alive) drawReticle(ctx, g, r);

  // Score popups in the world.
  for (const p of view.popups) {
    const s = r.project(p.x, p.y + p.t * 14);
    if (!s) continue;
    if (p.t > 0.9 && Math.floor(p.t * 20) % 2) continue;
    drawTextCentred(ctx, p.text, s[0], s[1], GOLD);
  }

  // Banners.
  if (g.messageT > 0 && g.message && !paused) {
    const y = Math.round(H * 0.36);
    const warning = g.message === 'WARNING';
    if (!warning || Math.floor(t * 4) % 2)
      drawTextCentred(ctx, g.message, W / 2, y, g.phase === 'over' || warning ? RED : GOLD, 2);
    if (g.subMessage) drawTextCentred(ctx, g.subMessage, W / 2, y + 20, INK);
    if (g.subBanner) drawTextCentred(ctx, g.subBanner, W / 2, y + 31, DIM);
  }
  if (g.phase === 'over') {
    drawTextCentred(
      ctx,
      `${RULES[g.difficulty].label} HIGH SCORE ${g.hiscore}`,
      W / 2,
      Math.round(H * 0.36) + 34,
      DIM,
    );
    if (Math.floor(t * 2) % 2) {
      drawTextCentred(
        ctx,
        hudOptions.touch ? 'TAP TO CONTINUE' : 'PRESS ENTER',
        W / 2,
        Math.round(H * 0.62),
        INK,
      );
    }
  }
  if (paused) drawPauseMenu(ctx, W, H, view);
}

const CAMERA_LABEL: Record<string, string> = { side: 'SIDE', chase: 'CHASE', first: 'COCKPIT' };

/** Pause: RESUME, sound on / off and the camera view, as buttons (tap or click; keys on desktop). */
function drawPauseMenu(ctx: CanvasRenderingContext2D, W: number, H: number, view: View): void {
  ctx.fillStyle = 'rgba(7, 3, 26, 0.55)';
  ctx.fillRect(0, 0, W, H);
  const top = Math.round(H * 0.3);
  drawTextCentred(ctx, 'PAUSED', W / 2, top, INK, 2);
  const keys = !hudOptions.touch;
  const items: [string, string, boolean][] = [
    ['resume', `${keys ? 'P  ' : ''}RESUME`, true],
    ['sound', `${keys ? 'M  ' : ''}SOUND  ${hudOptions.muted ? 'OFF' : 'ON'}`, false],
    ['camera', `${keys ? 'C  ' : ''}VIEW  ${CAMERA_LABEL[view.mode] ?? 'SIDE'}`, false],
  ];
  const bw = Math.max(...items.map(([, s]) => textWidth(s))) + 24;
  const bx = Math.round(W / 2 - bw / 2);
  items.forEach(([id, label, main], i) => {
    const by = top + 26 + i * 22;
    ctx.fillStyle = main ? GOLD : 'rgba(20, 10, 50, 0.9)';
    ctx.fillRect(bx, by, bw, 16);
    if (!main) {
      ctx.fillStyle = '#6d5c92';
      ctx.fillRect(bx, by, bw, 1);
      ctx.fillRect(bx, by + 15, bw, 1);
      ctx.fillRect(bx, by, 1, 16);
      ctx.fillRect(bx + bw - 1, by, 1, 16);
    }
    drawTextCentred(ctx, label, W / 2, by + 5, main ? '#1a0f3a' : INK);
    hudHits.push({ id, x: bx - 4, y: by - 3, w: bw + 8, h: 22 });
  });
}

function drawTitle(ctx: CanvasRenderingContext2D, g: Game, W: number, H: number, t: number): void {
  const y = Math.round(H * 0.5);
  // Dark bands behind the text so it reads over the scenery.
  ctx.fillStyle = 'rgba(8, 4, 26, 0.6)';
  ctx.fillRect(0, y - 5, W, hudOptions.touch ? 60 : 55);
  if (!hudOptions.touch) ctx.fillRect(0, H - 51, W, 46);
  drawTextCentred(ctx, 'THE ALIENS ARE TAKING OUR PEOPLE', W / 2, y, INK);
  // Difficulty picker.
  const items = DIFFICULTIES.map((d) => RULES[d].label);
  const gap = 14;
  const total = items.reduce((a, s) => a + textWidth(s), 0) + gap * (items.length - 1);
  let x = Math.round(W / 2 - total / 2);
  DIFFICULTIES.forEach((d, i) => {
    const on = d === g.difficulty;
    const w = textWidth(items[i]);
    if (on) {
      ctx.fillStyle = GOLD;
      ctx.fillRect(x - 3, y + 12, w + 6, 11);
    }
    drawText(ctx, items[i], x, y + 14, on ? '#1a0f3a' : DIM, 1, on ? null : undefined);
    hudHits.push({ id: d, x: x - 7, y: y + 7, w: w + 14, h: 21 });
    x += w + gap;
  });
  if (hudOptions.touch) {
    // A real button to start, so picking a difficulty never starts the game by accident.
    const label = 'START';
    const bw = textWidth(label, 2) + 16;
    const bx = Math.round(W / 2 - bw / 2);
    const by = y + 30;
    const pulse = Math.floor(t * 2) % 2;
    ctx.fillStyle = pulse ? GOLD : '#e8b52e';
    ctx.fillRect(bx, by, bw, 20);
    drawText(ctx, label, bx + 8, by + 3, '#1a0f3a', 2, null);
    hudHits.push({ id: 'start', x: bx - 6, y: by - 4, w: bw + 12, h: 28 });
    if (g.hiscore)
      drawTextCentred(ctx, `${RULES[g.difficulty].label} HIGH SCORE ${g.hiscore}`, W / 2, 6, INK);
    return;
  }
  drawTextCentred(ctx, '< >  OR 1 2 3  TO CHOOSE', W / 2, y + 27, DIM);
  if (Math.floor(t * 2) % 2) drawTextCentred(ctx, 'PRESS ENTER TO START', W / 2, y + 39, GOLD);
  const keys = [
    'ARROWS OR WASD  FLY',
    'SPACE  FIRE',
    'X  SMART BOMB    H  HYPERSPACE',
    'C  CAMERA    P  PAUSE    M  SOUND',
  ];
  keys.forEach((k, i) => drawTextCentred(ctx, k, W / 2, H - 46 + i * 10, DIM));
  if (g.hiscore) drawTextCentred(ctx, `${RULES[g.difficulty].label} HIGH SCORE ${g.hiscore}`, W / 2, 6, INK);
}

/** Title screen: an INSTALL button (and a close box), or the iOS how-to on top of everything. */
function drawInstall(ctx: CanvasRenderingContext2D, W: number, H: number, L: number): void {
  if (install.showHelp) {
    ctx.fillStyle = 'rgba(7, 3, 26, 0.92)';
    ctx.fillRect(0, 0, W, H);
    const y = Math.round(H * 0.3);
    drawTextCentred(ctx, 'INSTALL SKYGUARD', W / 2, y, GOLD, 2);
    const lines: [string, string][] = [
      ['1  TAP THE SHARE BUTTON', INK],
      ['   IN SAFARI', DIM],
      ['2  CHOOSE  ADD TO HOME SCREEN', INK],
      ['3  OPEN SKYGUARD FROM YOUR', INK],
      ['   HOME SCREEN FOR FULL SCREEN PLAY', DIM],
    ];
    const w = Math.max(...lines.map(([s]) => textWidth(s)));
    const lx = Math.round(W / 2 - w / 2);
    lines.forEach(([s, c], i) => drawText(ctx, s, lx, y + 26 + i * 11, c));
    shareIcon(ctx, lx + textWidth(lines[0][0]) + 5, y + 23);
    drawTextCentred(ctx, 'TAP ANYWHERE TO CLOSE', W / 2, y + 26 + lines.length * 11 + 12, DIM);
    return;
  }
  if (install.mode === 'none') return;
  const label = hudOptions.touch ? 'INSTALL APP' : 'I  INSTALL APP';
  const bw = textWidth(label) + 10;
  const x = L;
  const y = 5;
  ctx.fillStyle = GOLD;
  ctx.fillRect(x, y, bw, 12);
  drawText(ctx, label, x + 5, y + 2, '#1a0f3a', 1, null);
  hudHits.push({ id: 'install', x: x - 4, y: y - 4, w: bw + 8, h: 20 });
  // Close box: "not now".
  const cx = x + bw + 3;
  ctx.fillStyle = 'rgba(8, 4, 26, 0.75)';
  ctx.fillRect(cx, y, 12, 12);
  drawText(ctx, 'X', cx + 4, y + 2, DIM, 1, null);
  hudHits.push({ id: 'installX', x: cx - 2, y: y - 4, w: 18, h: 20 });
}

/** Safari's share button: a box with an arrow coming up out of it. */
function shareIcon(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#59e2ff';
  // Arrow.
  ctx.fillRect(x + 4, y, 1, 8);
  ctx.fillRect(x + 3, y + 1, 3, 1);
  ctx.fillRect(x + 2, y + 2, 1, 1);
  ctx.fillRect(x + 6, y + 2, 1, 1);
  // Open box.
  ctx.fillRect(x, y + 4, 3, 1);
  ctx.fillRect(x + 6, y + 4, 3, 1);
  ctx.fillRect(x, y + 4, 1, 7);
  ctx.fillRect(x + 8, y + 4, 1, 7);
  ctx.fillRect(x, y + 10, 9, 1);
}

/** The boss's health along the bottom of the screen. */
function drawBossBar(ctx: CanvasRenderingContext2D, g: Game, W: number, H: number, t: number): void {
  const b = g.boss!;
  if (b.state === 'enter' && b.stateT < 0.8) return;
  const bw = Math.min(Math.round(W * 0.5), 260);
  const bx = Math.round((W - bw) / 2);
  const by = H - 12 - (hudOptions.touch ? 0 : 0);
  const name = b.name;
  drawTextCentred(ctx, name, W / 2, by - 10, b.enraged && Math.floor(t * 4) % 2 ? RED : INK);
  ctx.fillStyle = 'rgba(10, 4, 30, 0.75)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
  const f = Math.max(0, b.hp / b.maxHp);
  ctx.fillStyle = b.flash > 0 ? '#ffffff' : b.enraged ? RED : GOLD;
  ctx.fillRect(bx, by, Math.round(bw * f), 4);
  // A notch at half health, where it gets angry.
  ctx.fillStyle = '#1a0f3a';
  ctx.fillRect(bx + Math.round(bw / 2), by, 1, 4);
}

/** Defender's scanner: the whole planet in a strip, centred on the camera. */
function drawScanner(
  ctx: CanvasRenderingContext2D,
  g: Game,
  terrain: Terrain,
  W: number,
  ground = '#4a3d76',
): void {
  const sw = Math.min(Math.round(W * 0.42), 240) & ~1;
  const sh = 30;
  const sx = Math.round((W - sw) / 2);
  const sy = 4;
  ctx.fillStyle = 'rgba(10, 4, 30, 0.72)';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = '#6d5c92';
  ctx.fillRect(sx - 1, sy - 1, sw + 2, 1);
  ctx.fillRect(sx - 1, sy + sh, sw + 2, 1);
  ctx.fillRect(sx - 1, sy, 1, sh);
  ctx.fillRect(sx + sw, sy, 1, sh);
  const toX = (x: number) => sx + sw / 2 + (deltaX(g.camX, x) / WORLD_W) * sw;
  const toY = (y: number) => sy + sh - 2 - (y / (CEILING_Y + 8)) * (sh - 4);
  // Mountains.
  if (!g.planetDestroyed) {
    ctx.fillStyle = ground;
    for (let px = 0; px < sw; px++) {
      const wx = g.camX + ((px - sw / 2) / sw) * WORLD_W;
      const hgt = terrain.skylineAt(wx) * 0.35;
      const y = Math.round(toY(hgt));
      ctx.fillRect(sx + px, y, 1, sy + sh - 1 - y);
    }
  }
  // The visible window.
  const vw = Math.max(4, Math.round(((g.viewHalf * 2) / WORLD_W) * sw));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  const vx = Math.round(sx + sw / 2 - vw / 2);
  ctx.fillRect(vx, sy, 2, 1);
  ctx.fillRect(vx, sy + sh - 1, 2, 1);
  ctx.fillRect(vx + vw - 2, sy, 2, 1);
  ctx.fillRect(vx + vw - 2, sy + sh - 1, 2, 1);
  ctx.fillRect(vx, sy, 1, 3);
  ctx.fillRect(vx + vw - 1, sy, 1, 3);
  ctx.fillRect(vx, sy + sh - 3, 1, 3);
  ctx.fillRect(vx + vw - 1, sy + sh - 3, 1, 3);
  const dot = (x: number, y: number, c: string, size = 1) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(toX(x)), Math.round(toY(y)), size, size);
  };
  for (const h of g.humans) {
    if (h.state === 'dead') continue;
    const blink = (h.state === 'lifted' || h.state === 'grabbed') && Math.floor(g.time * 6) % 2;
    dot(h.x, h.y + 2, blink ? RED : DOT.human);
  }
  for (const e of g.enemies) dot(e.x, Math.min(e.y, CEILING_Y), DOT[e.kind], 2);
  if (g.boss && Math.floor(g.time * 4) % 2) {
    const b = g.boss;
    ctx.fillStyle = RED;
    ctx.fillRect(Math.round(toX(b.x)) - 2, Math.round(toY(Math.min(Math.max(b.y, 10), CEILING_Y))) - 1, 5, 3);
  }
  if (g.ship.alive) dot(g.ship.x, g.ship.y, DOT.ship, 2);
}

/** Arrows at the screen edge pointing to landers carrying someone off. */
function drawEdgeAlerts(
  ctx: CanvasRenderingContext2D,
  g: Game,
  r: Renderer,
  W: number,
  H: number,
  t: number,
): void {
  if (Math.floor(t * 4) % 2 || g.phase !== 'play') return;
  for (const e of g.enemies) {
    if (e.kind !== 'lander' || (e.state !== 'lift' && e.state !== 'grab')) continue;
    const dx = deltaX(g.camX, e.x);
    if (Math.abs(dx) < g.viewHalf - 6) continue;
    const p = r.project(g.camX + Math.sign(dx) * g.viewHalf, e.y);
    const y = Math.max(44, Math.min(H - 20, p ? p[1] : H / 2));
    ctx.fillStyle = RED;
    if (dx > 0) {
      for (let i = 0; i < 4; i++) ctx.fillRect(W - 4 - i, y - i, 1, i * 2 + 1);
      drawText(ctx, '!', W - 13, y - 3, RED, 1, null);
    } else {
      for (let i = 0; i < 4; i++) ctx.fillRect(3 + i, y - i, 1, i * 2 + 1);
      drawText(ctx, '!', 9, y - 3, RED, 1, null);
    }
  }
}

/** Cockpit view: a gunsight where the lasers go, at the edge of their range. */
function drawReticle(ctx: CanvasRenderingContext2D, g: Game, r: Renderer): void {
  const s = g.ship;
  const p = r.project(s.x + s.facing * 160, s.y - 0.5);
  if (!p) return;
  const x = Math.round(p[0]);
  const y = Math.round(p[1]);
  ctx.fillStyle = 'rgba(124, 255, 240, 0.8)';
  for (const [dx, dy, w, h] of [
    [-7, 0, 4, 1],
    [4, 0, 4, 1],
    [0, -7, 1, 4],
    [0, 4, 1, 4],
  ])
    ctx.fillRect(x + dx, y + dy, w, h);
  ctx.fillRect(x, y, 1, 1);
}

/** Chase and cockpit views: abductions out of sight get an arrow at the top (ahead) or bottom (behind). */
function drawChaseAlerts(ctx: CanvasRenderingContext2D, g: Game, W: number, H: number, t: number): void {
  if (Math.floor(t * 4) % 2 || g.phase !== 'play') return;
  let ahead = false;
  let behind = false;
  for (const e of g.enemies) {
    if (e.kind !== 'lander' || (e.state !== 'lift' && e.state !== 'grab')) continue;
    const dx = deltaX(g.camX, e.x);
    if (Math.abs(dx) < g.viewHalf - 6) continue;
    if (Math.sign(dx) === g.ship.facing) ahead = true;
    else behind = true;
  }
  ctx.fillStyle = RED;
  const cx = Math.round(W / 2);
  if (ahead) {
    const y = 40;
    for (let i = 0; i < 4; i++) ctx.fillRect(cx - i, y + i, i * 2 + 1, 1);
    drawText(ctx, '!', cx - 2, y + 6, RED, 1, null);
  }
  if (behind) {
    const y = g.boss ? H - 30 : H - 8;
    for (let i = 0; i < 4; i++) ctx.fillRect(cx - i, y - i, i * 2 + 1, 1);
    drawText(ctx, 'BEHIND', cx - Math.round(textWidth('BEHIND') / 2), y - 14, RED, 1, null);
  }
}
