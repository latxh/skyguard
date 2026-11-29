/**
 * Skyguard's rules: the ship, its lasers, the humans on the ground, and the aliens that drop out of
 * the sky to carry them off. Pure simulation — no rendering, no DOM — so it can be unit tested.
 */
import { CEILING_Y, DROP_OFF_Y, GROUND_Y, SHIP_MIN_Y, WORLD_W, clamp, deltaX, ease, wrapX } from './world';
import { RULES, type Difficulty, type DifficultyRules } from './difficulty';
import {
  BOSS_DIE_T,
  BOSS_SCORE,
  damageBoss,
  hittableParts,
  spawnBoss,
  updateBoss,
  type Boss,
} from './bosses';
import {
  isBossWave,
  isFirstWaveOfSection,
  loopOf,
  sectionIndex,
  sectionOf,
  sectorNumber,
  type BossKind,
} from './sections';

export type Phase = 'title' | 'play' | 'waveEnd' | 'dead' | 'over';

export interface Input {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
  /** Pressed this frame. */
  bomb: boolean;
  hyper: boolean;
  start: boolean;
  /** Title screen: −1 / +1 to step the difficulty. */
  menu: number;
}

export const NO_INPUT: Input = {
  up: false,
  down: false,
  left: false,
  right: false,
  fire: false,
  bomb: false,
  hyper: false,
  start: false,
  menu: 0,
};

export type SfxName =
  | 'laser'
  | 'explode'
  | 'boom'
  | 'grab'
  | 'scream'
  | 'catch'
  | 'rescue'
  | 'land'
  | 'splat'
  | 'mutate'
  | 'spawn'
  | 'bomb'
  | 'hyper'
  | 'die'
  | 'wave'
  | 'extra'
  | 'planet'
  | 'enemyShot'
  | 'mine'
  | 'alarm'
  | 'bossHit'
  | 'clank'
  | 'bossDie'
  | 'bossShot'
  | 'beamCharge'
  | 'beam'
  | 'stomp'
  | 'flame'
  | 'roar'
  | 'sector';

export type EnemyKind = 'lander' | 'mutant' | 'bomber' | 'baiter';

export type GameEvent =
  | {
      type: 'explode';
      x: number;
      y: number;
      kind: EnemyKind | 'ship' | 'human' | 'boss';
      big?: boolean;
      boss?: BossKind;
    }
  /** A laser hit a boss: sparks (armour: a glancing ping). */
  | { type: 'spark'; x: number; y: number; armour: boolean }
  /** Something hit the ground hard (mortars, the worm breaking the surface). */
  | { type: 'splash'; x: number; y: number; style: BulletStyle; big?: boolean }
  /** Jumped to a new planet. */
  | { type: 'section'; index: number }
  | { type: 'sfx'; name: SfxName }
  | { type: 'popup'; x: number; y: number; text: string }
  | { type: 'flash'; r: number; g: number; b: number; a: number }
  | { type: 'shake'; amount: number }
  | { type: 'spawn'; x: number; y: number }
  | { type: 'planet' };

export interface Ship {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  /** Visual facing, eases −1…1 (the ship swings round when it reverses). */
  turn: number;
  alive: boolean;
  invuln: number;
  fireCd: number;
  carrying: Human | null;
  thrusting: boolean;
}

export interface Laser {
  x0: number;
  y: number;
  dir: 1 | -1;
  head: number;
  tail: number;
  t: number;
  done: boolean;
}

export type HumanState = 'walk' | 'grabbed' | 'lifted' | 'falling' | 'carried' | 'dead';

export interface Human {
  id: number;
  x: number;
  y: number;
  vy: number;
  dir: 1 | -1;
  state: HumanState;
  turnT: number;
  variant: number;
  fallFrom: number;
  /** Lander that is hunting or holding this human. */
  claim: Enemy | null;
  /** Seconds since death (the renderer fades the body). */
  deadT: number;
}

export type EnemyState = 'drop' | 'roam' | 'hunt' | 'grab' | 'lift' | 'chase';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  state: EnemyState;
  r: number;
  cruiseY: number;
  dir: 1 | -1;
  fireT: number;
  mineT: number;
  /** Seconds a fresh lander cruises before it starts hunting. */
  huntT: number;
  target: Human | null;
  seed: number;
  dead: boolean;
}

export type BulletStyle = 'orb' | 'sand' | 'ice' | 'fire' | 'spore' | 'mortar' | 'wave';

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  /** Hit radius. */
  r: number;
  /** Gravity (lobbed shots arc down). */
  g: number;
  /** Seconds before it fizzles. */
  life: number;
  style: BulletStyle;
}

/** A boss's beam across the sky: a warning line for `warn` seconds, then deadly for `on`. */
export interface Beam {
  x: number;
  y: number;
  /** Half its length and half its thickness. */
  half: number;
  hh: number;
  warn: number;
  on: number;
  t: number;
  style: 'ice';
}

export interface Mine {
  x: number;
  y: number;
  t: number;
}

