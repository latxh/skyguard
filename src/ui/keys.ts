/** Keyboard state → game Input (held keys + one-frame presses). */
import type { Input, Ship } from '../game/Game';

const MAP: Record<string, keyof Input | 'pause' | 'mute' | 'camera'> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'fire',
  KeyJ: 'fire',
  KeyZ: 'fire',
  KeyX: 'bomb',
  KeyK: 'bomb',
  KeyB: 'bomb',
  KeyH: 'hyper',
  KeyL: 'hyper',
  Enter: 'start',
  NumpadEnter: 'start',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
  KeyC: 'camera',
  KeyV: 'camera',
};

export class Keys {
  private held = new Set<string>();
  private pressed = new Set<string>();
  onAny: (() => void) | null = null;

  constructor() {
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', this.clear);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.down);
    window.removeEventListener('keyup', this.up);
    window.removeEventListener('blur', this.clear);
  }

  private down = (e: KeyboardEvent) => {
    const a = MAP[e.code];
    if (!a) return;
    e.preventDefault();
    this.onAny?.();
    if (!e.repeat) this.pressed.add(a);
    this.held.add(a);
  };

  private up = (e: KeyboardEvent) => {
    const a = MAP[e.code];
    if (a) this.held.delete(a);
  };

  private clear = () => this.held.clear();

  /** True once per key press. */
  take(action: string): boolean {
    const had = this.pressed.has(action);
    this.pressed.delete(action);
    return had;
  }

  read(): Input {
    const input: Input = {
      up: this.held.has('up'),
      down: this.held.has('down'),
      left: this.held.has('left'),
      right: this.held.has('right'),
      fire: this.held.has('fire'),
      bomb: this.take('bomb'),
      hyper: this.take('hyper'),
      start: this.take('start') || this.take('fire'),
    };
    return input;
  }
}

/**
 * In the chase view left/right on screen aren't along the lane, so the controls go relative to
 * the ship: right / D thrusts ahead, a tap of left / A turns round.
 */
export function chaseInput(input: Input, s: Pick<Ship, 'facing'>, reverse: boolean): Input {
  const dir = reverse ? -s.facing : s.facing;
  // One frame of thrust is what turns the ship; after that only "ahead" keeps it going.
  const go = input.right || reverse;
  return { ...input, left: go && dir < 0, right: go && dir > 0 };
}
