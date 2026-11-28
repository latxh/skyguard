/** Synthesized arcade sound effects (WebAudio, no samples). */
import type { GameEvent, SfxName } from '../game/Game';

type Voice = (ctx: AudioContext, out: AudioNode, t: number) => void;

function tone(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  type: OscillatorType,
  f0: number,
  f1: number,
  dur: number,
  gain: number,
  curve: 'exp' | 'lin' = 'exp',
): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  else o.frequency.linearRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

let noiseBuf: AudioBuffer | null = null;
function noise(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  gain: number,
  f0: number,
  f1: number,
): void {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random());
  s.stop(t + dur + 0.02);
}

function arp(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  notes: number[],
  step: number,
  gain: number,
  type: OscillatorType = 'square',
): void {
  notes.forEach((n, i) => tone(ctx, out, t + i * step, type, n, n, step * 1.6, gain, 'lin'));
}

const VOICES: Record<SfxName, Voice> = {
  laser: (c, o, t) => tone(c, o, t, 'square', 1900, 260, 0.16, 0.05),
  explode: (c, o, t) => {
    noise(c, o, t, 0.5, 0.35, 3000, 120);
    tone(c, o, t, 'triangle', 180, 40, 0.3, 0.15);
  },
  boom: (c, o, t) => noise(c, o, t, 1.2, 0.5, 2000, 40),
  grab: (c, o, t) => {
    for (let i = 0; i < 6; i++) tone(c, o, t + i * 0.08, 'sine', 300 + i * 90, 500 + i * 90, 0.08, 0.06);
  },
  scream: (c, o, t) => tone(c, o, t, 'sawtooth', 1200, 500, 0.5, 0.04, 'lin'),
  catch: (c, o, t) => arp(c, o, t, [660, 880, 1320], 0.06, 0.06),
  rescue: (c, o, t) => arp(c, o, t, [523, 659, 784, 1047, 1319], 0.06, 0.06),
  land: (c, o, t) => arp(c, o, t, [784, 1047], 0.07, 0.05),
  splat: (c, o, t) => {
    noise(c, o, t, 0.25, 0.3, 900, 100);
    tone(c, o, t, 'square', 220, 55, 0.3, 0.08);
  },
  mutate: (c, o, t) => {
    tone(c, o, t, 'sawtooth', 90, 400, 0.6, 0.09, 'lin');
    tone(c, o, t, 'square', 95, 380, 0.6, 0.05, 'lin');
  },
  spawn: (c, o, t) => {
    for (let i = 0; i < 8; i++)
      tone(c, o, t + i * 0.04, 'triangle', 1400 - i * 120, 1200 - i * 120, 0.06, 0.035);
  },
  bomb: (c, o, t) => {
    noise(c, o, t, 1.6, 0.6, 5000, 30);
    tone(c, o, t, 'sine', 120, 25, 1.2, 0.3);
  },
  hyper: (c, o, t) => tone(c, o, t, 'sine', 200, 2400, 0.4, 0.1),
  die: (c, o, t) => {
    noise(c, o, t, 1.8, 0.55, 2500, 30);
    tone(c, o, t, 'sawtooth', 400, 30, 1.4, 0.12);
  },
  wave: (c, o, t) => arp(c, o, t, [392, 523, 659, 784], 0.09, 0.05, 'triangle'),
  extra: (c, o, t) => arp(c, o, t, [523, 784, 1047, 784, 1047, 1568], 0.07, 0.05),
  planet: (c, o, t) => {
    noise(c, o, t, 3, 0.7, 1500, 20);
    tone(c, o, t, 'sawtooth', 160, 20, 2.5, 0.15);
  },
  enemyShot: (c, o, t) => tone(c, o, t, 'square', 520, 300, 0.09, 0.025),
  mine: (c, o, t) => tone(c, o, t, 'sine', 900, 900, 0.05, 0.02),
};

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;
  private last = new Map<SfxName, number>();

  /** Must run inside a user gesture. */
  unlock(): void {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 8;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(comp).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  play(name: SfxName): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    // Don't stack the same sound within 30 ms (smart bombs kill a dozen things at once).
    if ((this.last.get(name) ?? -1) > now - 0.03) return;
    this.last.set(name, now);
    VOICES[name](this.ctx, this.master, now + 0.005);
  }

  handle(events: GameEvent[]): void {
    for (const e of events) if (e.type === 'sfx') this.play(e.name);
  }
}
