/** Turns game state into a render Frame each tick, and owns the purely visual effects. */
import { hiveTentacle, type Boss } from '../game/bosses';
import type { BulletStyle, Enemy, Game, GameEvent } from '../game/Game';
import type { BossKind } from '../game/sections';
import { NZ, Terrain, TV, Z_BACK } from '../game/terrain';
import {
  BOSS_VOXEL,
  brainModel,
  eyeModel,
  mothershipModel,
  prismCoreModel,
  prismShardModel,
  tentacleModel,
  walkerBodyModel,
  walkerCannonModel,
  walkerFootModel,
  walkerLegModel,
  wormHeadModel,
  wormSegModel,
} from './bossModels';
import { CEILING_Y, clamp, deltaX, ease, wrapX } from '../game/world';
import { BoxList } from './gl';
import {
  baiterModel,
  bomberModel,
  humanModel,
  landerModel,
  mutantModel,
  PAL,
  PALETTE,
  logoModel,
  shipModel,
} from './models';
import { Particles } from './particles';
import {
  CURVE,
  EYE_BACK,
  EYE_UP,
  FOV_Y,
  type Cam,
  type Frame,
  type ModelDraw,
  type Renderer,
} from './Renderer';
import { buildChunk, CHUNKS } from './terrainMesh';
import { THEMES } from './themes';
import { voxelMesh } from './voxel';

const col = (i: number) => PALETTE[i].rgb;
const DEBRIS: Record<string, number[][]> = {
  lander: [col(PAL.green), col(PAL.greenDark), col(PAL.gold), col(PAL.cyanGlow)],
  mutant: [col(PAL.magenta), col(PAL.purple), col(PAL.eye)],
  bomber: [col(PAL.blue), col(PAL.blueDark), col(PAL.flame)],
  baiter: [col(PAL.green), col(PAL.greenDark), col(PAL.cyanGlow)],
  ship: [col(PAL.hull), col(PAL.steel), col(PAL.red), col(PAL.flame), col(PAL.gold)],
  human: [col(PAL.skin), col(PAL.shirtA), col(PAL.pants)],
};
const BOSS_DEBRIS: Record<BossKind, number[][]> = {
  mothership: [col(PAL.hull), col(PAL.hullMid), col(PAL.hullDark), col(PAL.cyanGlow), col(PAL.amberGlow)],
  sandworm: [col(PAL.wormSkin), col(PAL.wormPlate), col(PAL.wormBelly), col(PAL.tooth)],
  prism: [col(PAL.shard), col(PAL.iceGlow), col(PAL.prismCore), col(PAL.ice)],
  walker: [col(PAL.iron), col(PAL.ironDark), col(PAL.rust), col(PAL.lava), col(PAL.lavaHot)],
  hive: [col(PAL.brain), col(PAL.brainDark), col(PAL.tentacle), col(PAL.pinkGlow)],
};
const SPLASH: Partial<Record<BulletStyle, number[][]>> = {
  sand: [col(PAL.sand), col(PAL.sandDark), [0.95, 0.8, 0.55]],
  fire: [col(PAL.lava), col(PAL.lavaHot), col(PAL.obsidian)],
  mortar: [col(PAL.lava), col(PAL.lavaHot), col(PAL.obsidian), [0.3, 0.25, 0.25]],
};
/** Seconds each planet shows on the title screen before the next one. */
const TITLE_THEME_T = 9;

export interface Popup {
  x: number;
  y: number;
  text: string;
  t: number;
}

/** Voxel sizes per model. */
const SIZE = { ship: 1.15, enemy: 1.15, human: 0.78, logo: 1.05 };

export type CameraMode = 'side' | 'chase' | 'first';
export const CAMERA_MODES: CameraMode[] = ['side', 'chase', 'first'];

/** Side camera: the classic Defender view, looking at the play plane from the front. */
const SIDE_Y = 58;
/** Chase camera: sits behind the ship and a little to the sea side, looking down the lane. */
const CHASE = {
  back: 52,
  /** Sideways offset (towards +z) while behind the ship, and how far out it swings on a reverse. */
  side: 10,
  swing: 62,
  up: 13,
  ahead: 120,
  fovY: (60 * Math.PI) / 180,
  curve: 0.00022,
  /** Pulls back a little at speed (seconds of velocity). */
  speedPull: 0.035,
};
/** Cockpit camera: just ahead of the ship's centre, a little up, looking down the nose. */
const FIRST = {
  forward: 4,
  up: 2.5,
  look: 100,
  /** Look-target drop (a touch of down-angle so the ground ahead stays in view). */
  down: 6,
  /** Look-target rise per unit of climb rate. */
  pitch: 0.06,
  fovY: (66 * Math.PI) / 180,
};
/** The rules' "screen" in the chase and cockpit views: from just behind the ship to about laser range ahead. */
export const CHASE_VIEW_HALF = 190;
export const CHASE_LEAD_FRAC = 0.95;

/** Per-frame time spent building planets ahead of time (at least one step a frame). */
const PREBUILD_MS = 2;

