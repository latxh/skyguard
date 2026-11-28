/**
 * Boss fights: one at the end of every planet. Each boss is a big multi-part enemy with its own
 * movement and a rotation of attacks. Pure rules, like the rest of src/game — the renderer reads the
 * boss's state and parts to draw it.
 *
 * A boss is made of parts (hit boxes). A laser stops at the first solid part along its beam; the
 * part's `mult` says how much damage that does (0 = armour, which just sparks). Some parts carry their
 * own hit points (the Prism's shards) and break off on their own.
 */
import type { Bullet, BulletStyle, Game } from './Game';
import { sectionIndex, loopOf, SECTIONS, type BossKind } from './sections';
import { CEILING_Y, clamp, deltaX, ease, wrapX } from './world';

export interface BossPart {
  id: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Damage per laser hit (0 = armour: stops lasers, takes nothing). */
  mult: number;
  /** Touching it kills the ship. */
  lethal: boolean;
  /** Own hit points (> 0: this part breaks off by itself; 0: hits go to the boss). */
  hp: number;
  alive: boolean;
  /** Can be hit / touched right now (a worm segment underground can't). */
  solid: boolean;
}

export type BossState = 'enter' | 'fight' | 'dying';

export interface Boss {
  kind: BossKind;
  name: string;
  x: number;
  /** Centre height (the Forge Walker: the soles of its feet). */
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  t: number;
  state: BossState;
  stateT: number;
  /** Seconds until the next attack, the attack running (−1 = none) and its clock. */
  atkT: number;
  atk: number;
  atkClock: number;
  atkCount: number;
  /** Which side of the ship it keeps to. */
  side: 1 | -1;
  /** Seconds of white hit flash left. */
  flash: number;
  parts: BossPart[];
  /** Spin of orbiting bits / bullet spirals. */
  spin: number;
  /** Hive Mind: how open its eye is (0–1). Forge Walker: walk cycle. */
  open: number;
  /** Sub-mode (worm: 'under' / 'leap'; prism/hive: 'move' / 'hold'). */
  mode: string;
  modeT: number;
  /** Worm body / helper positions. */
  segs: { x: number; y: number }[];
  targetX: number;
  /** 0–1: tentacle lash / walker stride lean. */
  lash: number;
  /** Prism: seconds until broken shards grow back. */
  regrowT: number;
  /** Facing (−1 / 1) for bosses that look at the ship. */
  face: 1 | -1;
  enraged: boolean;
  /** Per-boss random phase. */
  seed: number;
}

/** Seconds a dying boss keeps exploding before it's gone. */
export const BOSS_DIE_T = 2.8;

const BASE_HP: Record<BossKind, number> = {
  mothership: 170,
  sandworm: 130,
  prism: 100,
  walker: 150,
  hive: 140,
};

export const BOSS_SCORE = 5000;

const WORM_SEGS = 14;
const WORM_GAP = 6.5;
const WORM_UNDER_Y = -18;
const PRISM_SHARDS = 6;
const PRISM_ORBIT = 24;
const HIVE_TENTACLES = [-12, -6, 0, 6, 12];
const HIVE_TSEGS = 7;
const HIVE_TGAP = 5;

/** Difficulty multipliers for bosses: easy is softer but still a fight. */
function hpScale(g: Game): number {
  return g.D.bossHp * (1 + loopOf(g.wave) * 0.5);
}
function fireMul(g: Game, b: Boss): number {
  return (0.55 + 0.45 * g.D.fire) * (1 + loopOf(g.wave) * 0.25) * (b.enraged ? 1.25 : 1);
}
function speedMul(g: Game): number {
  return g.D.bullet * (1 + loopOf(g.wave) * 0.1);
}

function part(id: string, rx: number, ry: number, mult: number, hp = 0, lethal = true): BossPart {
  return { id, x: 0, y: 0, rx, ry, mult, lethal, hp, alive: true, solid: true };
}

