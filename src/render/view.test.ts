import { describe, expect, it } from 'vitest';
import { Game } from '../game/Game';
import { rng, wrapX, WORLD_W } from '../game/world';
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
