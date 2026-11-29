import { describe, expect, it } from 'vitest';
import { Game } from '../game/Game';
import { Terrain } from '../game/terrain';
import { rng, wrapX, WORLD_W } from '../game/world';
import { THEMES } from './themes';
import type { Renderer } from './Renderer';
import { View } from './view';

/** A renderer that accepts every call and does nothing. */
const noop: Renderer = new Proxy({} as Renderer, { get: () => () => undefined });

describe('sky scroll', () => {
  it('flies on smoothly past the wrap point, both ways round', () => {
    const view = new View(noop);
    const game = new Game(rng(1));
    for (const dir of [1, -1]) {
      game.camX = 0;
      let last = view.frame(game, 1 / 60).cam.skyScroll;
      // A bit more than one lap in 5-unit steps.
      for (let i = 0; i < (WORLD_W * 1.2) / 5; i++) {
        game.camX = wrapX(game.camX + dir * 5);
        const now = view.frame(game, 1 / 60).cam.skyScroll;
        expect(Math.abs(now - last - dir * 5)).toBeLessThan(1e-6);
        last = now;
      }
    }
  });
});

describe('planet building', () => {
  it('builds a terrain in steps exactly as in one go', () => {
    const th = THEMES[3];
    const eager = new Terrain(th.seed, th.terrain);
    const lazy = new Terrain(th.seed, th.terrain, true);
    let steps = 0;
    while (!lazy.step()) steps++;
    expect(steps).toBeGreaterThan(3);
    expect(lazy.h).toEqual(eager.h);
    expect(lazy.skyline).toEqual(eager.skyline);
    expect(lazy.decor).toEqual(eager.decor);
  });

  it('builds the other planets in the background, a little each frame', () => {
    const view = new View(noop);
    const game = new Game(rng(1));
    expect(view.isBuilt(0)).toBe(true);
    expect(view.isBuilt(1)).toBe(false);
    let frames = 0;
    while (!THEMES.every((_, i) => view.isBuilt(i)) && frames < 2000) {
      view.frame(game, 1 / 60);
      frames++;
    }
    expect(frames).toBeGreaterThan(1);
    expect(frames).toBeLessThan(2000);
  });
});
