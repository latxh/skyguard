import { describe, expect, it } from 'vitest';
import { Game, NO_INPUT, type Input } from './Game';
import { isBossWave, loopOf, sectionIndex, SECTIONS } from './sections';
import { rng, wrapX } from './world';
import type { BossKind } from './sections';

function step(g: Game, seconds: number, input: Input = NO_INPUT) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) g.update(1 / 60, input);
}

/** A game warped to a wave, with an invincible ship. */
function at(wave: number) {
  const g = new Game(rng(7));
  g.newGame();
  g.warp(wave);
  g.ship.invuln = 1e9;
  return g;
}

/**
 * Fly like a perfect (if teleporting) pilot: line up level with the boss's softest part, a little
 * way off to one side, and hold the trigger.
 */
function autopilot(g: Game): Input {
  const b = g.boss;
  const s = g.ship;
  s.invuln = 1e9;
  if (!b || b.state !== 'fight') return NO_INPUT;
  const parts = b.parts.filter((p) => p.alive && p.solid);
  if (!parts.length) return NO_INPUT;
  const shard = parts.find((p) => p.hp > 0);
  const target = shard ?? parts.reduce((a, p) => (p.mult > a.mult ? p : a));
  const side = s.facing;
  s.x = wrapX(target.x - side * (40 + target.rx));
  s.y = Math.max(7, Math.min(124, target.y));
  s.vx = 0;
  return { ...NO_INPUT, fire: true, right: side === 1, left: side === -1 };
}

function fight(g: Game, seconds: number): number {
  let t = 0;
  while (g.boss && t < seconds) {
    const input = autopilot(g);
    // Hold position: no thrust, just fire (thrust only sets facing).
    g.update(1 / 60, { ...input, left: false, right: false });
    t += 1 / 60;
  }
  return t;
}

describe('sections', () => {
  it('changes planet every five waves, with a boss on every fifth', () => {
    expect([1, 5, 6, 10, 11, 25, 26].map(sectionIndex)).toEqual([0, 0, 1, 1, 2, 4, 0]);
    expect([4, 5, 6, 10].map(isBossWave)).toEqual([false, true, false, true]);
    expect(loopOf(25)).toBe(0);
    expect(loopOf(26)).toBe(1);
    expect(SECTIONS).toHaveLength(5);
  });

  it('a boss wave has a boss and no lander drops', () => {
    const g = at(5);
    expect(g.boss?.kind).toBe('mothership');
    expect(g.toSpawn).toBe(0);
    expect(g.message).toBe('WARNING');
  });

  it('jumping to a new planet brings back every human', () => {
    const g = at(5);
    for (const h of g.humans.slice(0, 7)) h.state = 'dead';
    g.boss!.hp = 1;
    step(g, 3.5);
    fight(g, 10);
    expect(g.boss).toBeNull();
    step(g, 2);
    expect(g.phase).toBe('waveEnd');
    expect(g.message).toBe('THE MOTHERSHIP DESTROYED');
    step(g, 6);
    expect(g.wave).toBe(6);
    expect(g.section).toBe(1);
    expect(g.humansAlive).toBe(10);
  });
});

describe('bosses', () => {
  const waves: [BossKind, number][] = [
    ['mothership', 5],
    ['sandworm', 10],
    ['prism', 15],
    ['walker', 20],
    ['hive', 25],
  ];
  for (const [kind, wave] of waves) {
    it(`the ${kind} fights back and can be beaten on medium`, () => {
      const g = at(wave);
      const b = g.boss!;
      expect(b.kind).toBe(kind);
      const hp = b.maxHp;
      let shots = 0;
      let t = 0;
      while (g.boss && t < 150) {
        const input = autopilot(g);
        g.update(1 / 60, { ...input, left: false, right: false });
        shots = Math.max(shots, g.bullets.length + g.beams.length);
        t += 1 / 60;
      }
      expect(g.boss, `${kind} still has ${b.hp.toFixed(0)}/${hp} after ${t.toFixed(0)}s`).toBeNull();
      expect(shots).toBeGreaterThan(3);
      // A real player won't be perfect, but it shouldn't take a perfect one more than a minute and a half.
      expect(t).toBeLessThan(90);
    });
  }

  it('the mothership fires from all its turrets at once', () => {
    const g = at(5);
    const b = g.boss!;
    step(g, 3.2);
    expect(b.state).toBe('fight');
    let most = 0;
    for (let i = 0; i < 60 * 6; i++) {
      const before = g.bullets.length;
      g.update(1 / 60, NO_INPUT);
      g.ship.invuln = 1e9;
      most = Math.max(most, g.bullets.length - before);
    }
    expect(most).toBeGreaterThanOrEqual(5);
  });

  it('the prism warns, then fires its freeze ray across the sky', () => {
    const g = at(15);
    let warned = false;
    let fired = false;
    for (let i = 0; i < 60 * 20; i++) {
      g.ship.invuln = 1e9;
      g.update(1 / 60, NO_INPUT);
      for (const m of g.beams) {
        if (m.t < m.warn) warned = true;
        else fired = true;
      }
    }
    expect(warned && fired).toBe(true);
  });

  it('survives a long random-input soak through every planet', () => {
    const r = rng(99);
    for (const wave of [4, 5, 10, 15, 20, 25, 30]) {
      const g = new Game(rng(wave));
      g.newGame();
      g.warp(wave);
      for (let i = 0; i < 60 * 40; i++) {
        const input: Input = {
          ...NO_INPUT,
          up: r() < 0.3,
          down: r() < 0.3,
          left: r() < 0.2,
          right: r() < 0.3,
          fire: r() < 0.7,
          bomb: r() < 0.002,
          hyper: r() < 0.001,
          start: g.phase === 'over',
        };
        g.update(1 / 60, input);
        g.takeEvents();
        if (g.phase === 'title') g.newGame();
        expect(Number.isFinite(g.ship.x) && Number.isFinite(g.score)).toBe(true);
        if (g.boss) expect(Number.isFinite(g.boss.x) && Number.isFinite(g.boss.y)).toBe(true);
      }
    }
  });

  it('armour stops lasers without hurting the boss', () => {
    const g = at(20);
    step(g, 3);
    const b = g.boss!;
    expect(b.state).toBe('fight');
    const leg = b.parts.find((p) => p.id === 'legL')!;
    g.ship.y = 12;
    g.ship.facing = 1;
    g.ship.x = wrapX(leg.x - 60);
    const hp = b.hp;
    step(g, 0.5, { ...NO_INPUT, fire: true });
    expect(b.hp).toBe(hp);
  });

  it('a smart bomb hurts a boss on screen', () => {
    const g = at(5);
    step(g, 3.5);
    const b = g.boss!;
    g.camX = b.x;
    const hp = b.hp;
    g.update(1 / 60, { ...NO_INPUT, bomb: true });
    expect(b.hp).toBeLessThan(hp);
  });

  it('easy bosses have less health than hard ones', () => {
    const e = new Game(rng(1));
    e.difficulty = 'easy';
    e.warp(5);
    const h = new Game(rng(1));
    h.difficulty = 'hard';
    h.warp(5);
    expect(e.boss!.maxHp).toBeLessThan(h.boss!.maxHp);
  });
});
