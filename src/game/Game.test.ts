import { describe, expect, it } from 'vitest';
import { Game, NO_INPUT, type Enemy, type Human } from './Game';
import { CEILING_Y, deltaX, rng, wrapX, WORLD_W } from './world';
import { Terrain, NX, NZ } from './terrain';

function step(g: Game, seconds: number, input = NO_INPUT) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) g.update(1 / 60, input);
}

/** A game in wave 1 with just one lander and one human, ship parked far away. */
function setup() {
  const g = new Game(rng(42));
  g.newGame();
  g.toSpawn = 0;
  g.enemies = [];
  const h = g.humans[0];
  g.humans = [h, ...g.humans.slice(1).map((o) => ({ ...o, x: wrapX(h.x + 1200) }))];
  h.x = 500;
  h.dir = 1;
  g.ship.x = wrapX(500 + WORLD_W / 2);
  g.ship.invuln = 1e9;
  const e = g.addEnemy('lander', 500, 70, 'roam');
  e.fireT = 1e9;
  e.huntT = 0;
  // A far-off bomber keeps the wave from ending mid-test.
  g.addEnemy('bomber', 500 + WORLD_W / 2, 100, 'roam').mineT = 1e9;
  return { g, h, e };
}

describe('world wrap', () => {
  it('wraps x and measures the short way round', () => {
    expect(wrapX(-10)).toBe(WORLD_W - 10);
    expect(wrapX(WORLD_W + 5)).toBe(5);
    expect(deltaX(10, WORLD_W - 10)).toBe(-20);
    expect(deltaX(WORLD_W - 10, 10)).toBe(20);
  });

  it('builds terrain that tiles seamlessly round the ring', () => {
    const t = new Terrain(3);
    for (let k = 0; k < NZ; k++) {
      // The last column next to the first: no cliff at the seam.
      expect(Math.abs(t.at(NX - 1, k) - t.at(0, k))).toBeLessThan(12);
    }
    // The play lane is flat ground.
    expect(t.at(10, Terrain.row(0))).toBe(0);
  });
});

describe('abductions', () => {
  it('a lander finds a human, beams them up and becomes a mutant at the top', () => {
    const { g, h, e } = setup();
    step(g, 6);
    expect(['grab', 'lift']).toContain(e.state);
    expect(h.claim).toBe(e);
    // Ride to the top.
    for (let i = 0; i < 60 * 20 && e.kind === 'lander'; i++) g.update(1 / 60, NO_INPUT);
    expect(e.kind).toBe('mutant');
    expect(h.state).toBe('dead');
  });

  it('shooting a lander mid-lift drops the human, who dies if it falls from high', () => {
    const { g, h, e } = setup();
    step(g, 6);
    for (let i = 0; i < 60 * 20 && h.y < 70; i++) g.update(1 / 60, NO_INPUT);
    expect(h.state).toBe('lifted');
    g.killEnemy(e, true);
    expect(h.state).toBe('falling');
    for (let i = 0; i < 60 * 10 && h.state === 'falling'; i++) g.update(1 / 60, NO_INPUT);
    expect(h.state).toBe('dead');
  });

  it('a human dropped from low lands safely', () => {
    const { g, h, e } = setup();
    step(g, 6);
    for (let i = 0; i < 60 * 5 && h.y < 20; i++) g.update(1 / 60, NO_INPUT);
    const score = g.score;
    g.killEnemy(e, true);
    for (let i = 0; i < 60 * 5 && h.state === 'falling'; i++) g.update(1 / 60, NO_INPUT);
    expect(h.state).toBe('walk');
    expect(g.score).toBe(score + 150 + 250);
  });

  it('catching a falling human and flying low brings them home', () => {
    const { g, h, e } = setup();
    step(g, 6);
    for (let i = 0; i < 60 * 20 && h.y < 80; i++) g.update(1 / 60, NO_INPUT);
    g.killEnemy(e, true);
    // Park the ship under the falling human.
    g.ship.x = h.x;
    g.ship.y = h.y - 12;
    g.ship.vx = 0;
    for (let i = 0; i < 60 * 3 && h.state === 'falling'; i++) g.update(1 / 60, NO_INPUT);
    expect(h.state).toBe('carried');
    expect(g.ship.carrying).toBe(h);
    // Dive to the ground.
    for (let i = 0; i < 60 * 3 && h.state === 'carried'; i++) g.update(1 / 60, { ...NO_INPUT, down: true });
    expect(h.state).toBe('walk');
    expect(h.y).toBe(0);
  });
});

