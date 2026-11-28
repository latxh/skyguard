import { describe, expect, it } from 'vitest';
import { Game, NO_INPUT } from '../game/Game';
import { chaseInput } from './keys';

describe('chaseInput', () => {
  it('thrusts along the way the ship faces', () => {
    expect(chaseInput({ ...NO_INPUT, right: true }, { facing: -1 }, false)).toMatchObject({
      left: true,
      right: false,
    });
    expect(chaseInput({ ...NO_INPUT, right: true }, { facing: 1 }, false)).toMatchObject({
      left: false,
      right: true,
    });
    expect(chaseInput({ ...NO_INPUT, left: true }, { facing: 1 }, false)).toMatchObject({
      left: false,
      right: false,
    });
  });

  it('turns the ship round on a tap of left, and holding left does not flip it back', () => {
    const g = new Game();
    g.newGame();
    const before = g.ship.facing;
    g.update(1 / 60, chaseInput({ ...NO_INPUT, left: true }, g.ship, true));
    expect(g.ship.facing).toBe(-before);
    for (let i = 0; i < 30; i++) g.update(1 / 60, chaseInput({ ...NO_INPUT, left: true }, g.ship, false));
    expect(g.ship.facing).toBe(-before);
  });
});