export const SCORE: Record<EnemyKind, number> = { lander: 150, mutant: 150, bomber: 250, baiter: 200 };
const RADIUS: Record<EnemyKind, number> = { lander: 6.5, mutant: 6, bomber: 5.5, baiter: 7 };

const SHIP_ACCEL = 420;
const SHIP_MAX_V = 270;
const SHIP_DRAG = 1.4;
const SHIP_CLIMB = 110;
const LASER_SPEED = 820;
const LASER_RANGE = 330;
const LASER_COOLDOWN = 0.1;
const HUMAN_WALK = 4;
const FALL_G = 40;
const FALL_MAX = 58;
const LIFT_HUMAN_GAP = 11;
const BULLET_SPEED = 85;
export const HUMANS_PER_PLANET = 10;
const BONUS_EVERY = 10000;
const RESPAWN_TIME = 2.4;
const WAVE_END_TIME = 3.6;

export class Game {
  phase: Phase = 'title';
  wave = 0;
  score = 0;
  lives = 3;
  bombs = 3;
  difficulty: Difficulty = 'medium';
  /** Best score per difficulty. */
  hiscores: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  time = 0;
  waveTime = 0;
  camX = 0;
  /**
   * The "screen" the rules use (smart bombs, who may shoot, where enemies spawn): half its width,
   * and how far ahead of the ship its centre leads as a fraction of that. Set by the camera.
   */
  viewHalf = 140;
  leadFrac = 0.42;
  planetDestroyed = false;
  /** `?debug` cheat: nothing can hit the ship. */
  god = false;
  ship: Ship;
  lasers: Laser[] = [];
  humans: Human[] = [];
  enemies: Enemy[] = [];
  bullets: Bullet[] = [];
  mines: Mine[] = [];
  beams: Beam[] = [];
  /** The boss of this planet, during its fight. */
  boss: Boss | null = null;
  events: GameEvent[] = [];
  /** Centre-screen banner. */
  message = '';
  subMessage = '';
  messageT = 0;
  /** Landers still to arrive this wave. */
  toSpawn = 0;
  private spawnT = 0;
  private baiterT = 0;
  private phaseT = 0;
  private nextBonus = BONUS_EVERY;
  private ids = 1;
  private lastBonus = 0;

  constructor(private readonly rand: () => number = Math.random) {
    this.ship = this.newShip(WORLD_W / 2);
    this.startAttract();
  }

  private newShip(x: number): Ship {
    return {
      x,
      y: 64,
      vx: 0,
      vy: 0,
      facing: 1,
      turn: 1,
      alive: true,
      invuln: 0,
      fireCd: 0,
      carrying: null,
      thrusting: false,
    };
  }

  /** A random number from the game's generator (bosses use it too). */
  random(): number {
    return this.rand();
  }

  /** Which planet we're on (0-based). */
  get section(): number {
    return sectionIndex(Math.max(1, this.wave));
  }

  /** The current difficulty's knobs. */
  get D(): DifficultyRules {
    return RULES[this.difficulty];
  }

  get hiscore(): number {
    return this.hiscores[this.difficulty];
  }

  set hiscore(v: number) {
    this.hiscores[this.difficulty] = v;
  }

  /** Pick a difficulty on the title screen. */
  setDifficulty(d: Difficulty): void {
    if (this.phase !== 'title' || d === this.difficulty) return;
    this.difficulty = d;
    this.sfx('catch');
  }

  // ---------------------------------------------------------------- lifecycle

  /** Title screen: the planet ticks along with a few landers and no ship. */
  startAttract(): void {
    this.phase = 'title';
    this.ship.alive = false;
    this.enemies = [];
    this.bullets = [];
    this.mines = [];
    this.lasers = [];
    this.beams = [];
    this.boss = null;
    this.wave = 0;
    this.planetDestroyed = false;
    this.spawnHumans();
    for (let i = 0; i < 6; i++) this.addEnemy('lander', this.rand() * WORLD_W, 70 + this.rand() * 30, 'roam');
  }

  newGame(): void {
    this.score = 0;
    this.lives = this.D.lives;
    this.bombs = this.D.bombs;
    this.wave = 0;
    this.nextBonus = BONUS_EVERY;
    this.planetDestroyed = false;
    this.boss = null;
    this.spawnHumans();
    this.ship = this.newShip(this.camX);
    this.nextWave();
  }

  /** Jump straight to a wave (debugging and tests). */
  warp(wave: number): void {
    if (this.phase === 'title') this.newGame();
    this.wave = Math.max(0, wave - 1);
    this.planetDestroyed = false;
    this.spawnHumans();
    this.ship.carrying = null;
    this.nextWave();
  }

  private spawnHumans(): void {
    this.humans = [];
    for (let i = 0; i < HUMANS_PER_PLANET; i++) {
      this.humans.push({
        id: this.ids++,
        x: ((i + this.rand() * 0.6) / HUMANS_PER_PLANET) * WORLD_W,
        y: GROUND_Y,
        vy: 0,
        dir: this.rand() < 0.5 ? 1 : -1,
        state: 'walk',
        turnT: 2 + this.rand() * 6,
        variant: i,
        fallFrom: 0,
        claim: null,
        deadT: 0,
      });
    }
  }