describe('lasers', () => {
  it('hit the first enemy in line', () => {
    const g = new Game(rng(1));
    g.newGame();
    g.toSpawn = 0;
    g.enemies = [];
    g.ship.x = 100;
    g.ship.y = 60;
    g.ship.facing = 1;
    const near: Enemy = g.addEnemy('lander', 180, 60, 'roam');
    const far: Enemy = g.addEnemy('lander', 260, 60, 'roam');
    near.fireT = far.fireT = 1e9;
    g.update(1 / 60, { ...NO_INPUT, fire: true });
    step(g, 0.3);
    expect(near.dead).toBe(true);
    expect(g.enemies).toContain(far);
  });
});

describe('the planet', () => {
  it('is lost when every human dies, and every lander turns mutant', () => {
    const g = new Game(rng(5));
    g.newGame();
    g.ship.invuln = 1e9;
    const e = g.addEnemy('lander', g.ship.x + 400, 60, 'roam');
    e.fireT = 1e9;
    for (const h of g.humans) h.state = 'dead';
    g.update(1 / 60, NO_INPUT);
    expect(g.planetDestroyed).toBe(true);
    step(g, 0.1);
    expect(g.enemies.every((x) => x.kind !== 'lander' || x.state === 'drop')).toBe(true);
  });

  it('clears the wave once every alien is gone, paying a bonus per human', () => {
    const g = new Game(rng(9));
    g.newGame();
    g.toSpawn = 0;
    g.enemies = [];
    const alive = g.humans.filter((h: Human) => h.state === 'walk').length;
    g.update(1 / 60, NO_INPUT);
    expect(g.phase).toBe('waveEnd');
    expect(g.waveBonus).toBe(alive * 100);
    step(g, 4);
    expect(g.phase).toBe('play');
    expect(g.wave).toBe(2);
  });

  it('landers drop in from above the sky', () => {
    const g = new Game(rng(11));
    g.newGame();
    step(g, 1.5);
    const dropping = g.enemies.filter((e) => e.kind === 'lander');
    expect(dropping.length).toBeGreaterThan(0);
    expect(dropping.every((e) => e.y > CEILING_Y || e.state === 'drop')).toBe(true);
  });
});

describe('difficulty', () => {
  it('easy gives more ships and bombs, hard fewer bombs', () => {
    const g = new Game(rng(3));
    g.setDifficulty('easy');
    g.newGame();
    expect([g.lives, g.bombs]).toEqual([5, 5]);
    g.startAttract();
    g.setDifficulty('hard');
    g.newGame();
    expect([g.lives, g.bombs]).toEqual([3, 2]);
  });

  it('can only be changed on the title screen', () => {
    const g = new Game(rng(3));
    g.newGame();
    g.setDifficulty('hard');
    expect(g.difficulty).toBe('medium');
  });

  it('on easy a human survives a fall that kills on medium', () => {
    for (const [d, survives] of [
      ['easy', true],
      ['medium', false],
    ] as const) {
      const g = new Game(rng(4));
      g.setDifficulty(d);
      g.newGame();
      g.addEnemy('bomber', g.ship.x + WORLD_W / 2, 100, 'roam').mineT = 1e9;
      const h = g.humans[0];
      h.state = 'falling';
      h.y = 60;
      h.fallFrom = 60;
      h.vy = 0;
      g.ship.x = wrapX(h.x + WORLD_W / 2);
      for (let i = 0; i < 600 && h.state === 'falling'; i++) g.update(1 / 60, NO_INPUT);
      expect((h.state as string) === 'walk').toBe(survives);
    }
  });

  it('keeps a high score per difficulty', () => {
    const g = new Game(rng(3));
    g.hiscores.easy = 100;
    g.setDifficulty('easy');
    expect(g.hiscore).toBe(100);
    g.setDifficulty('hard');
    expect(g.hiscore).toBe(0);
  });
});