export function spawnBoss(g: Game, kind: BossKind): Boss {
  const s = g.ship;
  const side: 1 | -1 = s.facing;
  const maxHp = Math.round(BASE_HP[kind] * hpScale(g));
  const b: Boss = {
    kind,
    name: SECTIONS[sectionIndex(g.wave)].bossName,
    x: wrapX(s.x + side * 120),
    y: CEILING_Y + 50,
    vx: 0,
    vy: 0,
    hp: maxHp,
    maxHp,
    t: 0,
    state: 'enter',
    stateT: 0,
    atkT: 1.2,
    atk: -1,
    atkClock: 0,
    atkCount: 0,
    side,
    flash: 0,
    parts: [],
    spin: 0,
    open: 0,
    mode: 'move',
    modeT: 0,
    segs: [],
    targetX: s.x,
    lash: 0,
    regrowT: 0,
    face: side === 1 ? -1 : 1,
    enraged: false,
    seed: g.random() * 100,
  };
  switch (kind) {
    case 'mothership':
      b.parts = [part('core', 9, 3, 2), part('hull', 36, 5, 1), part('dome', 13, 5, 1)];
      break;
    case 'sandworm': {
      b.x = wrapX(s.x + side * 260);
      b.y = WORM_UNDER_Y;
      b.mode = 'under';
      b.targetX = wrapX(s.x + side * 50);
      for (let i = 0; i < WORM_SEGS; i++)
        b.segs.push({ x: wrapX(b.x + side * i * WORM_GAP), y: WORM_UNDER_Y });
      b.parts = b.segs.map((_, i) =>
        i === 0 ? part('head', 6.5, 6.5, 3) : part(`seg${i}`, i > WORM_SEGS - 3 ? 3.5 : 4.8, 4.8, 0.4),
      );
      break;
    }
    case 'prism': {
      const shardHp = Math.max(3, Math.round(6 * hpScale(g)));
      b.parts = [part('core', 8, 12, 0.2)];
      for (let k = 0; k < PRISM_SHARDS; k++) b.parts.push(part(`shard${k}`, 4, 4.5, 1, shardHp));
      break;
    }
    case 'walker':
      b.y = CEILING_Y + 60;
      b.x = wrapX(s.x + side * 110);
      b.parts = [
        part('furnace', 17, 3.5, 1.6),
        part('armourLow', 17, 3, 0),
        part('armourHigh', 17, 4.5, 0),
        part('cannon', 6, 3.5, 0.8),
        part('legL', 3.5, 17, 0),
        part('legR', 3.5, 17, 0),
      ];
      break;
    case 'hive':
      b.parts = [part('brain', 17, 13, 0.12)];
      for (let k = 0; k < HIVE_TENTACLES.length; k++)
        for (let i = 3; i < HIVE_TSEGS; i++) b.parts.push(part(`t${k}_${i}`, 2.4, 2.4, 0));
      break;
  }
  layout(b, g);
  return b;
}

// ------------------------------------------------------------------ shooting helpers

function shoot(
  g: Game,
  x: number,
  y: number,
  angle: number,
  speed: number,
  style: BulletStyle,
  extra: Partial<Bullet> = {},
): void {
  const sp = speed * speedMul(g);
  g.bullets.push({
    x: wrapX(x),
    y,
    vx: Math.cos(angle) * sp,
    vy: Math.sin(angle) * sp,
    t: 0,
    r: 1.4,
    g: 0,
    life: 4,
    style,
    ...extra,
  });
}

function aim(g: Game, x: number, y: number, lead = 0): number {
  const s = g.ship;
  return Math.atan2(s.y - y, deltaX(x, s.x) + s.vx * lead * g.D.lead);
}

function ring(g: Game, x: number, y: number, n: number, speed: number, style: BulletStyle, off = 0): void {
  for (let k = 0; k < n; k++) shoot(g, x, y, off + (k / n) * Math.PI * 2, speed, style);
}

/** True on the frames where the attack clock crosses each multiple of `every` from `start` on. */
function tick(at: number, dt: number, every: number, start = 0, until = Infinity): boolean {
  if (at < start || at - start > until) return false;
  const a = Math.floor((at - start) / every);
  const p = at - dt < start ? -1 : Math.floor((at - dt - start) / every);
  return a !== p;
}

/** Once, at time `when` in the attack. */
function at1(at: number, dt: number, when: number): boolean {
  return at >= when && at - dt < when;
}

interface Attack {
  dur: number;
  enragedOnly?: boolean;
  run(g: Game, b: Boss, at: number, dt: number): void;
}

// ------------------------------------------------------------------ the Mothership

const MS_TURRETS = [-27, -13.5, 0, 13.5, 27];

