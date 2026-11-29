/**
 * `?debug` panel: jump to any wave, planet or boss fight, hurt the boss, and a few cheats for
 * testing. Plain DOM over the game; ` (backquote) shows / hides it. `?debug&wave=N` starts a game
 * straight at wave N.
 */
import { damageBoss } from '../game/bosses';
import type { Game } from '../game/Game';
import { isBossWave, SECTIONS, sectionOf, WAVES_PER_SECTION } from '../game/sections';

const HIDDEN_KEY = 'skyguard.debugPanel.hidden';
const MAX_WAVE = 75;
const TOUR = WAVES_PER_SECTION * SECTIONS.length;

export interface DebugFlags {
  /** Freeze the simulation but keep rendering (for screenshots). */
  freeze: boolean;
}

export class DebugPanel {
  readonly root: HTMLDivElement;
  private status: HTMLSpanElement;
  private waveSel: HTMLSelectElement;
  private loopSel: HTMLSelectElement;
  private bossBtns: HTMLButtonElement[] = [];
  private god: HTMLInputElement;
  private frame = 0;

  constructor(
    private readonly game: Game,
    flags: DebugFlags,
    /** Called after any action, so a paused game picks up again. */
    private readonly resume: () => void,
  ) {
    const root = document.createElement('div');
    root.className = 'debug';
    this.root = root;
    root.dataset.hidden = localStorage.getItem(HIDDEN_KEY) === '1' ? 'true' : 'false';

    const head = el('div', 'debug__head');
    head.append(el('b', '', 'DEBUG'));
    this.status = el('span', 'debug__status');
    head.append(this.status);
    head.append(this.button('×', () => this.toggle(), 'Hide (` key)'));
    root.append(head);

    // Wave picker.
    const waveRow = el('div', 'debug__row');
    waveRow.append(el('span', 'debug__label', 'Wave'));
    waveRow.append(this.button('−', () => this.jump(Math.max(1, this.current() - 1))));
    this.waveSel = document.createElement('select');
    for (let w = 1; w <= MAX_WAVE; w++) {
      const o = document.createElement('option');
      o.value = String(w);
      o.textContent = `${w}${isBossWave(w) ? ' ★' : ''} · ${sectionOf(w).name.toLowerCase()}`;
      this.waveSel.append(o);
    }
    this.waveSel.addEventListener('change', () => this.jump(Number(this.waveSel.value)));
    waveRow.append(this.waveSel);
    waveRow.append(this.button('+', () => this.jump(Math.min(MAX_WAVE, this.current() + 1))));
    root.append(waveRow);

    // Tour loop (each time round the planets is tougher).
    const loopRow = el('div', 'debug__row');
    loopRow.append(el('span', 'debug__label', 'Tour'));
    this.loopSel = document.createElement('select');
    for (let l = 1; l <= Math.floor(MAX_WAVE / TOUR); l++) {
      const o = document.createElement('option');
      o.value = String(l);
      o.textContent = l === 1 ? '1st time round' : `${l}${l === 2 ? 'nd' : 'rd'} time round (tougher)`;
      this.loopSel.append(o);
    }
    this.loopSel.addEventListener('change', () => this.blur());
    loopRow.append(this.loopSel);
    root.append(loopRow);

    // Planets and their bosses.
    root.append(el('div', 'debug__title', 'Planet  ·  boss'));
    const grid = el('div', 'debug__grid');
    SECTIONS.forEach((s, i) => {
      grid.append(
        this.button(s.name.toLowerCase(), () => this.jump(this.loopBase() + i * WAVES_PER_SECTION + 1)),
      );
      const b = this.button(s.bossName.replace(/^THE /, '').toLowerCase(), () =>
        this.jump(this.loopBase() + (i + 1) * WAVES_PER_SECTION),
      );
      b.classList.add('debug__boss');
      this.bossBtns.push(b);
      grid.append(b);
    });
    root.append(grid);

    // The boss in the fight right now.
    const bossRow = el('div', 'debug__row');
    bossRow.append(el('span', 'debug__label', 'Boss'));
    bossRow.append(this.button('−25%', () => this.hurtBoss(0.25)));
    bossRow.append(this.button('to half', () => this.hurtBoss(-0.49)));
    bossRow.append(this.button('kill', () => this.hurtBoss(1)));
    root.append(bossRow);

    // Cheats.
    const cheats = el('div', 'debug__row');
    cheats.append(el('span', 'debug__label', 'Ship'));
    this.god = this.check(cheats, 'god mode', (on) => {
      game.god = on;
    });
    cheats.append(
      this.button('+3 ships', () => {
        game.lives += 3;
      }),
    );
    cheats.append(
      this.button('+3 bombs', () => {
        game.bombs += 3;
      }),
    );
    root.append(cheats);
    const misc = el('div', 'debug__row');
    misc.append(el('span', 'debug__label', ''));
    this.check(misc, 'freeze', (on) => {
      flags.freeze = on;
    });
    misc.append(this.button('clear wave', () => this.clearWave()));
    root.append(misc);

    document.body.append(root);
    window.addEventListener('keydown', this.onKey);

    const start = Number(new URLSearchParams(location.search).get('wave'));
    if (start >= 1) this.jump(Math.min(MAX_WAVE, Math.floor(start)));
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.root.remove();
  }