export class View {
  readonly particles = new Particles();
  readonly popups: Popup[] = [];
  private boxes = new BoxList();
  private glows = new BoxList();
  private shadows = new BoxList();
  private shake = 0;
  private flash: [number, number, number, number] = [0, 0, 0, 0];
  private danger = 0;
  private trailT = 0;
  private camRef = 0;
  /** Which camera the player picked, and the live camera state easing towards it. */
  mode: CameraMode = 'side';
  private camTurn = 1;
  private followY = 60;
  /**
   * Sky scroll: camX unwrapped. camX wraps at WORLD_W, and the sky layers (stars, moon, gas
   * giant, sun, aurora, nebula) aren't periodic in WORLD_W, so feeding them camX made them
   * jump each lap. Only the side view's travel counts: the chase and cockpit cameras look
   * along x, where flying forward doesn't move a sky at infinity.
   */
  private skyX = 0;
  private skyCamX: number | null = null;
  /** The planet on show. */
  theme = -1;
  terrain!: Terrain;
  /**
   * Every planet's landscape, built a slice at a time in the background (heights, then one mesh
   * chunk per step, uploaded as it's made) so arriving on a new planet doesn't freeze the game.
   */
  private builds = new Map<number, { t: Terrain; next: number }>();
  private joints: { x: number; y: number }[] = [];

  constructor(private readonly r: Renderer) {
    const P = PALETTE;
    const V = BOSS_VOXEL;
    r.addMesh('mothership', voxelMesh(mothershipModel(), P, V.mothership));
    r.addMesh('wormHead', voxelMesh(wormHeadModel(), P, V.worm));
    r.addMesh('wormSeg', voxelMesh(wormSegModel(), P, V.worm));
    r.addMesh('wormTail', voxelMesh(wormSegModel(true), P, V.worm));
    r.addMesh('prismCore', voxelMesh(prismCoreModel(), P, V.prism));
    r.addMesh('prismShard', voxelMesh(prismShardModel(), P, V.prism));
    r.addMesh('walkerBody', voxelMesh(walkerBodyModel(), P, V.walker, false));
    r.addMesh('walkerThigh', voxelMesh(walkerLegModel(false), P, V.walker));
    r.addMesh('walkerShin', voxelMesh(walkerLegModel(true), P, V.walker));
    r.addMesh('walkerFoot', voxelMesh(walkerFootModel(), P, V.walker, false));
    r.addMesh('walkerCannon', voxelMesh(walkerCannonModel(), P, V.walker));
    r.addMesh('brain', voxelMesh(brainModel(), P, V.hive));
    r.addMesh('eye', voxelMesh(eyeModel(), P, V.hive));
    r.addMesh('tentacle', voxelMesh(tentacleModel(), P, V.hive));
    r.addMesh('ship', voxelMesh(shipModel(), P, SIZE.ship));
    r.addMesh('lander', voxelMesh(landerModel(), P, SIZE.enemy));
    r.addMesh('mutant', voxelMesh(mutantModel(), P, SIZE.enemy));
    r.addMesh('bomber', voxelMesh(bomberModel(), P, SIZE.enemy));
    r.addMesh('baiter', voxelMesh(baiterModel(), P, SIZE.enemy));
    for (let v = 0; v < 4; v++) r.addMesh(`human${v}`, voxelMesh(humanModel(v), P, SIZE.human, false));
    r.addMesh('logo', voxelMesh(logoModel(), P, SIZE.logo, true, 0));
    this.useTheme(0);
  }

  /** Show a planet; normally it's been built ahead of time, otherwise this finishes it now. */
  useTheme(i: number): void {
    if (i === this.theme) return;
    this.build(i, Infinity);
    this.terrain = this.builds.get(i)!.t;
    this.theme = i;
    this.r.useTheme(i);
  }

  /** Whether planet `i`'s landscape is fully built and uploaded. */
  isBuilt(i: number): boolean {
    const b = this.builds.get(i);
    return !!b && b.next >= CHUNKS;
  }

  /** Carry on building planet `i` until `until` (performance.now() ms); true once it's done. */
  private build(i: number, until: number): boolean {
    const th = THEMES[i];
    let b = this.builds.get(i);
    if (!b) this.builds.set(i, (b = { t: new Terrain(th.seed, th.terrain, true), next: 0 }));
    while (b.next < CHUNKS) {
      if (performance.now() > until) return false;
      if (!b.t.step()) continue;
      this.r.addTerrainChunk(i, b.next, buildChunk(b.t, b.next, th));
      b.next++;
    }
    return true;
  }

  /**
   * A couple of milliseconds a frame towards the planets not built yet, the next one first (the
   * next stop on the title tour, or the next sector).
   */
  private prebuild(): void {
    const until = performance.now() + PREBUILD_MS;
    for (let k = 1; k < THEMES.length; k++) {
      const i = (Math.max(0, this.theme) + k) % THEMES.length;
      if (!this.isBuilt(i) && !this.build(i, until)) return;
    }
  }