const MOTHERSHIP: Attack[] = [
  {
    // Every turret fires at once, three times: the multi-fire.
    dur: 1.1,
    run(g, b, at, dt) {
      if (!tick(at, dt, 0.3, 0, 0.7)) return;
      for (const dx of MS_TURRETS) shoot(g, b.x + dx, b.y - 4, aim(g, b.x + dx, b.y - 4, 0.5), 80, 'orb');
      g.sfx('bossShot');
    },
  },
  {
    // A fan of shots sprayed down from the glowing belly.
    dur: 1.3,
    run(g, b, at, dt) {
      if (!tick(at, dt, 0.6, 0, 0.7)) return;
      const n = b.enraged ? 15 : 11;
      const off = at > 0.3 ? 0.5 : 0;
      for (let k = 0; k < n; k++) {
        const a = -Math.PI * (0.06 + (0.88 * (k + off)) / (n - 1 + off));
        shoot(g, b.x, b.y - 7, a, 62, 'orb');
      }
      g.sfx('bossShot');
    },
  },
  {
    // Launches landers out of its hangar.
    dur: 0.9,
    run(g, b, at, dt) {
      if (!at1(at, dt, 0.25)) return;
      const n = g.enemies.filter((e) => !e.dead).length;
      for (let k = 0; k < 2 && n + k < 6; k++) {
        const kind = g.planetDestroyed ? 'mutant' : 'lander';
        const e = g.addEnemy(kind, b.x + (k ? 10 : -10), b.y - 8, kind === 'lander' ? 'roam' : 'chase');
        e.cruiseY = Math.min(e.cruiseY, b.y - 12);
        e.huntT = 0.5;
        g.emit({ type: 'spawn', x: e.x, y: e.y });
      }
      g.sfx('spawn');
    },
  },
  MS_TURRET_SPIRAL(),
];

function MS_TURRET_SPIRAL(): Attack {
  return {
    // Hurt: a spinning four-armed spray.
    dur: 2.4,
    enragedOnly: true,
    run(g, b, at, dt) {
      b.spin += dt * 2.2;
      if (!tick(at, dt, 0.09)) return;
      for (let k = 0; k < 4; k++) shoot(g, b.x, b.y - 2, b.spin + (k * Math.PI) / 2, 58, 'orb');
      if (tick(at, dt, 0.36)) g.sfx('bossShot');
    },
  };
}

function moveMothership(g: Game, b: Boss, dt: number): void {
  const s = g.ship;
  if (b.state === 'enter') {
    b.vy = (95 - b.y) * 1.4;
    b.vx = deltaX(b.x, wrapX(s.x + b.side * 100)) * 0.8;
    return;
  }
  b.modeT += dt;
  // Every so often it crosses over the top of the ship to the other side.
  if (b.mode === 'move' && b.modeT > 11) {
    b.mode = 'cross';
    b.modeT = 0;
    b.side = b.side === 1 ? -1 : 1;
  } else if (b.mode === 'cross' && Math.abs(deltaX(s.x, b.x) - b.side * 95) < 25) {
    b.mode = 'move';
    b.modeT = 0;
  }
  const tx = wrapX(s.x + b.side * 95);
  const ty = b.mode === 'cross' ? 116 : 62 + 32 * (0.5 + 0.5 * Math.sin(b.t * 0.35 + b.seed));
  const max = b.mode === 'cross' ? 120 : 70;
  b.vx += (clamp(deltaX(b.x, tx) * 1.2, -max, max) - b.vx) * ease(2, dt);
  b.vy += (clamp((ty - b.y) * 1.2, -40, 40) - b.vy) * ease(3, dt);
}

// ------------------------------------------------------------------ the Dune Worm

const SANDWORM: Attack[] = [
  {
    // Spits sand at the ship while its head is up.
    dur: 1.0,
    run(g, b, at, dt) {
      if (b.segs[0].y < 8 || !tick(at, dt, 0.25, 0, 0.6)) return;
      const h = b.segs[0];
      shoot(g, h.x, h.y, aim(g, h.x, h.y, 0.4), 78, 'sand', { r: 1.6 });
      g.sfx('bossShot');
    },
  },
];

