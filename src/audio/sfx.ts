/** Synthesized arcade sound effects (WebAudio, no samples). */
import type { GameEvent, SfxName } from '../game/Game';

type Voice = (ctx: BaseAudioContext, out: AudioNode, t: number) => void;

function tone(
  ctx: BaseAudioContext,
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
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  dur: number,
  gain: number,
  f0: number,
  f1: number,
): void {
  const s = ctx.createBufferSource();
  s.buffer = white(ctx);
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

let brownBuf: AudioBuffer | null = null;
/** Brown (red) noise: most of its energy is low down, the raw material of a rumble. */
function brown(ctx: BaseAudioContext): AudioBuffer {
  if (!brownBuf) {
    brownBuf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const d = brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
  }
  return brownBuf;
}

function white(ctx: BaseAudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

let shaperCurve: Float32Array<ArrayBuffer> | null = null;
/** Soft clipping: the overdriven grit that makes a blast sound loud rather than just hissy. */
function softClip(ctx: BaseAudioContext): WaveShaperNode {
  if (!shaperCurve) {
    shaperCurve = new Float32Array(1024);
    for (let i = 0; i < shaperCurve.length; i++) {
      const x = (i / (shaperCurve.length - 1)) * 2 - 1;
      shaperCurve[i] = Math.tanh(x * 3) / Math.tanh(3);
    }
  }
  const w = ctx.createWaveShaper();
  w.curve = shaperCurve;
  w.oversample = '2x';
  return w;
}

/** A shared reverb send (set up on unlock) so blasts ring out instead of stopping dead. */
const fx: { reverb: AudioNode | null } = { reverb: null };

/** Envelope: a few-ms attack (no click), a short hold, then an exponential tail. */
function env(g: GainNode, t: number, peak: number, hold: number, tau: number, end: number): void {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.004);
  g.gain.setValueAtTime(peak, t + 0.004 + hold);
  g.gain.setTargetAtTime(0, t + 0.004 + hold, tau);
  g.gain.setValueAtTime(0, end);
}

function src(
  ctx: BaseAudioContext,
  buf: AudioBuffer,
  t: number,
  end: number,
  rate = 1,
): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.playbackRate.value = rate;
  s.start(t, Math.random() * (buf.duration - 0.1));
  s.stop(end);
  return s;
}

interface Blast {
  /** Overall length in seconds (the rumble's tail). */
  dur: number;
  /** Overall loudness. */
  gain: number;
  /** Low thump start pitch (Hz); 0 for none. */
  thump: number;
  /** How bright the initial crack is (lowpass start, Hz). */
  bright: number;
  /** Number of debris crackles in the tail. */
  crackles: number;
  /** Reverb send amount. */
  wet: number;
}

/**
 * An explosion: a bright crack, a noise body whose lowpass closes as it decays, a brown-noise
 * rumble underneath, a pitched-down sub thump, and scattered debris crackles — all through soft
 * clipping, with a reverb send. Each play is randomized a little so repeats don't sound canned.
 */
function blast(ctx: BaseAudioContext, out: AudioNode, t: number, b: Blast): void {
  const r = () => 0.85 + Math.random() * 0.3;
  const end = t + b.dur + 0.1;
  // Layers sum into a driven bus, get soft-clipped, then scaled to the blast's loudness.
  const bus = ctx.createGain();
  bus.gain.value = 1.6;
  const clip = softClip(ctx);
  const level = ctx.createGain();
  level.gain.value = b.gain;
  bus.connect(clip).connect(level).connect(out);
  if (fx.reverb && b.wet > 0) {
    const send = ctx.createGain();
    send.gain.value = b.wet;
    level.connect(send).connect(fx.reverb);
  }

  // Crack: very short, bright.
  {
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 900 * r();
    const g = ctx.createGain();
    env(g, t, 0.55, 0.005, 0.025, end);
    src(ctx, white(ctx), t, t + 0.25)
      .connect(f)
      .connect(g)
      .connect(bus);
  }
  // Body: noise with a lowpass that closes from bright to dull.
  {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0.9;
    f.frequency.setValueAtTime(b.bright * r(), t);
    f.frequency.exponentialRampToValueAtTime(220 * r(), t + b.dur * 0.45);
    f.frequency.exponentialRampToValueAtTime(80, t + b.dur);
    const g = ctx.createGain();
    env(g, t, 0.75, 0.02, b.dur * 0.16, end);
    src(ctx, white(ctx), t, end).connect(f).connect(g).connect(bus);
  }
  // Rumble: brown noise, low and long.
  {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420 * r(), t);
    f.frequency.exponentialRampToValueAtTime(90, t + b.dur);
    const g = ctx.createGain();
    env(g, t, 1.1, 0.05, b.dur * 0.3, end);
    src(ctx, brown(ctx), t, end, 0.6 * r())
      .connect(f)
      .connect(g)
      .connect(bus);
  }
  // Sub thump: a sine that drops in pitch, felt more than heard.
  if (b.thump > 0) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    const f0 = b.thump * r();
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.3, t + Math.min(0.5, b.dur * 0.4));
    const g = ctx.createGain();
    env(g, t, 0.9, 0.03, Math.min(0.25, b.dur * 0.18), end);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(end);
  }
  // Debris: sparse crackles scattered through the first part of the tail.
  for (let i = 0; i < b.crackles; i++) {
    const at = t + 0.05 + Math.pow(Math.random(), 1.6) * b.dur * 0.6;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1200 + Math.random() * 3000;
    f.Q.value = 2;
    const g = ctx.createGain();
    env(g, at, 0.25 + Math.random() * 0.35, 0.002, 0.012, at + 0.1);
    src(ctx, white(ctx), at, at + 0.1)
      .connect(f)
      .connect(g)
      .connect(bus);
  }
}