  handle(events: GameEvent[], game: Game): void {
    for (const e of events) {
      switch (e.type) {
        case 'explode': {
          if (e.kind === 'boss') {
            const colors = BOSS_DEBRIS[e.boss ?? 'mothership'];
            const n = e.big ? 420 : 60;
            this.particles.burst(e.x, e.y, colors, n, e.big ? 140 : 70, e.big ? 2.6 : 1.6, e.big ? 2.6 : 1.3);
            this.particles.burst(
              e.x,
              e.y,
              [col(PAL.white), col(PAL.gold), col(PAL.flame)],
              e.big ? 120 : 18,
              e.big ? 170 : 90,
              1.2,
              0.5,
            );
            break;
          }
          const big = e.kind === 'ship';
          const small = e.kind === 'human';
          this.particles.burst(
            e.x,
            e.y,
            DEBRIS[e.kind],
            big ? 160 : small ? 24 : 70,
            big ? 90 : small ? 30 : 65,
            big ? 1.8 : small ? 0.8 : 1.4,
            big ? 2 : 1.1,
          );
          if (!small)
            this.particles.burst(
              e.x,
              e.y,
              [col(PAL.white), col(PAL.gold)],
              big ? 40 : 14,
              big ? 120 : 80,
              0.9,
              0.35,
            );
          break;
        }
        case 'popup':
          this.popups.push({ x: e.x, y: e.y, text: e.text, t: 0 });
          break;
        case 'flash':
          this.flash = [e.r, e.g, e.b, Math.max(this.flash[3], e.a)];
          break;
        case 'shake':
          this.shake = Math.max(this.shake, e.amount);
          break;
        case 'spawn':
          for (let k = 0; k < 16; k++) {
            this.particles.spawn(
              e.x + (Math.random() - 0.5) * 14,
              e.y - Math.random() * 10,
              0,
              0,
              -20 - Math.random() * 20,
              0,
              0.8,
              1,
              col(PAL.cyanGlow),
              1,
              0,
            );
          }
          break;
        case 'planet':
          if (game.planetDestroyed) this.explodePlanet(game);
          break;
        case 'spark':
          this.particles.burst(
            e.x,
            e.y,
            e.armour
              ? [
                  [0.9, 0.9, 1],
                  [0.6, 0.6, 0.7],
                ]
              : [col(PAL.white), col(PAL.gold), col(PAL.flame)],
            e.armour ? 4 : 7,
            e.armour ? 50 : 60,
            0.9,
            0.3,
          );
          break;
        case 'splash': {
          const colors = SPLASH[e.style] ?? [col(PAL.white), col(PAL.gold)];
          const n = e.big ? 90 : 18;
          for (let k = 0; k < n; k++) {
            const a = Math.random() * Math.PI;
            const sp = (e.big ? 70 : 40) * (0.3 + Math.random() * 0.7);
            this.particles.spawn(
              e.x + (Math.random() - 0.5) * (e.big ? 16 : 4),
              e.y + 0.5,
              (Math.random() - 0.5) * 8,
              Math.cos(a) * sp * 0.6,
              Math.sin(a) * sp + 10,
              (Math.random() - 0.5) * 30,
              0.6 + Math.random() * 0.8,
              e.big ? 1.6 : 1.1,
              colors[k % colors.length],
              k % 5 === 0 ? 1 : 0,
            );
          }
          break;
        }
        default:
          break;
      }
    }
  }

  /** The ground in view bursts into voxels. */
  private explodePlanet(game: Game): void {
    const t = this.terrain;
    for (let k = 0; k < 900; k++) {
      const x = game.camX + (Math.random() - 0.5) * game.viewHalf * 2.4;
      const i = Math.floor(wrapX(x) / TV);
      const row = Math.floor(Math.random() * NZ);
      const h = t.at(i, row);
      const z = Z_BACK + (row + 0.5) * TV;
      if (z < -90) continue;
      const G = THEMES[Math.max(0, this.theme)].ground;
      const c = h > 4 ? G.rockA : Math.random() < 0.5 ? G.grassA : G.dirtA;
      this.particles.spawn(
        x,
        h * TV,
        z,
        (Math.random() - 0.5) * 60,
        40 + Math.random() * 90,
        (Math.random() - 0.5) * 40,
        2.5 + Math.random() * 1.5,
        TV * (0.5 + Math.random() * 0.6),
        c,
        Math.random() < 0.08 ? 1 : 0,
        50,
      );
    }
  }