  nextWave(): void {
    this.wave++;
    this.waveTime = 0;
    this.enemies = [];
    this.bullets = [];
    this.mines = [];
    this.lasers = [];
    this.beams = [];
    this.boss = null;
    const section = sectionOf(this.wave);
    const arrived = isFirstWaveOfSection(this.wave) && this.wave > 1;
    if (arrived) {
      // A new planet, with a fresh set of people to look after.
      this.planetDestroyed = false;
      this.spawnHumans();
      this.emit({ type: 'section', index: sectionIndex(this.wave) });
      this.emit({ type: 'planet' });
      this.emit({ type: 'flash', r: 1, g: 1, b: 1, a: 1 });
      this.sfx('sector');
    }
    this.ship.alive = true;
    this.ship.invuln = 1.5;
    this.phase = 'play';
    if (isBossWave(this.wave)) {
      // Boss fight: no lander drops, no baiters, just the boss (and whatever it brings).
      this.toSpawn = 0;
      this.baiterT = Infinity;
      this.boss = spawnBoss(this, section.boss);
      this.banner('WARNING', `${section.bossName} APPROACHES`, 3.2);
      this.subBanner = section.bossHint;
      this.sfx('alarm');
      return;
    }
    this.subBanner = '';
    const loop = loopOf(this.wave);
    this.toSpawn = Math.max(
      4,
      Math.round(Math.min(30 + loop * 6, 10 + (this.wave - 1) * 3) * this.D.landers),
    );
    this.spawnT = 1.2;
    this.baiterT = this.D.baiter;
    const bombers = Math.min(this.wave - 1, 4 + loop);
    for (let i = 0; i < bombers; i++) {
      const x = wrapX(this.ship.x + WORLD_W * (0.25 + (0.5 * i) / Math.max(1, bombers)));
      this.addEnemy('bomber', x, 80 + this.rand() * 30, 'roam');
    }
    if (arrived || this.wave === 1) {
      this.banner(`SECTOR ${sectorNumber(this.wave)}`, section.name, 3);
      this.subBanner = `WAVE ${this.wave}  PROTECT THE HUMANS`;
    } else {
      this.banner(`WAVE ${this.wave}`, this.planetDestroyed ? 'NO HUMANS LEFT' : 'PROTECT THE HUMANS', 2.4);
    }
    this.sfx('wave');
  }

  /** Optional third line under the banner (boss hints). */
  subBanner = '';

  private banner(text: string, sub: string, t: number): void {
    this.message = text;
    this.subMessage = sub;
    this.messageT = t;
    this.subBanner = '';
  }

  // ---------------------------------------------------------------- helpers

  emit(e: GameEvent): void {
    this.events.push(e);
  }

  sfx(name: SfxName): void {
    this.emit({ type: 'sfx', name });
  }

  addScore(n: number, x?: number, y?: number): void {
    this.score += n;
    if (x !== undefined && y !== undefined) this.emit({ type: 'popup', x, y, text: String(n) });
    while (this.score >= this.nextBonus) {
      this.nextBonus += BONUS_EVERY;
      this.lives++;
      this.bombs++;
      this.sfx('extra');
      this.banner('BONUS SHIP', '+1 SHIP  +1 SMART BOMB', 1.8);
    }
  }

  addEnemy(kind: EnemyKind, x: number, y: number, state: EnemyState): Enemy {
    const e: Enemy = {
      id: this.ids++,
      kind,
      x: wrapX(x),
      y,
      vx: 0,
      vy: 0,
      t: 0,
      state,
      r: RADIUS[kind],
      cruiseY: 55 + this.rand() * 50,
      dir: this.rand() < 0.5 ? 1 : -1,
      fireT: (1.5 + this.rand() * 2.5) / this.D.fire,
      mineT: 1 + this.rand(),
      huntT: (3 + this.rand() * 7) * Math.max(0.3, 1 - (this.wave - 1) * 0.12) * this.D.hunt,
      target: null,
      seed: this.rand() * 100,
      dead: false,
    };
    this.enemies.push(e);
    return e;
  }

  /** Living humans (anything not dead). */
  get humansAlive(): number {
    return this.humans.filter((h) => h.state !== 'dead').length;
  }

  private onScreen(x: number, margin = 0): boolean {
    return Math.abs(deltaX(this.camX, x)) < this.viewHalf + margin;
  }

  // ---------------------------------------------------------------- main update

