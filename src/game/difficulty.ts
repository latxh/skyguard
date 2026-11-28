/** Difficulty levels: one table of knobs the rules multiply in. Medium is the original tuning. */

export type Difficulty = 'easy' | 'medium' | 'hard';

export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export interface DifficultyRules {
  label: string;
  lives: number;
  bombs: number;
  /** Landers per wave ×. */
  landers: number;
  /** Seconds between lander drops. */
  spawnGap: number;
  /** Enemy flying speed ×. */
  speed: number;
  /** How fast a lander carries a human up ×. */
  lift: number;
  /** Seconds a fresh lander cruises before hunting ×. */
  hunt: number;
  /** Enemy shots per second ×. */
  fire: number;
  /** Enemy bullet speed ×. */
  bullet: number;
  /** How far ahead enemies aim at a moving ship (0 = straight at you). */
  lead: number;
  /** Bomber mine drops per second ×. */
  mines: number;
  /** Seconds into a wave before the first baiter. */
  baiter: number;
  /** A human falling from up to this high lands safely. */
  safeFall: number;
  /** Fall speed of a dropped human ×. */
  fall: number;
  /** How close the ship must get to catch a falling human. */
  catch: number;
  /** Ship hit box ×. */
  hitbox: number;
  /** Seconds of invulnerability after respawning. */
  invuln: number;
  /** Boss hit points ×. */
  bossHp: number;
}

export const RULES: Record<Difficulty, DifficultyRules> = {
  easy: {
    label: 'EASY',
    lives: 5,
    bombs: 5,
    landers: 0.6,
    spawnGap: 13,
    speed: 0.7,
    lift: 0.65,
    hunt: 1.8,
    fire: 0.35,
    bullet: 0.7,
    lead: 0,
    mines: 0.5,
    baiter: 90,
    safeFall: 75,
    fall: 0.7,
    catch: 15,
    hitbox: 0.75,
    invuln: 3.5,
    bossHp: 0.6,
  },
  medium: {
    label: 'MEDIUM',
    lives: 3,
    bombs: 3,
    landers: 1,
    spawnGap: 9,
    speed: 1,
    lift: 1,
    hunt: 1,
    fire: 1,
    bullet: 1,
    lead: 0.35,
    mines: 1,
    baiter: 45,
    safeFall: 40,
    fall: 1,
    catch: 10,
    hitbox: 1,
    invuln: 2.5,
    bossHp: 1,
  },
  hard: {
    label: 'HARD',
    lives: 3,
    bombs: 2,
    landers: 1.3,
    spawnGap: 7,
    speed: 1.15,
    lift: 1.3,
    hunt: 0.55,
    fire: 1.5,
    bullet: 1.2,
    lead: 0.55,
    mines: 1.4,
    baiter: 30,
    safeFall: 28,
    fall: 1.15,
    catch: 9,
    hitbox: 1.1,
    invuln: 2,
    bossHp: 1.3,
  },
};

export function isDifficulty(v: unknown): v is Difficulty {
  return v === 'easy' || v === 'medium' || v === 'hard';
}