  /** `camDt`: lets the camera keep easing while the game is paused (so a view change shows at once). */
  frame(game: Game, dt: number, camDt = dt): Frame {
    // Which planet to show: the one we're on, or a slow tour of them all behind the title.
    const want =
      game.phase === 'title'
        ? Math.max(0, Math.floor(game.time / TITLE_THEME_T)) % THEMES.length
        : game.section;
    if (want !== this.theme) {
      this.useTheme(want);
      if (game.phase === 'title') {
        const f = THEMES[want].sky.low;
        this.flash = [f[0], f[1], f[2], 0.8];
      }
    }
    this.prebuild();
    this.camRef = game.camX;
    this.particles.update(dt);
    this.boxes.clear();
    this.glows.clear();
    this.shadows.clear();
    this.shake *= Math.exp(-6 * dt);
    this.flash[3] *= Math.exp(-5 * dt);
    this.danger += ((game.planetDestroyed ? 1 : 0) - this.danger) * (1 - Math.exp(-1.5 * dt));
    for (const p of this.popups) p.t += dt;
    while (this.popups.length && this.popups[0].t > 1.2) this.popups.shift();

    const models: ModelDraw[] = [];
    const t = game.time;
    const camX = game.camX;
    const s = game.ship;
    const cam = this.camera(game, camDt);
    // The chase and cockpit cameras see a long way down the lane; the GPU clips what's off to the sides.
    const reach = cam.chase > 0 ? 950 : game.viewHalf * 1.3;
    const near = (x: number, m = 60) => Math.abs(deltaX(camX, x)) < reach + m;

    // Title logo floats in front of the planet.
    if (game.phase === 'title') {
      models.push({
        mesh: 'logo',
        x: camX,
        y: 92 + Math.sin(t * 1.3) * 2.5,
        z: 40,
        ry: Math.sin(t * 0.7) * 0.14,
        rx: -0.1 + Math.sin(t * 0.9) * 0.04,
      });
    }

    // Ship.
    this.trailT += dt;
    if (s.alive && game.phase !== 'title' && game.phase !== 'over') {
      const blink = (s.invuln > 0 && Math.floor(t * 14) % 2 === 0) || this.w.first > 0.5;
      const ry = ((1 - s.turn) / 2) * Math.PI;
      if (!blink) {
        models.push({
          mesh: 'ship',
          x: s.x,
          y: s.y,
          ry,
          rz: s.vy * 0.0035,
          rx: Math.sin(((1 - s.turn) / 2) * Math.PI) * 0.8,
        });
      }
      // Engine flame while thrusting.
      const back = s.x - s.turn * 11;
      if (s.thrusting) {
        const len = 3 + Math.random() * 4;
        this.boxes.push(
          camX + deltaX(camX, back - s.facing * len * 0.5),
          s.y - 0.5,
          0,
          len,
          1.6,
          1.6,
          1,
          0.6 + Math.random() * 0.3,
          0.2,
          1,
        );
        if (this.trailT > 0.02) {
          this.particles.spawn(
            back,
            s.y - 0.5 + (Math.random() - 0.5) * 1.5,
            0,
            -s.facing * 40 + s.vx * 0.4,
            (Math.random() - 0.5) * 6,
            0,
            0.35,
            1.1,
            Math.random() < 0.5 ? col(PAL.flame) : col(PAL.gold),
            1,
            0,
          );
        }
      }
      this.shadow(s.x, s.y, 9);
    }

    // Lasers: long streaks, white-hot head fading to magenta.
    for (const l of game.lasers) {
      const len = Math.max(0.5, l.head - l.tail);
      const seg = [
        [0, 0.25, [1, 1, 1]],
        [0.25, 0.6, [0.5, 1, 1]],
        [0.6, 1, [1, 0.4, 0.9]],
      ] as const;
      for (const [a, b, c] of seg) {
        const x0 = l.head - len * a;
        const x1 = l.head - len * b;
        const mid = l.x0 + (l.dir * (x0 + x1)) / 2;
        this.boxes.push(camX + deltaX(camX, mid), l.y, 0, Math.abs(x0 - x1), 0.7, 0.7, c[0], c[1], c[2], 1);
      }
    }

    // Enemies.
    for (const e of game.enemies) {
      if (!near(e.x)) continue;
      this.drawEnemy(e, t, models);
    }

    // Humans.
    for (const h of game.humans) {
      if (h.state === 'dead' || !near(h.x)) continue;
      const mesh = `human${h.variant % 4}`;
      const wiggle = h.state === 'lifted' || h.state === 'grabbed' ? Math.sin(t * 18 + h.id) * 0.35 : 0;
      const tumble = h.state === 'falling' ? t * 5 : 0;
      const ry =
        h.state === 'walk'
          ? h.dir > 0
            ? 0
            : Math.PI
          : h.state === 'carried'
            ? ((1 - s.turn) / 2) * Math.PI
            : 0.6;
      const bob = h.state === 'walk' ? Math.abs(Math.sin(t * 8 + h.id)) * 0.4 : 0;
      models.push({ mesh, x: h.x, y: h.y + bob, ry, rz: wiggle + tumble });
      this.shadow(h.x, h.y, 2.6);
    }

    // Enemy bullets and mines.
    for (const b of game.bullets) {
      if (!near(b.x)) continue;
      this.drawBullet(b.style, camX + deltaX(camX, b.x), b.x, b.y, b.r, b.t, t);
    }
    for (const m of game.beams) this.drawBeam(m, camX, t);
    if (game.boss) this.drawBoss(game.boss, game, t, models);
    for (const m of game.mines) {
      if (!near(m.x)) continue;
      const on = Math.floor(t * 6 + m.t) % 2 && m.t > 0.4;
      const fade = m.t > 7 ? Math.floor(m.t * 12) % 2 : 1;
      if (fade)
        this.boxes.push(
          camX + deltaX(camX, m.x),
          m.y,
          0,
          2.2,
          2.2,
          2.2,
          on ? 1 : 0.7,
          on ? 0.95 : 0.15,
          on ? 0.95 : 0.2,
          1,
        );
    }

    this.particles.write(this.boxes, camX);
    if (this.trailT > 0.02) this.trailT = 0;

    return {
      camX,
      cam,
      time: t,
      models,
      boxes: this.boxes,
      glows: this.glows,
      shadows: this.shadows,
      flash: this.flash,
      danger: this.danger,
      terrain: !game.planetDestroyed,
    };
  }