  update(dt: number, input: Input): void {
    dt = Math.min(dt, 1 / 30);
    this.time += dt;
    this.phaseT += dt;
    if (this.messageT > 0) this.messageT -= dt;

    switch (this.phase) {
      case 'title':
        this.camX = wrapX(this.camX + 34 * dt);
        if (input.menu) {
          const order: Difficulty[] = ['easy', 'medium', 'hard'];
          const i = Math.max(0, Math.min(2, order.indexOf(this.difficulty) + input.menu));
          this.setDifficulty(order[i]);
        }
        if (input.start) this.newGame();
        break;
      case 'play':
        this.waveTime += dt;
        this.updateShip(dt, input);
        this.updateSpawns(dt);
        break;
      case 'dead':
        if (this.phaseT > RESPAWN_TIME) this.respawn();
        break;
      case 'waveEnd':
        this.updateShip(dt, { ...input, fire: false, bomb: false, hyper: false });
        if (this.phaseT > WAVE_END_TIME) this.nextWave();
        break;
      case 'over':
        if (input.start && this.phaseT > 1) this.startAttract();
        break;
    }

    this.updateLasers(dt);
    this.updateEnemies(dt);
    this.updateHumans(dt);
    this.updateBullets(dt);
    this.updateBossFight(dt);
    if (this.phase === 'play') {
      this.collideShip();
      this.checkPlanet();
      this.checkWaveClear();
    }
    this.updateCamera(dt);
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title' || this.phase === 'over' || !this.ship.alive) return;
    const lead = this.viewHalf * this.leadFrac;
    const target = wrapX(this.ship.x + this.ship.turn * lead);
    this.camX = wrapX(this.camX + deltaX(this.camX, target) * ease(3.2, dt));
  }

  private updateShip(dt: number, input: Input): void {
    const s = this.ship;
    if (!s.alive) return;
    s.invuln = Math.max(0, s.invuln - dt);
    s.fireCd -= dt;
    const thrust = input.left === input.right ? 0 : input.left ? -1 : 1;
    s.thrusting = thrust !== 0;
    if (thrust) {
      s.facing = thrust as 1 | -1;
      s.vx += thrust * SHIP_ACCEL * dt;
    } else {
      s.vx *= Math.exp(-SHIP_DRAG * dt);
    }
    s.vx = clamp(s.vx, -SHIP_MAX_V, SHIP_MAX_V);
    const climb = (input.up ? 1 : 0) - (input.down ? 1 : 0);
    s.vy += (climb * SHIP_CLIMB - s.vy) * ease(14, dt);
    s.y = clamp(s.y + s.vy * dt, SHIP_MIN_Y, CEILING_Y - 4);
    s.x = wrapX(s.x + s.vx * dt);
    s.turn += (s.facing - s.turn) * ease(9, dt);

    if (input.fire && s.fireCd <= 0 && this.lasers.length < 6) {
      s.fireCd = LASER_COOLDOWN;
      this.lasers.push({
        x0: wrapX(s.x + s.facing * 10),
        y: s.y - 0.5,
        dir: s.facing,
        head: 0,
        tail: 0,
        t: 0,
        done: false,
      });
      this.sfx('laser');
    }
    if (input.bomb && this.bombs > 0) this.smartBomb();
    if (input.hyper) this.hyperspace();

    // Carried human: set down once low enough.
    const h = s.carrying;
    if (h) {
      h.x = s.x;
      h.y = s.y - 8;
      if (s.y <= DROP_OFF_Y) {
        h.state = 'walk';
        h.y = GROUND_Y;
        s.carrying = null;
        this.addScore(500, h.x, 12);
        this.sfx('rescue');
      }
    }
  }

  smartBomb(): void {
    this.bombs--;
    for (const e of this.enemies) if (!e.dead && this.onScreen(e.x, 12)) this.killEnemy(e, false);
    const b = this.boss;
    if (b && b.state === 'fight' && this.onScreen(b.x, 40)) {
      // Bosses shrug off most of it, but it still hurts (and breaks a shard or two).
      for (const p of b.parts) if (p.hp > 0 && p.alive && this.onScreen(p.x, 12)) damageBoss(this, b, p, 3);
      if (b.state === 'fight') damageBoss(this, b, b.parts[0], b.maxHp * 0.06, true);
    }
    this.beams = [];
    this.bullets = [];
    this.mines = this.mines.filter((m) => !this.onScreen(m.x, 12));
    this.emit({ type: 'flash', r: 1, g: 1, b: 1, a: 0.9 });
    this.emit({ type: 'shake', amount: 6 });
    this.sfx('bomb');
  }

  private hyperspace(): void {
    const s = this.ship;
    s.x = wrapX(s.x + WORLD_W * (0.25 + this.rand() * 0.5));
    s.y = 40 + this.rand() * 60;
    s.vx = 0;
    s.invuln = 1;
    this.camX = wrapX(s.x + s.facing * this.viewHalf * this.leadFrac);
    if (s.carrying) this.drop(s.carrying);
    s.carrying = null;
    this.emit({ type: 'flash', r: 0.5, g: 0.9, b: 1, a: 0.6 });
    this.sfx('hyper');
  }