function moveWorm(g: Game, b: Boss, dt: number): void {
  const s = g.ship;
  const head = b.segs[0];
  const grav = b.enraged ? 135 : 110;
  b.modeT += dt;
  if (b.mode === 'under') {
    const speed = (b.enraged ? 200 : 150) * Math.min(1.3, g.D.speed + 0.3);
    const dx = deltaX(head.x, b.targetX);
    head.x = wrapX(head.x + clamp(dx * 3, -speed, speed) * dt);
    head.y += (WORM_UNDER_Y - head.y) * ease(6, dt);
    if (b.modeT > 0.6 && (Math.abs(dx) < 6 || b.modeT > 2.6)) {
      // Burst out of the sand in an arc across the ship.
      b.mode = 'leap';
      b.modeT = 0;
      const apex = clamp(s.y + 12, 50, 112);
      b.vy = Math.sqrt(2 * grav * (apex - head.y));
      b.vx = Math.sign(deltaX(head.x, s.x) || 1) * (b.enraged ? 78 : 64);
      head.y = Math.max(head.y, -6);
      if (b.state === 'enter') b.state = 'fight';
      g.emit({ type: 'shake', amount: 4 });
      g.emit({ type: 'splash', x: head.x, y: 0, style: 'sand', big: true });
      g.sfx('roar');
    }
  } else {
    const before = b.vy;
    b.vy -= grav * dt;
    head.x = wrapX(head.x + b.vx * dt);
    head.y += b.vy * dt;
    // At the top of the arc: a burst of sand in every direction.
    if (before > 0 && b.vy <= 0 && g.ship.alive && g.phase === 'play') {
      ring(g, head.x, head.y, b.enraged ? 14 : 10, 50, 'sand', b.t);
      g.sfx('bossShot');
    }
    if (head.y < WORM_UNDER_Y + 4 && b.vy < 0) {
      b.mode = 'under';
      b.modeT = 0;
      g.emit({ type: 'splash', x: head.x, y: 0, style: 'sand', big: true });
      const side = g.random() < 0.5 ? -1 : 1;
      b.targetX = wrapX(s.x + side * (40 + g.random() * 50));
    }
  }
  // The body follows the head like a chain.
  for (let i = 1; i < b.segs.length; i++) {
    const p = b.segs[i - 1];
    const q = b.segs[i];
    const dx = deltaX(p.x, q.x);
    const dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > WORM_GAP) {
      q.x = wrapX(p.x + (dx / d) * WORM_GAP);
      q.y = p.y + (dy / d) * WORM_GAP;
    }
    // Underground the body sinks back down out of the way.
    if (q.y < 0) q.y += (WORM_UNDER_Y - q.y) * ease(1.5, dt);
  }
  b.x = head.x;
  b.y = head.y;
  b.vx = b.mode === 'leap' ? b.vx : 0;
}

// ------------------------------------------------------------------ the Prism

const PRISM: Attack[] = [
  {
    // Rings of ice shards.
    dur: 1.1,
    run(g, b, at, dt) {
      if (!tick(at, dt, 0.5, 0, 0.6)) return;
      ring(g, b.x, b.y, b.enraged ? 16 : 12, 52, 'ice', at > 0.25 ? Math.PI / 12 : 0);
      g.sfx('bossShot');
    },
  },
  {
    // Every shard still orbiting shoots at the ship.
    dur: 0.8,
    run(g, b, at, dt) {
      if (!tick(at, dt, 0.35, 0, 0.4)) return;
      for (const p of b.parts) {
        if (p.id.startsWith('shard') && p.alive) shoot(g, p.x, p.y, aim(g, p.x, p.y, 0.3), 85, 'ice');
      }
      g.sfx('bossShot');
    },
  },
  {
    // Freeze ray: a warning line, then a beam right across the sky at that height.
    dur: 2.3,
    run(g, b, at, dt) {
      b.mode = at < 2.1 ? 'hold' : 'move';
      if (at1(at, dt, 0)) {
        g.beams.push({ x: b.x, y: b.y, half: 380, hh: 2.6, warn: 1.1, on: 0.9, t: 0, style: 'ice' });
        g.sfx('beamCharge');
      }
      if (at1(at, dt, 1.1)) {
        g.sfx('beam');
        g.emit({ type: 'shake', amount: 3 });
      }
    },
  },
  {
    // Blinks to the other side of the ship.
    dur: 1.0,
    run(g, b, at, dt) {
      if (!at1(at, dt, 0.45)) return;
      g.emit({ type: 'spawn', x: b.x, y: b.y });
      b.side = b.side === 1 ? -1 : 1;
      b.x = wrapX(g.ship.x + b.side * 110);
      b.vx = 0;
      g.emit({ type: 'spawn', x: b.x, y: b.y });
      g.emit({ type: 'flash', r: 0.6, g: 0.9, b: 1, a: 0.35 });
      g.sfx('hyper');
    },
  },
];