  /** Weights of the three camera poses; they ease towards the picked one so switching blends. */
  private w = { side: 1, chase: 0, first: 0 };

  /** How much of the frame is seen from the cockpit (the ship model hides past half). */
  get firstPerson(): number {
    return this.w.first;
  }

  /** Side view, chase view, cockpit view, or a blend while switching. */
  private camera(game: Game, dt: number): Cam {
    const s = game.ship;
    const camX = game.camX;
    const playing = game.phase !== 'title' && game.phase !== 'over';
    const pick: CameraMode = playing ? this.mode : 'side';
    const w = this.w;
    let sum = 0;
    for (const m of ['side', 'chase', 'first'] as const) {
      const want = m === pick ? 1 : 0;
      w[m] += (want - w[m]) * ease(2.6, dt);
      if (Math.abs(want - w[m]) < 0.002) w[m] = want;
      sum += w[m];
    }
    for (const m of ['side', 'chase', 'first'] as const) w[m] /= sum;
    // Turning round: the chase camera swings out over the sea, the cockpit view pans past the
    // mountains; both a little slower than the ship itself.
    this.camTurn += (s.facing - this.camTurn) * ease(3.4, dt);
    this.followY += (s.y - this.followY) * ease(4, dt);
    if (this.skyCamX !== null) this.skyX += deltaX(this.skyCamX, camX) * w.side;
    this.skyCamX = camX;
    // Keep it small enough for float32 in the shader. Dropping whole 1e5s is seamless for the
    // moon, gas giant and sun; the stars re-roll, but only after ~400 laps one way.
    if (Math.abs(this.skyX) > 1e6) this.skyX %= 1e5;

    const sh = this.shake;
    const jx = (Math.random() - 0.5) * sh;
    const jy = (Math.random() - 0.5) * sh;
    const side: Cam = {
      eye: [camX + jx, SIDE_Y + EYE_UP + jy, EYE_BACK],
      target: [camX + jx * 0.5, SIDE_Y + jy * 0.5, 0],
      fovY: FOV_Y,
      curveX: camX,
      curve: CURVE,
      chase: 0,
      skyScroll: this.skyX,
    };
    if (w.side === 1) return side;

    const a = Math.acos(clamp(this.camTurn, -1, 1));
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const sx = camX + deltaX(camX, s.x);
    const skyScroll = this.skyX + (a / Math.PI) * 15000;
    const poses: [Cam, number][] = [[side, w.side]];

    if (w.chase > 0) {
      const fy = this.followY;
      // Ride a bit above the ship, drifting towards mid-sky so the whole altitude band stays in view.
      const ey = fy + CHASE.up + (64 - fy) * 0.22;
      const ty = fy + (64 - fy) * 0.3;
      const ex = sx - ca * CHASE.back - s.vx * CHASE.speedPull;
      const j = sh * 0.6;
      poses.push([
        {
          eye: [ex + jx * 0.4, ey + jy * 0.6, CHASE.side + sa * CHASE.swing + j * (Math.random() - 0.5)],
          target: [sx + ca * CHASE.ahead, ty, 0],
          fovY: CHASE.fovY,
          curveX: ex,
          curve: CHASE.curve,
          chase: 1,
          skyScroll,
        },
        w.chase,
      ]);
    }

    if (w.first > 0) {
      // In the cockpit, looking along the nose; the view tips with the climb rate.
      const ex = sx + ca * FIRST.forward;
      const ey = s.y + FIRST.up;
      const look = FIRST.look;
      poses.push([
        {
          eye: [ex + jx * 0.3, ey + jy * 0.3, 0],
          target: [ex + ca * look, ey + s.vy * FIRST.pitch - FIRST.down, -sa * look],
          fovY: FIRST.fovY,
          curveX: ex,
          curve: CHASE.curve,
          chase: 1,
          skyScroll,
        },
        w.first,
      ]);
    }

    const out: Cam = {
      eye: [0, 0, 0],
      target: [0, 0, 0],
      fovY: 0,
      curveX: 0,
      curve: 0,
      chase: 0,
      skyScroll: 0,
    };
    for (const [c, k] of poses) {
      for (let i = 0; i < 3; i++) {
        out.eye[i] += c.eye[i] * k;
        out.target[i] += c.target[i] * k;
      }
      out.fovY += c.fovY * k;
      out.curveX += c.curveX * k;
      out.curve += c.curve * k;
      out.chase += c.chase * k;
      out.skyScroll += c.skyScroll * k;
    }
    return out;
  }