/** A generated reverb tail: decaying stereo noise. */
function makeReverb(ctx: BaseAudioContext, seconds: number): ConvolverNode {
  const len = Math.floor(ctx.sampleRate * seconds);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const c = ctx.createConvolver();
  c.buffer = ir;
  return c;
}

function arp(
  ctx: BaseAudioContext,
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
  explode: (c, o, t) =>
    blast(c, o, t, { dur: 0.9, gain: 0.07, thump: 110, bright: 3200, crackles: 5, wet: 0.25 }),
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
  alarm: (c, o, t) => {
    for (let i = 0; i < 3; i++) {
      tone(c, o, t + i * 0.55, 'sawtooth', 440, 880, 0.26, 0.05, 'lin');
      tone(c, o, t + i * 0.55 + 0.26, 'sawtooth', 880, 440, 0.26, 0.05, 'lin');
    }
  },
  bossHit: (c, o, t) => {
    tone(c, o, t, 'square', 320, 170, 0.05, 0.03);
    noise(c, o, t, 0.06, 0.08, 4000, 800);
  },
  clank: (c, o, t) => {
    tone(c, o, t, 'triangle', 1850, 1750, 0.09, 0.04);
    tone(c, o, t, 'sine', 2700, 2650, 0.06, 0.02);
  },
  bossDie: (c, o, t) =>
    blast(c, o, t, { dur: 3, gain: 0.12, thump: 70, bright: 2600, crackles: 18, wet: 0.5 }),
  bossShot: (c, o, t) => tone(c, o, t, 'square', 300, 150, 0.13, 0.03),
  beamCharge: (c, o, t) => {
    tone(c, o, t, 'sine', 200, 1600, 1.1, 0.05, 'lin');
    tone(c, o, t, 'triangle', 205, 1620, 1.1, 0.03, 'lin');
  },
  beam: (c, o, t) => {
    noise(c, o, t, 0.9, 0.18, 6000, 1500);
    tone(c, o, t, 'sawtooth', 130, 110, 0.9, 0.06, 'lin');
  },
  stomp: (c, o, t) => blast(c, o, t, { dur: 0.8, gain: 0.08, thump: 70, bright: 700, crackles: 3, wet: 0.3 }),
  flame: (c, o, t) => noise(c, o, t, 0.35, 0.12, 3200, 600),
  roar: (c, o, t) => {
    tone(c, o, t, 'sawtooth', 70, 150, 0.7, 0.09, 'lin');
    tone(c, o, t, 'square', 74, 140, 0.7, 0.05, 'lin');
    noise(c, o, t, 0.8, 0.3, 1200, 200);
  },
  sector: (c, o, t) => {
    tone(c, o, t, 'sine', 150, 3000, 0.8, 0.08);
    noise(c, o, t, 1.2, 0.2, 300, 8000);
    arp(c, o, t + 0.8, [392, 523, 659, 784, 1047], 0.08, 0.05, 'triangle');
  },
};

/** Render one sound offline (for `?debug` listening tests): returns the samples, mono. */
export async function renderOffline(name: SfxName, seconds = 2.5): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 8;
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(comp).connect(ctx.destination);
  const reverb = makeReverb(ctx, 1.6);
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  reverb.connect(wet).connect(comp);
  const prev = fx.reverb;
  fx.reverb = reverb;
  VOICES[name](ctx, master, 0.01);
  fx.reverb = prev;
  const buf = await ctx.startRendering();
  return buf.getChannelData(0);
}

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
      const reverb = makeReverb(this.ctx, 1.6);
      const wet = this.ctx.createGain();
      wet.gain.value = 0.5;
      reverb.connect(wet).connect(comp);
      fx.reverb = reverb;
    }
    const state = this.ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      void this.ctx.resume();
      // Older iOS only really wakes up once something plays inside the gesture.
      const blip = this.ctx.createBufferSource();
      blip.buffer = this.ctx.createBuffer(1, 1, 22050);
      blip.connect(this.ctx.destination);
      blip.start();
    }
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
