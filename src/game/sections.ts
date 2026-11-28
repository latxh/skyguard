/**
 * The campaign: every five waves the ship jumps to a new planet with its own look, and the fifth
 * wave of each planet is a boss fight. After the last planet the tour starts over, tougher.
 */

export type ThemeId = 'verdant' | 'dunes' | 'glacier' | 'magma' | 'void';
export type BossKind = 'mothership' | 'sandworm' | 'prism' | 'walker' | 'hive';

export interface Section {
  theme: ThemeId;
  /** Planet name on the arrival banner. */
  name: string;
  boss: BossKind;
  bossName: string;
  /** One-line hint under the boss warning. */
  bossHint: string;
}

export const SECTIONS: Section[] = [
  {
    theme: 'verdant',
    name: 'VERDANT VALE',
    boss: 'mothership',
    bossName: 'THE MOTHERSHIP',
    bossHint: 'KEEP SHOOTING  IT FIRES IN ALL DIRECTIONS',
  },
  {
    theme: 'dunes',
    name: 'SCORCHED DUNES',
    boss: 'sandworm',
    bossName: 'THE DUNE WORM',
    bossHint: 'AIM FOR THE HEAD  WATCH THE SAND',
  },
  {
    theme: 'glacier',
    name: 'FROZEN REACH',
    boss: 'prism',
    bossName: 'THE PRISM',
    bossHint: 'BREAK THE SHARDS  THEN THE CORE',
  },
  {
    theme: 'magma',
    name: 'MAGMA FORGE',
    boss: 'walker',
    bossName: 'THE FORGE WALKER',
    bossHint: 'HIT THE GLOWING FURNACE',
  },
  {
    theme: 'void',
    name: 'THE HIVE',
    boss: 'hive',
    bossName: 'THE HIVE MIND',
    bossHint: 'SHOOT THE EYE WHILE IT IS OPEN',
  },
];

export const WAVES_PER_SECTION = 5;

/** Which planet a wave is on (0-based, wraps round the tour). */
export function sectionIndex(wave: number): number {
  return Math.floor(Math.max(0, wave - 1) / WAVES_PER_SECTION) % SECTIONS.length;
}

export function sectionOf(wave: number): Section {
  return SECTIONS[sectionIndex(wave)];
}

/** How many times the whole tour has been completed before this wave (0 the first time round). */
export function loopOf(wave: number): number {
  return Math.floor(Math.max(0, wave - 1) / (WAVES_PER_SECTION * SECTIONS.length));
}

/** The last wave of every planet is a boss fight. */
export function isBossWave(wave: number): boolean {
  return wave > 0 && wave % WAVES_PER_SECTION === 0;
}

/** First wave on a planet (a jump to a new world, with fresh humans). */
export function isFirstWaveOfSection(wave: number): boolean {
  return wave > 0 && (wave - 1) % WAVES_PER_SECTION === 0;
}

/** Sector number shown to the player (1-based, keeps counting past the first tour). */
export function sectorNumber(wave: number): number {
  return Math.floor(Math.max(0, wave - 1) / WAVES_PER_SECTION) + 1;
}