  private drawEnemy(e: Enemy, t: number, models: ModelDraw[]): void {
    const camX = this.rCamX(e);
    switch (e.kind) {
      case 'lander': {
        models.push({
          mesh: 'lander',
          x: e.x,
          y: e.y,
          ry: t * 1.6 + e.seed,
          rz: Math.sin(t * 2 + e.seed) * 0.08,
        });
        if (e.state === 'drop' && this.trailT > 0.02 && e.y < CEILING_Y + 20) {
          this.particles.spawn(
            e.x + (Math.random() - 0.5) * 6,
            e.y + 5,
            0,
            0,
            20,
            0,
            0.5,
            1,
            col(PAL.cyanGlow),
            1,
            0,
          );
        }
        if ((e.state === 'grab' || e.state === 'lift') && e.target) {
          // Tractor beam from the saucer down to the human.
          const top = e.y - 3;
          const bottom = e.target.y;
          const flick = 0.75 + 0.25 * Math.sin(t * 30);
          this.glows.push(
            camX,
            (top + bottom) / 2,
            0,
            8,
            Math.max(1, top - bottom),
            6,
            0.2,
            0.9,
            0.6,
            0.22 * flick,
          );
          this.glows.push(
            camX,
            (top + bottom) / 2,
            0,
            2.5,
            Math.max(1, top - bottom),
            2,
            0.5,
            1,
            0.8,
            0.2 * flick,
          );
        }
        break;
      }
      case 'mutant':
        models.push({
          mesh: 'mutant',
          x: e.x + Math.sin(t * 40 + e.seed) * 0.5,
          y: e.y,
          ry: t * 4 + e.seed,
          rz: Math.sin(t * 9 + e.seed) * 0.25,
        });
        break;
      case 'bomber':
        models.push({ mesh: 'bomber', x: e.x, y: e.y, ry: t * 1.2 + e.seed, rx: t * 0.8 });
        break;
      case 'baiter':
        models.push({ mesh: 'baiter', x: e.x, y: e.y, ry: Math.sin(t * 2) * 0.3, rz: e.vx * -0.003 });
        break;
    }
    this.shadow(e.x, e.y, e.r * 1.2);
  }

  private drawBullet(
    style: BulletStyle,
    x: number,
    wx: number,
    y: number,
    r: number,
    bt: number,
    t: number,
  ): void {
    const on = Math.floor(t * 16 + bt * 7) % 2;
    const B = this.boxes;
    switch (style) {
      case 'orb':
        B.push(x, y, 0, 1.8, 1.8, 1.8, 1, on ? 1 : 0.3, on ? 1 : 0.3, 1);
        break;
      case 'sand':
        B.push(x, y, 0, 2.3, 2.3, 2.3, 0.93, 0.72, 0.42, on ? 0 : 0.3);
        break;
      case 'ice':
        B.push(x, y, 0, 2.2, 2.2, 2.2, on ? 1 : 0.6, 0.95, 1, 1);
        break;
      case 'fire':
        B.push(x, y, 0, 2.6, 2.6, 2.6, 1, on ? 0.85 : 0.45, on ? 0.3 : 0.08, 1);
        break;
      case 'spore':
        if (on) B.push(x, y, 0, 2.2, 2.2, 2.2, 1, 0.35, 0.9, 1);
        else B.push(x, y, 0, 2.2, 2.2, 2.2, 0.35, 1, 0.8, 1);
        break;
      case 'mortar':
        B.push(x, y, 0, 3.8, 3.8, 3.8, 1, on ? 0.7 : 0.45, 0.12, 1);
        if (this.trailT > 0.02)
          this.particles.spawn(
            wx,
            y,
            0,
            0,
            4,
            0,
            0.6,
            1.4,
            Math.random() < 0.5 ? [0.3, 0.26, 0.28] : col(PAL.flame),
            0,
            -10,
          );
        break;
      case 'wave':
        B.push(x, y, 0, 4, r * 2 + 1, 12, 1, on ? 0.65 : 0.4, 0.1, 1);
        this.glows.push(x, y, 0, 9, r * 2 + 4, 16, 1, 0.5, 0.1, 0.4);
        break;
    }
  }