function movePrism(g: Game, b: Boss, dt: number): void {
  const s = g.ship;
  b.spin += dt * (b.enraged ? 1.5 : 0.9);
  const shards = b.parts.filter((p) => p.id.startsWith('shard'));
  const left = shards.filter((p) => p.alive).length;
  // Armoured while any shard is left; brittle once they're all broken.
  b.parts[0].mult = left > 0 ? 0.2 : 1.5;
  if (left === 0 && b.state === 'fight') {
    b.regrowT -= dt;
    if (b.regrowT <= 0) {
      for (const p of shards) {
        p.alive = true;
        p.hp = Math.max(3, Math.round(6 * hpScale(g)));
      }
      g.emit({ type: 'spawn', x: b.x, y: b.y });
      g.sfx('spawn');
    }
  }
  if (b.state === 'enter') {
    b.vy = (80 - b.y) * 1.3;
    b.vx = deltaX(b.x, wrapX(s.x + b.side * 110)) * 0.8;
    return;
  }
  if (b.mode === 'hold') {
    b.vx *= Math.exp(-6 * dt);
    b.vy *= Math.exp(-6 * dt);
    return;
  }
  const tx = wrapX(s.x + b.side * 110);
  const ty = 58 + 28 * (0.5 + 0.5 * Math.sin(b.t * 0.45 + b.seed));
  b.vx += (clamp(deltaX(b.x, tx) * 1.1, -60, 60) - b.vx) * ease(2, dt);
  b.vy += (clamp((ty - b.y) * 1.4, -45, 45) - b.vy) * ease(3, dt);
}

// ------------------------------------------------------------------ the Forge Walker

/** Furnace height above the walker's feet. */
export const WALKER_FURNACE_Y = 43.5;

const WALKER: Attack[] = [
  {
    // Lobs fireballs that come down where the ship is.
    dur: 1.5,
    run(g, b, at, dt) {
      if (!tick(at, dt, 0.35, 0, 0.75)) return;
      const s = g.ship;
      const x0 = b.x;
      const y0 = b.y + 62;
      const T = 1.7;
      const G = 70;
      const tx = s.x + (g.random() - 0.5) * 50 + s.vx * 0.5 * g.D.lead;
      const vx = deltaX(x0, tx) / T;
      const vy = (s.y - y0 + 0.5 * G * T * T) / T;
      g.bullets.push({ x: x0, y: y0, vx, vy, t: 0, r: 2.2, g: G, life: 5, style: 'mortar' });
      g.sfx('bossShot');
    },
  },
  {
    // Flamethrower out of the furnace.
    dur: 1.7,
    run(g, b, at, dt) {
      if (!tick(at, dt, 0.05, 0.25, 1.3)) return;
      const x = b.x + b.face * 16;
      const y = b.y + WALKER_FURNACE_Y;
      const a = aim(g, x, y) + (g.random() - 0.5) * 0.3;
      shoot(g, x, y, a, 125, 'fire', { life: 1.05, r: 1.9 });
      if (tick(at, dt, 0.3, 0.25)) g.sfx('flame');
    },
  },
  {
    // Stomp: a shockwave runs along the ground both ways.
    dur: 1.0,
    run(g, b, at, dt) {
      if (!at1(at, dt, 0.35)) return;
      for (const d of [-1, 1]) {
        g.bullets.push({
          x: b.x + d * 14,
          y: 3,
          vx: d * 95,
          vy: 0,
          t: 0,
          r: 3,
          g: 0,
          life: 3,
          style: 'wave',
        });
      }
      for (let k = 0; k < 6; k++)
        shoot(g, b.x, 4, Math.PI * (0.2 + 0.6 * (k / 5)), 60, 'sand', { g: 50, r: 1.6 });
      g.emit({ type: 'shake', amount: 6 });
      g.sfx('stomp');
    },
  },
  {
    // Hurt: lava rains down around the ship.
    dur: 2.2,
    enragedOnly: true,
    run(g, _b, at, dt) {
      if (!tick(at, dt, 0.14, 0, 1.9)) return;
      const x = g.ship.x + (g.random() - 0.5) * 240;
      g.bullets.push({
        x: wrapX(x),
        y: CEILING_Y + 6,
        vx: 0,
        vy: -55,
        t: 0,
        r: 1.8,
        g: 25,
        life: 5,
        style: 'fire',
      });
    },
  },
];