  /** Refresh the status line (call once a frame; it only redraws every few frames). */
  update(): void {
    if (this.frame++ % 6 || this.root.dataset.hidden === 'true') return;
    const g = this.game;
    const b = g.boss;
    const boss = b
      ? ` · ${Math.round((b.hp / b.maxHp) * 100)}%${b.enraged ? ' angry' : ''} (${b.state})`
      : '';
    this.status.textContent = g.phase === 'title' ? 'title' : `wave ${g.wave} · ${g.phase}${boss}`;
    if (g.wave >= 1 && document.activeElement !== this.waveSel)
      this.waveSel.value = String(Math.min(MAX_WAVE, g.wave));
    if (this.god.checked !== g.god) this.god.checked = g.god;
    this.bossBtns.forEach((btn, i) => {
      btn.dataset.on = String(!!b && g.wave === this.loopBase() + (i + 1) * WAVES_PER_SECTION);
    });
  }

  private onKey = (e: KeyboardEvent) => {
    if (e.code === 'Backquote') this.toggle();
  };

  private toggle(): void {
    const hidden = this.root.dataset.hidden !== 'true';
    this.root.dataset.hidden = String(hidden);
    localStorage.setItem(HIDDEN_KEY, hidden ? '1' : '0');
    this.blur();
  }

  private current(): number {
    return Math.max(1, this.game.wave);
  }

  private loopBase(): number {
    return (Number(this.loopSel.value) - 1) * TOUR;
  }

  /** Start (or restart) play at `wave`, from any screen. */
  private jump(wave: number): void {
    const g = this.game;
    if (g.phase === 'title' || g.phase === 'over') g.newGame();
    g.warp(wave);
    this.loopSel.value = String(Math.floor((wave - 1) / TOUR) + 1);
    this.done();
  }

  /** `f` > 0: take that share of the boss's full health off; < 0: set it to that share (just under half = angry). */
  private hurtBoss(f: number): void {
    const b = this.game.boss;
    if (!b || b.state !== 'fight') return;
    const amount = f > 0 ? b.maxHp * f : b.hp + b.maxHp * f;
    if (amount > 0) damageBoss(this.game, b, b.parts[0], Math.min(b.hp, amount), true);
    this.done();
  }

  private clearWave(): void {
    const g = this.game;
    if (g.phase !== 'play') return;
    g.toSpawn = 0;
    for (const e of [...g.enemies]) g.killEnemy(e, true);
    if (g.boss?.state === 'fight') damageBoss(g, g.boss, g.boss.parts[0], g.boss.hp, true);
    this.done();
  }

  private done(): void {
    this.resume();
    this.blur();
  }

  /** Hand the keyboard back to the game (Space would press the focused button again). */
  private blur(): void {
    (document.activeElement as HTMLElement | null)?.blur?.();
  }

  private button(label: string, onClick: () => void, title?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener('click', () => {
      onClick();
      this.blur();
    });
    return b;
  }

  private check(parent: HTMLElement, label: string, onChange: (on: boolean) => void): HTMLInputElement {
    const l = el('label', 'debug__check');
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.addEventListener('change', () => {
      onChange(c.checked);
      this.blur();
    });
    l.append(c, label);
    parent.append(l);
    return c;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