  private drawBeam(m: Game['beams'][number], camX: number, t: number): void {
    const x = camX + deltaX(camX, m.x);
    // Short segments: the planet's curvature bends each box only at its corners.
    const SEG = 20;
    const n = Math.ceil((m.half * 2) / SEG);
    const seg = (
      y: number,
      h: number,
      d: number,
      r: number,
      g: number,
      b: number,
      a: number,
      glow = false,
    ) => {
      for (let i = 0; i < n; i++) {
        const sx = x - m.half + (i + 0.5) * SEG;
        if (Math.abs(sx - camX) > 420) continue;
        (glow ? this.glows : this.boxes).push(sx, y, 0, SEG + 0.05, h, d, r, g, b, a);
      }
    };
    if (m.t < m.warn) {
      // Warning: a thin flickering line that speeds up before it fires.
      const rate = 8 + (m.t / m.warn) * 22;
      if (Math.floor(t * rate) % 2) seg(m.y, 0.35, 0.35, 0.7, 0.95, 1, 1);
      seg(m.y, 1.5, 3, 0.4, 0.8, 1, 0.12, true);
      return;
    }
    const k = 1 - Math.max(0, m.t - m.warn - m.on + 0.25) / 0.25;
    const w = m.hh * 2 * (0.85 + 0.15 * Math.sin(t * 60)) * k;
    seg(m.y, w * 0.45, w * 0.45, 1, 1, 1, 1);
    seg(m.y, w * 0.8, w * 0.8, 0.55, 0.92, 1, 1);
    seg(m.y, w * 2.2, w * 2, 0.5, 0.9, 1, 0.5, true);
  }

  private drawBoss(b: Boss, game: Game, t: number, models: ModelDraw[]): void {
    const cx = this.rCamX(b);
    const dying = b.state === 'dying';
    const tint: [number, number, number, number] | undefined =
      b.flash > 0 ? [1, 1, 1, 0.6] : dying && Math.floor(t * 12) % 2 ? [1, 0.55, 0.45, 0.2] : undefined;
    const s = game.ship;
    const spark = this.trailT > 0.02;
    switch (b.kind) {
      case 'mothership': {
        const tilt = dying ? b.stateT * 0.1 : Math.sin(t * 0.6) * 0.03 - b.vx * 0.0006;
        models.push({ mesh: 'mothership', x: b.x, y: b.y, ry: Math.sin(t * 0.25) * 0.1, rz: tilt, tint });
        const pulse = 0.7 + 0.3 * Math.sin(t * 8);
        this.glows.push(cx, b.y - 9, 0, 12, 3, 12, 0.3, 1, 0.9, 0.3 * pulse);
        this.shadow(b.x, b.y, 34);
        break;
      }
      case 'sandworm': {
        const n = b.segs.length;
        for (let i = n - 1; i >= 0; i--) {
          const p = b.segs[i];
          if (p.y < -9) continue;
          const q = i === 0 ? b.segs[1] : b.segs[i - 1];
          const dx = i === 0 ? deltaX(q.x, p.x) : deltaX(p.x, q.x);
          const dy = i === 0 ? p.y - q.y : q.y - p.y;
          const a = Math.atan2(dy, dx);
          const left = dx < 0;
          models.push({
            mesh: i === 0 ? 'wormHead' : i >= n - 2 ? 'wormTail' : 'wormSeg',
            x: p.x,
            y: p.y,
            ry: left ? Math.PI : 0,
            rz: left ? Math.PI - a : a,
            tint,
          });
          if (i % 3 === 0) this.shadow(p.x, Math.max(0, p.y), 5);
        }
        // A plume of sand where it moves under the surface.
        const h = b.segs[0];
        if (spark && b.mode === 'under' && !dying) {
          for (let k = 0; k < 3; k++)
            this.particles.spawn(
              h.x + (Math.random() - 0.5) * 8,
              0.5,
              (Math.random() - 0.5) * 10,
              (Math.random() - 0.5) * 20,
              18 + Math.random() * 30,
              (Math.random() - 0.5) * 10,
              0.7,
              1.3,
              Math.random() < 0.5 ? col(PAL.sand) : col(PAL.sandDark),
              0,
            );
        }
        break;
      }
      case 'prism': {
        models.push({ mesh: 'prismCore', x: b.x, y: b.y, ry: t * 0.8, rx: Math.sin(t * 0.7) * 0.1, tint });
        const brittle = b.parts[0].mult > 1;
        if (brittle) this.glows.push(cx, b.y, 0, 9, 18, 9, 0.5, 0.9, 1, 0.18 + 0.1 * Math.sin(t * 10));
        for (const p of b.parts) {
          if (!p.id.startsWith('shard') || !p.alive) continue;
          models.push({ mesh: 'prismShard', x: p.x, y: p.y, ry: t * 2.2, rz: b.spin, tint });
        }
        this.shadow(b.x, b.y, 12);
        break;
      }
      case 'walker':
        this.drawWalker(b, s.x, s.y, t, models, tint);
        break;
      case 'hive': {
        models.push({
          mesh: 'brain',
          x: b.x,
          y: b.y,
          ry: Math.sin(t * 0.4) * 0.12,
          s: 1 + Math.sin(t * 3) * 0.02,
          tint,
        });
        const look = clamp(deltaX(b.x, s.x) * 0.004, -0.5, 0.5);
        models.push({
          mesh: 'eye',
          x: b.x,
          y: b.y - 1,
          z: 12.5,
          ry: look,
          rx: clamp((b.y - s.y) * 0.008, -0.4, 0.4),
          s: 0.25 + 0.85 * b.open,
          tint,
        });
        if (b.open > 0.6) this.glows.push(cx, b.y, 6, 30, 26, 20, 1, 0.3, 0.6, 0.2 + 0.1 * Math.sin(t * 9));
        for (let k = 0; k < 5; k++) {
          hiveTentacle(b, k, s.x, this.joints);
          for (let i = 1; i < this.joints.length; i++) {
            const j = this.joints[i];
            models.push({
              mesh: 'tentacle',
              x: j.x,
              y: j.y,
              z: (k - 2) * 3,
              s: 1.35 - i * 0.12,
              ry: t + i,
              tint,
            });
          }
        }
        this.shadow(b.x, b.y, 18);
        break;
      }
    }
  }

