/**
 * On-screen controls for phones and tablets: a floating thumb stick on the left half, FIRE / BOMB /
 * HYPER buttons on the right, and pause / camera / sound buttons at the top. Plain DOM over the
 * canvas, labelled with the game's own pixel font. Everything feeds the same `Keys` the keyboard uses.
 */
import { GLYPH_H, textRows } from '../render/font';
import type { Keys } from './keys';

/** Pixel-font label as an inline SVG (crisp at any size). */
function pixelLabel(text: string, px: number, color: string): SVGSVGElement {
  const rows = textRows(text);
  const w = rows[0].length;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${GLYPH_H}`);
  svg.setAttribute('width', String(w * px));
  svg.setAttribute('height', String(GLYPH_H * px));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      if (row[x] !== '#') continue;
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x));
      r.setAttribute('y', String(y));
      r.setAttribute('width', '1');
      r.setAttribute('height', '1');
      r.setAttribute('fill', color);
      svg.appendChild(r);
    }
  });
  return svg;
}

/** Thumb-stick travel (CSS px) before a direction counts, and the knob's full reach. */
const DEAD = 14;
const REACH = 46;

export class TouchControls {
  readonly root: HTMLDivElement;
  private stickZone: HTMLDivElement;
  private base: HTMLDivElement;
  private knob: HTMLDivElement;
  private stickId: number | null = null;
  private origin = { x: 0, y: 0 };
  private soundBtn: HTMLButtonElement;

  constructor(
    parent: HTMLElement,
    private readonly keys: Keys,
    onSound: () => boolean,
  ) {
    const root = document.createElement('div');
    root.className = 'touch';
    this.root = root;

    // Left: floating thumb stick.
    this.stickZone = document.createElement('div');
    this.stickZone.className = 'touch__stick';
    this.base = document.createElement('div');
    this.base.className = 'touch__base';
    this.knob = document.createElement('div');
    this.knob.className = 'touch__knob';
    this.base.appendChild(this.knob);
    this.stickZone.appendChild(this.base);
    root.appendChild(this.stickZone);
    this.stickZone.addEventListener('pointerdown', this.stickDown);
    this.stickZone.addEventListener('pointermove', this.stickMove);
    this.stickZone.addEventListener('pointerup', this.stickUp);
    this.stickZone.addEventListener('pointercancel', this.stickUp);

    // Right: action buttons.
    root.appendChild(this.holdButton('touch__btn touch__btn--fire', 'FIRE', 'fire'));
    root.appendChild(this.tapButton('touch__btn touch__btn--bomb', 'BOMB', () => keys.press('bomb')));
    root.appendChild(this.tapButton('touch__btn touch__btn--hyper', 'HYPER', () => keys.press('hyper')));

    // Top: small system buttons.
    const bar = document.createElement('div');
    bar.className = 'touch__bar';
    bar.appendChild(this.tapButton('touch__sys', 'II', () => keys.press('pause'), 'Pause'));
    bar.appendChild(this.tapButton('touch__sys', 'CAM', () => keys.press('camera'), 'Camera'));
    this.soundBtn = this.tapButton('touch__sys', 'SND', () => this.syncSound(onSound()), 'Sound');
    bar.appendChild(this.soundBtn);
    root.appendChild(bar);
    parent.appendChild(root);
  }

  /** Show the controls (during play) or hide them (menus). */
  setVisible(on: boolean): void {
    this.root.dataset.hidden = on ? 'false' : 'true';
    if (!on) this.releaseStick();
  }

  syncSound(on: boolean): void {
    this.soundBtn.dataset.off = on ? 'false' : 'true';
  }

  dispose(): void {
    this.root.remove();
  }

  private holdButton(cls: string, label: string, action: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = cls;
    b.setAttribute('aria-label', label);
    b.appendChild(pixelLabel(label, 3, '#1a0f3a'));
    const on = (e: PointerEvent) => {
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      b.dataset.down = 'true';
      this.keys.setVirtual(action, true);
    };
    const off = () => {
      b.dataset.down = 'false';
      this.keys.setVirtual(action, false);
    };
    b.addEventListener('pointerdown', on);
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('lostpointercapture', off);
    return b;
  }

  private tapButton(cls: string, label: string, fn: () => void, aria = label): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = cls;
    b.setAttribute('aria-label', aria);
    b.appendChild(pixelLabel(label, 2, cls.includes('sys') ? '#f4f0ff' : '#1a0f3a'));
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.dataset.down = 'true';
      fn();
    });
    const up = () => (b.dataset.down = 'false');
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
    return b;
  }

  private stickDown = (e: PointerEvent) => {
    if (this.stickId !== null) return;
    e.preventDefault();
    this.stickId = e.pointerId;
    this.stickZone.setPointerCapture(e.pointerId);
    const r = this.stickZone.getBoundingClientRect();
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.style.left = `${e.clientX - r.left}px`;
    this.base.style.top = `${e.clientY - r.top}px`;
    this.base.dataset.active = 'true';
    this.apply(0, 0);
  };

  private stickMove = (e: PointerEvent) => {
    if (e.pointerId !== this.stickId) return;
    e.preventDefault();
    this.apply(e.clientX - this.origin.x, e.clientY - this.origin.y);
  };

  private stickUp = (e: PointerEvent) => {
    if (e.pointerId !== this.stickId) return;
    this.releaseStick();
  };

  private releaseStick(): void {
    this.stickId = null;
    this.base.dataset.active = 'false';
    this.base.style.left = '';
    this.base.style.top = '';
    this.apply(0, 0);
  }

  private apply(dx: number, dy: number): void {
    const l = Math.hypot(dx, dy);
    const k = l > REACH ? REACH / l : 1;
    this.knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    // Mostly-horizontal drags shouldn't also climb (and vice versa): ~30° wedges count as diagonal.
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    this.keys.setVirtual('left', dx < -DEAD && ax > ay * 0.5);
    this.keys.setVirtual('right', dx > DEAD && ax > ay * 0.5);
    this.keys.setVirtual('up', dy < -DEAD && ay > ax * 0.5);
    this.keys.setVirtual('down', dy > DEAD && ay > ax * 0.5);
  }
}

/** True on phones/tablets (a coarse primary pointer). */
export function isTouchDevice(): boolean {
  return (
    matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)
  );
}