  private updateSpawns(dt: number): void {
    if (this.toSpawn > 0) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const batch = Math.min(5, this.toSpawn);
        this.toSpawn -= batch;
        this.spawnT = this.D.spawnGap;
        for (let i = 0; i < batch; i++) {
          // Drop in away from the ship, but not so far you never meet them.
          const off = (this.viewHalf + 30 + this.rand() * 700) * (this.rand() < 0.5 ? -1 : 1);
          const kind: EnemyKind = this.planetDestroyed ? 'mutant' : 'lander';
          const e = this.addEnemy(kind, this.ship.x + off, CEILING_Y + 30 + this.rand() * 40, 'drop');
          this.emit({ type: 'spawn', x: e.x, y: CEILING_Y });
        }
        this.sfx('spawn');
      }
    }
    // Baiters hurry you along if a wave drags on.
    this.baiterT -= dt;
    if (this.baiterT <= 0 && this.enemies.length) {
      this.baiterT = Math.max(10, this.D.baiter * 0.3);
      const side = this.rand() < 0.5 ? -1 : 1;
      this.addEnemy('baiter', this.ship.x + side * (this.viewHalf + 50), 40 + this.rand() * 60, 'chase');
    }
  }

  // ---------------------------------------------------------------- lasers

  private updateLasers(dt: number): void {
    for (const l of this.lasers) {
      // A beam that finished last frame has been drawn once; now it goes.
      if (l.done) {
        l.t = -1;
        continue;
      }
      l.t += dt;
      l.head = Math.min(LASER_RANGE, l.head + LASER_SPEED * dt);
      if (l.t > 0.05) l.tail += LASER_SPEED * 0.75 * dt;
      // First enemy along the beam.
      let best: Enemy | null = null;
      let bestD = Infinity;
      for (const e of this.enemies) {
        if (e.dead || (e.state === 'drop' && e.y > CEILING_Y)) continue;
        if (Math.abs(e.y - l.y) > e.r + 1.5) continue;
        const d = deltaX(l.x0, e.x) * l.dir;
        if (d >= l.tail - e.r && d <= l.head + e.r && d < bestD) {
          best = e;
          bestD = d;
        }
      }
      // A boss part nearer along the beam soaks the shot instead.
      const b = this.boss;
      let bestPart = null;
      if (b && b.state !== 'dying') {
        for (const p of hittableParts(b)) {
          if (Math.abs(p.y - l.y) > p.ry + 0.8) continue;
          const d = deltaX(l.x0, p.x) * l.dir;
          if (d >= l.tail - p.rx && d <= l.head + p.rx && d - p.rx < bestD) {
            bestPart = p;
            bestD = Math.max(0, d - p.rx);
            best = null;
          }
        }
      }
      if (b && bestPart) {
        l.head = Math.max(l.tail, bestD);
        l.done = true;
        const pts = damageBoss(this, b, bestPart, 1);
        if (pts) this.addScore(pts);
      } else if (best) {
        l.head = Math.max(l.tail, bestD);
        l.done = true;
        this.killEnemy(best, true);
      }
      if (l.tail >= l.head || l.t > 0.7) l.done = true;
    }
    this.lasers = this.lasers.filter((l) => l.t >= 0);
  }

  killEnemy(e: Enemy, scored: boolean): void {
    if (e.dead) return;
    e.dead = true;
    if (scored || this.phase === 'play') this.addScore(SCORE[e.kind]);
    this.emit({ type: 'explode', x: e.x, y: e.y, kind: e.kind });
    this.emit({ type: 'shake', amount: 1.5 });
    this.sfx('explode');
    // Let go of whoever it was after.
    const h = e.target;
    if (h && h.claim === e) {
      h.claim = null;
      if (h.state === 'grabbed') {
        if (h.y <= GROUND_Y + 2) {
          h.state = 'walk';
          h.y = GROUND_Y;
        } else this.drop(h);
      } else if (h.state === 'lifted') this.drop(h);
    }
    e.target = null;
  }

  private drop(h: Human): void {
    h.state = 'falling';
    h.vy = 0;
    h.fallFrom = h.y;
    h.claim = null;
    this.sfx('scream');
  }

  // ---------------------------------------------------------------- enemies

  private updateEnemies(dt: number): void {
    const s = this.ship;
    const shipThere = s.alive && (this.phase === 'play' || this.phase === 'waveEnd');
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.t += dt;
      switch (e.kind) {
        case 'lander':
          this.updateLander(e, dt);
          break;
        case 'mutant':
        case 'baiter':
          this.updateChaser(e, dt, shipThere);
          break;
        case 'bomber':
          this.updateBomber(e, dt);
          break;
      }
      e.x = wrapX(e.x + e.vx * dt);
      e.y = clamp(e.y + e.vy * dt, 4, CEILING_Y + 80);
      // Shooting.
      if (
        shipThere &&
        this.phase === 'play' &&
        e.state !== 'drop' &&
        e.kind !== 'bomber' &&
        this.onScreen(e.x, 10)
      ) {
        e.fireT -= dt;
        if (e.fireT <= 0) {
          const rate = e.kind === 'lander' ? 1 : e.kind === 'mutant' ? 1.8 : 2.4;
          e.fireT = (1.6 + this.rand() * 2.4) / (rate * (1 + this.wave * 0.08) * this.D.fire);
          this.fireAt(e);
        }
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
  }

  private fireAt(e: Enemy): void {
    const s = this.ship;
    const dx = deltaX(e.x, s.x) + s.vx * this.D.lead;
    const dy = s.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const sp = BULLET_SPEED * (1 + this.wave * 0.04) * this.D.bullet;
    this.bullets.push({
      x: e.x,
      y: e.y,
      vx: (dx / d) * sp,
      vy: (dy / d) * sp,
      t: 0,
      r: 1.2,
      g: 0,
      life: 3.2,
      style: 'orb',
    });
    this.sfx('enemyShot');
  }

  private updateLander(e: Enemy, dt: number): void {
    if (this.planetDestroyed && e.state !== 'drop') {
      this.mutate(e);
      return;
    }
    const speed = (22 + this.wave * 1.5) * this.D.speed;
    switch (e.state) {
      case 'drop': {
        // Falling out of the sky.
        e.vx = 0;
        e.vy = -75;
        if (e.y <= e.cruiseY) {
          e.state = 'roam';
          e.vy = 0;
        }
        break;
      }
      case 'roam': {
        e.vx += (e.dir * speed - e.vx) * ease(2, dt);
        const ty = e.cruiseY + Math.sin(e.t * 1.3 + e.seed) * 7;
        e.vy = (ty - e.y) * 2;
        e.huntT -= dt;
        if (e.huntT <= 0 && Math.floor(e.t * 2) !== Math.floor((e.t - dt) * 2)) this.findPrey(e);
        break;
      }
      case 'hunt': {
        const h = e.target;
        if (!h || h.state !== 'walk' || h.claim !== e) {
          this.release(e);
          break;
        }
        const dx = deltaX(e.x, h.x);
        e.vx = clamp(dx * 3, -speed * 2, speed * 2);
        if (Math.abs(dx) < 5) {
          const ty = h.y + LIFT_HUMAN_GAP;
          e.vy = clamp((ty - e.y) * 3, -38, 38);
          if (Math.abs(e.y - ty) < 1.2) {
            e.state = 'grab';
            e.t = 0;
            e.vx = 0;
            e.vy = 0;
            h.state = 'grabbed';
            this.sfx('grab');
          }
        } else {
          e.vy = (e.cruiseY * 0.6 - e.y) * 0.8;
        }
        break;
      }
      case 'grab': {
        const h = e.target!;
        e.vx = 0;
        e.vy = 0;
        h.x = e.x;
        h.y = Math.min(e.y - LIFT_HUMAN_GAP, h.y + dt * 3);
        if (e.t > 0.9) {
          e.state = 'lift';
          h.state = 'lifted';
          this.sfx('scream');
        }
        break;
      }
      case 'lift': {
        const h = e.target!;
        e.vx = Math.sin(e.t * 2 + e.seed) * 4;
        e.vy = (10 + this.wave * 0.6) * this.D.lift;
        h.x = e.x;
        h.y = e.y - LIFT_HUMAN_GAP;
        if (e.y >= CEILING_Y) {
          h.state = 'dead';
          h.claim = null;
          h.deadT = 0;
          this.emit({ type: 'explode', x: h.x, y: h.y, kind: 'human' });
          this.mutate(e);
          this.sfx('mutate');
        }
        break;
      }
      default:
        break;
    }
  }

  private findPrey(e: Enemy): void {
    let best: Human | null = null;
    let bestD = 320;
    for (const h of this.humans) {
      if (h.state !== 'walk' || h.claim) continue;
      const d = Math.abs(deltaX(e.x, h.x));
      if (d < bestD) {
        best = h;
        bestD = d;
      }
    }
    if (best) {
      best.claim = e;
      e.target = best;
      e.state = 'hunt';
    }
  }

  private release(e: Enemy): void {
    if (e.target && e.target.claim === e) e.target.claim = null;
    e.target = null;
    e.state = 'roam';
  }

  private mutate(e: Enemy): void {
    if (e.target && e.target.claim === e) e.target.claim = null;
    e.target = null;
    e.kind = 'mutant';
    e.r = RADIUS.mutant;
    e.state = 'chase';
    e.fireT = 1 + this.rand();
  }

  private updateChaser(e: Enemy, dt: number, shipThere: boolean): void {
    const s = this.ship;
    if (e.state === 'drop') {
      e.vy = -90;
      if (e.y <= e.cruiseY) e.state = 'chase';
      return;
    }
    const fast = e.kind === 'baiter';
    const max = ((fast ? 160 : 105) + this.wave * 4) * this.D.speed;
    if (shipThere) {
      const dx = deltaX(e.x, s.x);
      const want = clamp(dx * (fast ? 3 : 1.6), -max, max);
      e.vx += (want - e.vx) * ease(fast ? 3 : 2.2, dt) + (this.rand() - 0.5) * (fast ? 60 : 420) * dt;
      const ty = s.y + Math.sin(e.t * (fast ? 3 : 7) + e.seed) * (fast ? 10 : 16);
      e.vy += ((ty - e.y) * 2.2 - e.vy) * ease(4, dt);
    } else {
      e.vx += (e.dir * 40 - e.vx) * ease(1, dt);
      e.vy = (e.cruiseY - e.y) * 1.2;
    }
  }

  private updateBomber(e: Enemy, dt: number): void {
    e.vx = e.dir * 22;
    e.vy = (e.cruiseY + Math.sin(e.t * 0.8 + e.seed) * 18 - e.y) * 1.5;
    e.mineT -= dt;
    if (e.mineT <= 0) {
      e.mineT = (1.6 + this.rand() * 0.8) / this.D.mines;
      if (Math.abs(deltaX(e.x, this.ship.x)) < 600 && this.mines.length < 40) {
        this.mines.push({ x: e.x, y: e.y, t: 0 });
      }
    }
  }

  // ---------------------------------------------------------------- humans

  private updateHumans(dt: number): void {
    const s = this.ship;
    for (const h of this.humans) {
      switch (h.state) {
        case 'walk':
          h.turnT -= dt;
          if (h.turnT <= 0) {
            h.dir = h.dir === 1 ? -1 : 1;
            h.turnT = 3 + this.rand() * 7;
          }
          h.x = wrapX(h.x + h.dir * HUMAN_WALK * dt);
          h.y = GROUND_Y;
          break;
        case 'falling': {
          h.vy = Math.max(-FALL_MAX * this.D.fall, h.vy - FALL_G * this.D.fall * dt);
          h.y += h.vy * dt;
          if (s.alive && this.phase === 'play' && !s.carrying) {
            const reach = this.D.catch;
            if (Math.abs(deltaX(s.x, h.x)) < reach && Math.abs(s.y - 7 - h.y) < reach - 1) {
              h.state = 'carried';
              s.carrying = h;
              this.addScore(500, h.x, h.y + 6);
              this.sfx('catch');
              break;
            }
          }
          if (h.y <= GROUND_Y) {
            h.y = GROUND_Y;
            if (h.fallFrom - GROUND_Y > this.D.safeFall) {
              h.state = 'dead';
              h.deadT = 0;
              this.emit({ type: 'explode', x: h.x, y: h.y + 2, kind: 'human' });
              this.sfx('splat');
            } else {
              h.state = 'walk';
              this.addScore(250, h.x, 10);
              this.sfx('land');
            }
          }
          break;
        }
        case 'dead':
          h.deadT += dt;
          break;
        default:
          break;
      }
    }
  }

  // ---------------------------------------------------------------- bullets, mines, collisions

  private updateBullets(dt: number): void {
    for (const b of this.bullets) {
      b.t += dt;
      b.vy -= b.g * dt;
      b.x = wrapX(b.x + b.vx * dt);
      b.y += b.vy * dt;
      // Lobbed shots burst on the ground.
      if (b.y <= 0 && b.g > 0 && b.t < b.life) {
        b.t = b.life;
        if (this.onScreen(b.x, 40)) this.emit({ type: 'splash', x: b.x, y: 0, style: b.style });
      }
    }
    this.bullets = this.bullets.filter((b) => b.t < b.life && b.y > 0 && b.y < CEILING_Y + 40);
    for (const m of this.beams) m.t += dt;
    this.beams = this.beams.filter((m) => m.t < m.warn + m.on);
    for (const m of this.mines) m.t += dt;
    this.mines = this.mines.filter((m) => m.t < 8);
  }

  private collideShip(): void {
    const s = this.ship;
    if (!s.alive || s.invuln > 0 || this.god) return;
    const hit = (x: number, y: number, rx: number, ry: number) =>
      Math.abs(deltaX(s.x, x)) < (8 + rx) * this.D.hitbox && Math.abs(s.y - y) < (2.5 + ry) * this.D.hitbox;
    for (const e of this.enemies) {
      if (e.dead || (e.state === 'drop' && e.y > CEILING_Y)) continue;
      if (hit(e.x, e.y, e.r * 0.7, e.r * 0.7)) {
        this.killEnemy(e, true);
        this.killShip();
        return;
      }
    }
    for (const b of this.bullets) if (hit(b.x, b.y, b.r, b.r)) return this.killShip();
    for (const m of this.mines) if (m.t > 0.4 && hit(m.x, m.y, 1.6, 1.6)) return this.killShip();
    for (const m of this.beams) {
      if (
        m.t >= m.warn &&
        Math.abs(deltaX(m.x, s.x)) < m.half &&
        Math.abs(s.y - m.y) < m.hh + 2 * this.D.hitbox
      )
        return this.killShip();
    }
    const b = this.boss;
    if (b && b.state !== 'dying') {
      for (const p of b.parts) {
        if (p.alive && p.solid && p.lethal && hit(p.x, p.y, p.rx * 0.8, p.ry * 0.8)) return this.killShip();
      }
    }
  }

  killShip(): void {
    if (this.god) return;
    const s = this.ship;
    if (!s.alive) return;
    s.alive = false;
    this.emit({ type: 'explode', x: s.x, y: s.y, kind: 'ship', big: true });
    this.emit({ type: 'flash', r: 1, g: 0.5, b: 0.3, a: 0.7 });
    this.emit({ type: 'shake', amount: 7 });
    this.sfx('die');
    if (s.carrying) this.drop(s.carrying);
    s.carrying = null;
    this.bullets = [];
    this.lives--;
    this.phase = 'dead';
    this.phaseT = 0;
  }

  private respawn(): void {
    if (this.lives <= 0) {
      this.phase = 'over';
      this.phaseT = 0;
      this.hiscore = Math.max(this.hiscore, this.score);
      this.banner('GAME OVER', `SCORE ${this.score}`, Infinity);
      return;
    }
    const s = this.ship;
    s.alive = true;
    s.invuln = this.D.invuln;
    s.y = 64;
    s.vx = 0;
    s.vy = 0;
    // Clear the immediate area so you don't respawn into a mutant.
    this.mines = this.mines.filter((m) => !this.onScreen(m.x));
    for (const e of this.enemies) {
      if (Math.abs(deltaX(s.x, e.x)) < 60) e.x = wrapX(e.x + (deltaX(s.x, e.x) < 0 ? -90 : 90));
    }
    // And don't respawn inside the boss.
    const b = this.boss;
    if (b && b.kind !== 'sandworm' && Math.abs(deltaX(s.x, b.x)) < 80) {
      s.x = wrapX(b.x + (deltaX(b.x, s.x) < 0 ? -130 : 130));
      this.camX = wrapX(s.x + s.facing * this.viewHalf * this.leadFrac);
    }
    this.beams = [];
    this.phase = 'play';
    this.phaseT = 0;
  }

  private checkPlanet(): void {
    if (this.planetDestroyed || this.humansAlive > 0) return;
    this.planetDestroyed = true;
    for (const e of this.enemies) if (e.kind === 'lander') this.mutate(e);
    this.emit({ type: 'planet' });
    this.emit({ type: 'flash', r: 1, g: 0.3, b: 0.2, a: 1 });
    this.emit({ type: 'shake', amount: 14 });
    this.sfx('planet');
    this.banner('PLANET LOST', 'EVERY LANDER IS A MUTANT NOW', 3);
  }

  private updateBossFight(dt: number): void {
    const b = this.boss;
    if (!b || this.phase === 'title' || this.phase === 'over') return;
    updateBoss(this, b, dt);
    if (b.state === 'dying' && b.stateT > BOSS_DIE_T) {
      // The final blast takes everything it brought with it.
      this.emit({
        type: 'explode',
        x: b.x,
        y: b.y + (b.kind === 'walker' ? 40 : 0),
        kind: 'boss',
        boss: b.kind,
        big: true,
      });
      this.emit({ type: 'flash', r: 1, g: 0.95, b: 0.8, a: 1 });
      this.emit({ type: 'shake', amount: 16 });
      this.sfx('bossDie');
      for (const e of this.enemies) this.killEnemy(e, false);
      this.bullets = [];
      this.beams = [];
      const pts = BOSS_SCORE * (sectionIndex(this.wave) + 1) * (1 + loopOf(this.wave));
      this.addScore(pts, b.x, b.y + 12);
      this.boss = null;
      this.bossBeaten = b.name;
    }
  }

  /** Name of the boss just beaten (for the wave-clear banner). */
  private bossBeaten = '';

  private checkWaveClear(): void {
    if (this.boss) return;
    if (this.toSpawn > 0 || this.enemies.some((e) => e.kind !== 'baiter')) return;
    const alive = this.humans.filter((h) => h.state !== 'dead' && h.state !== 'falling').length;
    const bonus = alive * 100 * Math.min(this.wave, 5);
    this.lastBonus = bonus;
    if (bonus) this.addScore(bonus);
    // Carried humans are set down for free between waves.
    if (this.ship.carrying) {
      this.ship.carrying.state = 'walk';
      this.ship.carrying.y = GROUND_Y;
      this.ship.carrying = null;
    }
    this.enemies = [];
    this.bullets = [];
    this.phase = 'waveEnd';
    this.phaseT = 0;
    if (this.bossBeaten) {
      this.banner(
        `${this.bossBeaten} DESTROYED`,
        `${alive} HUMANS SAFE  BONUS ${bonus}`,
        WAVE_END_TIME + 1.4,
      );
      this.subBanner = `NEXT STOP  ${sectionOf(this.wave + 1).name}`;
      this.bossBeaten = '';
      this.phaseT = -1.4;
    } else {
      this.banner(`WAVE ${this.wave} CLEARED`, `${alive} HUMANS SAFE  BONUS ${bonus}`, WAVE_END_TIME);
    }
    this.sfx('wave');
  }

  /** Bonus awarded at the last wave end (for tests / HUD). */
  get waveBonus(): number {
    return this.lastBonus;
  }

  /** Drain the event queue (renderer + audio consume it once per frame). */
  takeEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
}