  private drawWalker(
    b: Boss,
    shipX: number,
    shipY: number,
    t: number,
    models: ModelDraw[],
    tint: [number, number, number, number] | undefined,
  ): void {
    const face = b.face;
    const ry = face === 1 ? 0 : Math.PI;
    const bob = b.state === 'fight' ? Math.abs(Math.sin(b.open * Math.PI * 2)) * 1.2 : 0;
    const hipY = b.y + 34 + bob;
    models.push({ mesh: 'walkerBody', x: b.x, y: b.y + 33.5 + bob, ry, tint });
    // Legs: two-bone, knees bending forward, feet lifting in turn.
    const phase = b.open * Math.PI * 2;
    const stride = Math.sin(phase) * 5;
    const L = 18;
    for (const leg of [0, 1]) {
      const z = leg ? 8 : -8;
      const hipX = b.x + (leg ? 3 : -3);
      const footX = b.x + (leg ? 9 - stride * 1.6 : -9 + stride * 1.6);
      const lift = b.state === 'fight' ? Math.max(0, (leg ? -1 : 1) * Math.cos(phase)) * 3.5 : 0;
      const footY = b.y + lift;
      const dx = deltaX(hipX, footX);
      const dy = footY - hipY;
      const d = Math.min(Math.hypot(dx, dy), L * 2 - 0.01);
      const h = Math.sqrt(Math.max(0, L * L - (d / 2) * (d / 2)));
      const nx = -dy / d;
      const ny = dx / d;
      const sgn = nx * face >= 0 ? 1 : -1;
      const kx = hipX + dx / 2 + nx * h * sgn;
      const ky = hipY + dy / 2 + ny * h * sgn;
      const bone = (mesh: string, x0: number, y0: number, x1: number, y1: number) => {
        const a = Math.atan2(y1 - y0, deltaX(x0, x1));
        models.push({ mesh, x: x0 + deltaX(x0, x1) / 2, y: (y0 + y1) / 2, z, rz: a - Math.PI / 2, tint });
      };
      bone('walkerThigh', hipX, hipY, kx, ky);
      bone('walkerShin', kx, ky, footX, footY);
      models.push({ mesh: 'walkerFoot', x: footX, y: footY, z, ry, tint });
      this.shadow(footX, footY, 7);
    }
    // The cannon on top tracks the ship.
    const cxw = b.x + face * 3;
    const cyw = b.y + 59 + bob;
    const a = Math.atan2(shipY - cyw, deltaX(cxw, shipX));
    const left = Math.cos(a) < 0;
    models.push({
      mesh: 'walkerCannon',
      x: cxw,
      y: cyw,
      ry: left ? Math.PI : 0,
      rz: left ? Math.PI - a : a,
      tint,
    });
    // Smoke from the stacks, embers from the furnace.
    if (this.trailT > 0.02) {
      this.particles.spawn(
        b.x - face * 12,
        b.y + 62 + bob,
        (Math.random() < 0.5 ? -1 : 1) * 6,
        (Math.random() - 0.5) * 6,
        12,
        0,
        1.6,
        2.2,
        [0.22, 0.18, 0.2],
        0,
        -6,
      );
      if (Math.random() < 0.5)
        this.particles.spawn(
          b.x + (Math.random() - 0.5) * 30,
          b.y + 43,
          10,
          (Math.random() - 0.5) * 20,
          10 + Math.random() * 20,
          4,
          0.8,
          0.8,
          col(PAL.lavaHot),
          1,
          -10,
        );
    }
    this.shadow(b.x, 0, 22);
    void t;
  }

  /** World x placed next to the camera (the ring wraps). */
  private rCamX(e: { x: number }): number {
    return this.camRef + deltaX(this.camRef, e.x);
  }

  /** Blob shadow on the ground, smaller and fainter the higher the caster. */
  private shadow(x: number, y: number, r: number): void {
    const k = Math.max(0, 1 - y / 110);
    if (k <= 0.05) return;
    const rr = r * (0.55 + 0.45 * k);
    this.shadows.push(this.camRef + deltaX(this.camRef, x), 0.12, 0, rr * 2, 1, rr * 1.2, 0, 0, 0, k);
  }
}