function moveWalker(g: Game, b: Boss, dt: number): void {
  const s = g.ship;
  if (b.state === 'enter') {
    // Drops out of the sky and lands with a crash.
    b.vy -= 160 * dt;
    b.vx = 0;
    if (b.y + b.vy * dt <= 0) {
      b.y = 0;
      b.vy = 0;
      b.state = 'fight';
      b.stateT = 0;
      g.emit({ type: 'shake', amount: 12 });
      g.emit({ type: 'splash', x: b.x, y: 0, style: 'fire', big: true });
      g.sfx('stomp');
    }
    return;
  }
  const dx = deltaX(b.x, s.x);
  b.face = dx >= 0 ? 1 : -1;
  // Walks after the ship, keeping a little way off.
  const want = Math.abs(dx) > 70 ? Math.sign(dx) * (b.enraged ? 26 : 18) : 0;
  b.vx += (want - b.vx) * ease(2, dt);
  b.vy = 0;
  b.y = 0;
  b.open += Math.abs(b.vx) * dt * 0.09;
}

// ------------------------------------------------------------------ the Hive Mind

const HIVE: Attack[] = [
  {
    // A three-armed spiral of spores.
    dur: 2.6,
    run(g, b, at, dt) {
      b.spin += dt * 2.6;
      if (!tick(at, dt, 0.075)) return;
      for (let k = 0; k < 3; k++) shoot(g, b.x, b.y, b.spin + (k * Math.PI * 2) / 3, 46, 'spore');
      if (tick(at, dt, 0.3)) g.sfx('bossShot');
    },
  },
  {
    // Births mutants.
    dur: 0.9,
    run(g, b, at, dt) {
      if (!at1(at, dt, 0.3)) return;
      const n = g.enemies.filter((e) => !e.dead).length;
      for (let k = 0; k < (b.enraged ? 3 : 2) && n + k < 6; k++) {
        const e = g.addEnemy('mutant', b.x + (k - 1) * 10, b.y - 10, 'chase');
        g.emit({ type: 'spawn', x: e.x, y: e.y });
      }
      g.sfx('mutate');
    },
  },
  {
    // A slow ring with a few fast shots aimed through it.
    dur: 1.3,
    run(g, b, at, dt) {
      if (!tick(at, dt, 0.6, 0, 0.7)) return;
      ring(g, b.x, b.y, 16, 38, 'spore', at > 0.3 ? Math.PI / 16 : 0);
      const a = aim(g, b.x, b.y, 0.5);
      for (const d of [-0.12, 0, 0.12]) shoot(g, b.x, b.y, a + d, 92, 'spore', { r: 1.6 });
      g.sfx('bossShot');
    },
  },
  {
    // Hurt: the tentacles lash out at the ship.
    dur: 1.6,
    enragedOnly: true,
    run(_g, b, at) {
      b.lash = Math.sin(clamp(at / 1.6, 0, 1) * Math.PI);
    },
  },
];

function moveHive(g: Game, b: Boss, dt: number): void {
  const s = g.ship;
  // The eye: shut (shots glance off), then open and soft.
  const cycle = 7;
  const c = (b.t + 1) % cycle;
  const want = c > 3.6 && c < 6.6 ? 1 : 0;
  b.open += (want - b.open) * ease(7, dt);
  b.parts[0].mult = b.open > 0.6 ? 2.2 : 0.12;
  if (b.lash > 0 && b.atk !== 3) b.lash = Math.max(0, b.lash - dt * 2);
  if (b.state === 'enter') {
    b.vy = (84 - b.y) * 1.2;
    b.vx = deltaX(b.x, wrapX(s.x + b.side * 105)) * 0.8;
    return;
  }
  const tx = wrapX(s.x + b.side * 105);
  const ty = 76 + 20 * Math.sin(b.t * 0.5 + b.seed);
  b.vx += (clamp(deltaX(b.x, tx) * 1.1, -55, 55) - b.vx) * ease(2, dt);
  b.vy += (clamp((ty - b.y) * 1.3, -40, 40) - b.vy) * ease(3, dt);
}

