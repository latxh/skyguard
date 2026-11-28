/** Voxel debris: explosions, sparks, engine trails. Plain arrays, pooled. */
import { deltaX, wrapX } from '../game/world';
import type { BoxList } from './gl';

const MAX = 6000;

export class Particles {
  private n = 0;
  private x = new Float32Array(MAX);
  private y = new Float32Array(MAX);
  private z = new Float32Array(MAX);
  private vx = new Float32Array(MAX);
  private vy = new Float32Array(MAX);
  private vz = new Float32Array(MAX);
  private life = new Float32Array(MAX);
  private max = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private col = new Float32Array(MAX * 4);
  private grav = new Float32Array(MAX);

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    rgb: number[],
    emissive: number,
    gravity = 60,
  ): void {
    let i = this.n;
    if (i >= MAX) i = Math.floor(Math.random() * MAX);
    else this.n++;
    this.x[i] = wrapX(x);
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.life[i] = life;
    this.max[i] = life;
    this.size[i] = size;
    this.col[i * 4] = rgb[0];
    this.col[i * 4 + 1] = rgb[1];
    this.col[i * 4 + 2] = rgb[2];
    this.col[i * 4 + 3] = emissive;
    this.grav[i] = gravity;
  }

  /** A spherical burst of chunky debris in the given colours. */
  burst(
    x: number,
    y: number,
    colors: number[][],
    count: number,
    speed: number,
    size = 1.4,
    life = 1.2,
  ): void {
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const s = speed * (0.35 + Math.random() * 0.65);
      const r = Math.sqrt(1 - u * u);
      const c = colors[k % colors.length];
      this.spawn(
        x,
        y,
        0,
        Math.cos(a) * r * s,
        u * s + speed * 0.25,
        Math.sin(a) * r * s * 0.7,
        life * (0.5 + Math.random() * 0.8),
        size * (0.6 + Math.random() * 0.8),
        c,
        k % 4 === 0 ? 1 : 0,
      );
    }
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.kill(i);
        continue;
      }
      this.vy[i] -= this.grav[i] * dt;
      this.x[i] = wrapX(this.x[i] + this.vx[i] * dt);
      this.y[i] += this.vy[i] * dt;
      this.z[i] += this.vz[i] * dt;
      // Bounce on the ground plane (only over the land strip).
      if (this.y[i] < 0 && this.z[i] > -200 && this.z[i] < 33) {
        this.y[i] = 0;
        this.vy[i] *= -0.35;
        this.vx[i] *= 0.6;
        this.vz[i] *= 0.6;
      }
      const drag = Math.exp(-0.8 * dt);
      this.vx[i] *= drag;
      this.vz[i] *= drag;
      i++;
    }
  }

  private kill(i: number): void {
    const j = --this.n;
    if (i === j) return;
    this.x[i] = this.x[j];
    this.y[i] = this.y[j];
    this.z[i] = this.z[j];
    this.vx[i] = this.vx[j];
    this.vy[i] = this.vy[j];
    this.vz[i] = this.vz[j];
    this.life[i] = this.life[j];
    this.max[i] = this.max[j];
    this.size[i] = this.size[j];
    this.grav[i] = this.grav[j];
    for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[j * 4 + k];
  }

  clear(): void {
    this.n = 0;
  }

  write(out: BoxList, camX: number): void {
    for (let i = 0; i < this.n; i++) {
      const f = Math.min(1, (this.life[i] / this.max[i]) * 2.2);
      const s = this.size[i] * f;
      if (s < 0.25) continue;
      out.push(
        camX + deltaX(camX, this.x[i]),
        this.y[i],
        this.z[i],
        s,
        s,
        s,
        this.col[i * 4],
        this.col[i * 4 + 1],
        this.col[i * 4 + 2],
        this.col[i * 4 + 3],
      );
    }
  }
}
