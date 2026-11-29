/** Keyboard state → game Input (held keys + one-frame presses). */
import type { Input } from '../game/Game';

const MAP: Record<
  string,
  keyof Input | 'pause' | 'mute' | 'camera' | 'diff1' | 'diff2' | 'diff3' | 'install'
> = {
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
  Digit1: 'diff1',
  Digit2: 'diff2',
  Digit3: 'diff3',
  KeyI: 'install',
};

export class Keys {
  private held = new Set<string>();
  private pressed = new Set<string>();
  /** Actions held by on-screen touch controls. */
  private virtual = new Set<string>();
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

  private clear = () => {
    this.held.clear();
    this.virtual.clear();
  };

  /** On-screen controls: hold or release an action. */
  setVirtual(action: string, on: boolean): void {
    if (on) {
      if (!this.virtual.has(action)) this.pressed.add(action);
      this.virtual.add(action);
    } else this.virtual.delete(action);
  }

  /** On-screen controls: a one-off press. */
  press(action: string): void {
    this.pressed.add(action);
  }

  private has(action: string): boolean {
    return this.held.has(action) || this.virtual.has(action);
  }

  /** True once per key press. */
  take(action: string): boolean {
    const had = this.pressed.has(action);
    this.pressed.delete(action);
    return had;
  }

  read(): Input {
    const input: Input = {
      up: this.has('up'),
      down: this.has('down'),
      left: this.has('left'),
      right: this.has('right'),
      fire: this.has('fire'),
      bomb: this.take('bomb'),
      hyper: this.take('hyper'),
      start: this.take('start') || this.take('fire'),
      menu: (this.take('right') ? 1 : 0) - (this.take('left') ? 1 : 0),
    };
    return input;
  }
}