/** Tentacle joint positions for the Hive Mind (shared with the renderer). */
export function hiveTentacle(b: Boss, k: number, shipX: number, out: { x: number; y: number }[]): void {
  const baseX = b.x + HIVE_TENTACLES[k];
  let x = baseX;
  let y = b.y - 9;
  const reach = 1 + b.lash * 1.6;
  const toShip = Math.sign(deltaX(b.x, shipX)) || 1;
  out.length = 0;
  out.push({ x: wrapX(x), y });
  for (let i = 1; i < HIVE_TSEGS; i++) {
    const f = i / HIVE_TSEGS;
    const a =
      -Math.PI / 2 +
      Math.sin(b.t * 1.7 + k * 1.3 + i * 0.55) * 0.45 * f +
      HIVE_TENTACLES[k] * 0.02 +
      b.lash * toShip * 1.1 * f;
    x += Math.cos(a) * HIVE_TGAP * reach;
    y += Math.sin(a) * HIVE_TGAP * reach;
    out.push({ x: wrapX(x), y });
  }
}

// ------------------------------------------------------------------ shared

const ATTACKS: Record<BossKind, Attack[]> = {
  mothership: MOTHERSHIP,
  sandworm: SANDWORM,
  prism: PRISM,
  walker: WALKER,
  hive: HIVE,
};

const tmp: { x: number; y: number }[] = [];

/** Place every part in the world from the boss's state. */
function layout(b: Boss, g: Game): void {
  const P = b.parts;
  switch (b.kind) {
    case 'mothership':
      place(P[0], b.x, b.y - 7);
      place(P[1], b.x, b.y);
      place(P[2], b.x, b.y + 8);
      break;
    case 'sandworm':
      for (let i = 0; i < P.length; i++) {
        place(P[i], b.segs[i].x, b.segs[i].y);
        P[i].solid = b.segs[i].y > -3;
      }
      break;
    case 'prism':
      place(P[0], b.x, b.y);
      for (let k = 0; k < PRISM_SHARDS; k++) {
        const a = b.spin + (k / PRISM_SHARDS) * Math.PI * 2;
        place(P[k + 1], b.x + Math.cos(a) * PRISM_ORBIT, b.y + Math.sin(a) * PRISM_ORBIT);
      }
      break;
    case 'walker': {
      const stride = Math.sin(b.open * Math.PI * 2) * 5;
      place(P[0], b.x, b.y + WALKER_FURNACE_Y);
      place(P[1], b.x, b.y + 37);
      place(P[2], b.x, b.y + 51);
      place(P[3], b.x + b.face * 3, b.y + 59);
      place(P[4], b.x - 9 + stride, b.y + 17);
      place(P[5], b.x + 9 - stride, b.y + 17);
      break;
    }
    case 'hive': {
      place(P[0], b.x, b.y);
      let n = 1;
      for (let k = 0; k < HIVE_TENTACLES.length; k++) {
        hiveTentacle(b, k, g.ship.x, tmp);
        for (let i = 3; i < HIVE_TSEGS; i++) place(P[n++], tmp[i].x, tmp[i].y);
      }
      break;
    }
  }
}

function place(p: BossPart, x: number, y: number): void {
  p.x = wrapX(x);
  p.y = y;
}

export function updateBoss(g: Game, b: Boss, dt: number): void {
  b.t += dt;
  b.stateT += dt;
  b.flash = Math.max(0, b.flash - dt);
  const live = g.ship.alive && g.phase === 'play';

  if (b.state === 'dying') {
    // Sinks, shudders and keeps blowing up.
    b.vx *= Math.exp(-3 * dt);
    b.vy = b.kind === 'walker' ? 0 : -8;
    if (b.kind === 'sandworm') for (const s of b.segs) s.y -= 6 * dt;
    if (tick(b.stateT, dt, 0.16)) {
      const p = b.parts[Math.floor(g.random() * b.parts.length)];
      g.emit({ type: 'explode', x: p.x + (g.random() - 0.5) * p.rx, y: p.y, kind: 'boss', boss: b.kind });
      g.emit({ type: 'shake', amount: 3 });
      g.sfx('explode');
    }
  } else {
    if (b.state === 'enter' && b.kind !== 'walker' && b.kind !== 'sandworm' && b.stateT > 3) {
      b.state = 'fight';
      b.stateT = 0;
    }
    b.enraged = b.hp < b.maxHp * 0.5;
    switch (b.kind) {
      case 'mothership':
        moveMothership(g, b, dt);
        break;
      case 'sandworm':
        moveWorm(g, b, dt);
        break;
      case 'prism':
        movePrism(g, b, dt);
        break;
      case 'walker':
        moveWalker(g, b, dt);
        break;
      case 'hive':
        moveHive(g, b, dt);
        break;
    }
    if (b.state === 'fight') runAttacks(g, b, dt, live);
  }
  if (b.kind !== 'sandworm') {
    b.x = wrapX(b.x + b.vx * dt);
    b.y = b.kind === 'walker' ? Math.max(0, b.y + b.vy * dt) : clamp(b.y + b.vy * dt, 20, CEILING_Y + 80);
  }
  layout(b, g);
}

function runAttacks(g: Game, b: Boss, dt: number, live: boolean): void {
  const list = ATTACKS[b.kind];
  if (b.atk < 0) {
    if (!live) return;
    b.atkT -= dt * fireMul(g, b);
    if (b.atkT > 0) return;
    // Next attack in the rotation (the hurt-only ones join in once it's below half health).
    for (let tries = 0; tries < list.length; tries++) {
      const i = b.atkCount++ % list.length;
      if (list[i].enragedOnly && !b.enraged) continue;
      b.atk = i;
      // A hair below zero so things timed "at 0" fire on the attack's first frame.
      b.atkClock = -1e-6;
      break;
    }
    return;
  }
  const a = list[b.atk];
  b.atkClock += dt;
  if (live) a.run(g, b, b.atkClock, dt);
  if (b.atkClock >= a.dur || !live) {
    b.atk = -1;
    b.atkT = b.enraged ? 1.0 : 1.4;
    if (b.mode === 'hold') b.mode = 'move';
  }
}

/**
 * A laser (or smart bomb) hit on a part. Returns the points scored. Armour sparks; shards lose their
 * own hit points; anything else hurts the boss.
 */
export function damageBoss(g: Game, b: Boss, p: BossPart, amount: number, raw = false): number {
  if (b.state !== 'fight') {
    g.emit({ type: 'spark', x: p.x, y: p.y, armour: true });
    return 0;
  }
  if (p.hp > 0) {
    p.hp -= amount;
    b.flash = 0.06;
    g.emit({ type: 'spark', x: p.x, y: p.y, armour: false });
    if (p.hp <= 0) {
      p.alive = false;
      p.hp = 0;
      g.emit({ type: 'explode', x: p.x, y: p.y, kind: 'boss', boss: b.kind });
      g.sfx('explode');
      if (b.kind === 'prism' && !b.parts.some((q) => q.id.startsWith('shard') && q.alive)) b.regrowT = 9;
      return 100;
    }
    g.sfx('bossHit');
    return 10;
  }
  const mult = raw ? 1 : p.mult;
  if (mult <= 0.15) {
    g.emit({ type: 'spark', x: p.x, y: p.y, armour: true });
    g.sfx('clank');
    if (mult <= 0) return 0;
  } else {
    g.emit({ type: 'spark', x: p.x, y: p.y, armour: false });
    g.sfx('bossHit');
  }
  b.hp -= amount * mult;
  b.flash = 0.06;
  if (b.hp <= 0) {
    b.hp = 0;
    b.state = 'dying';
    b.stateT = 0;
    b.atk = -1;
    g.beams.length = 0;
    g.emit({ type: 'flash', r: 1, g: 1, b: 1, a: 0.6 });
    g.emit({ type: 'shake', amount: 8 });
    g.sfx('bossDie');
  }
  return mult >= 1 ? 20 : 10;
}

/** Every part a laser can hit right now. */
export function hittableParts(b: Boss): BossPart[] {
  return b.parts.filter((p) => p.alive && p.solid);
}
