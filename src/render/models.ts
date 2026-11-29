/** Every voxel model in the game, built in code from a shared palette. */
import { LOGO_ART, LOGO_COLOURS } from './logoArt';
import { hex, type PaletteEntry, VoxelGrid } from './voxel';

export const PAL = {
  hull: 1,
  steel: 2,
  dark: 3,
  red: 4,
  glass: 5,
  flame: 6,
  gold: 7,
  green: 8,
  greenDark: 9,
  magenta: 10,
  purple: 11,
  eye: 12,
  blue: 13,
  blueDark: 14,
  cyanGlow: 15,
  skin: 16,
  hair: 17,
  pants: 18,
  shirtA: 19,
  shirtB: 20,
  shirtC: 21,
  shirtD: 22,
  white: 23,
  orange: 24,
  bark: 25,
  leaf: 26,
  leafDark: 27,
  crystal: 28,
  logoFace: 29,
  logoSide: 30,
  redGlow: 31,
  pinkGlow: 32,
  // Planet scenery.
  sand: 33,
  sandDark: 34,
  cactus: 35,
  cactusDark: 36,
  bone: 37,
  snow: 38,
  ice: 39,
  iceGlow: 40,
  pine: 41,
  obsidian: 42,
  obsidianHi: 43,
  lava: 44,
  lavaHot: 45,
  shroomCap: 46,
  shroomStem: 47,
  voidFlesh: 48,
  voidDark: 49,
  // Bosses.
  hullDark: 50,
  wormSkin: 51,
  wormPlate: 52,
  wormBelly: 53,
  tooth: 54,
  iron: 55,
  ironDark: 56,
  rust: 57,
  brain: 58,
  brainDark: 59,
  eyeWhite: 60,
  iris: 61,
  pupil: 62,
  tentacle: 63,
  tentacleDark: 64,
  prismCore: 65,
  shard: 66,
  hullMid: 67,
  amberGlow: 68,
} as const;

export const PALETTE: PaletteEntry[] = [];
PALETTE[0] = hex('#000000');
PALETTE[PAL.hull] = hex('#e9edf5');
PALETTE[PAL.steel] = hex('#98a2bb');
PALETTE[PAL.dark] = hex('#454a63');
PALETTE[PAL.red] = hex('#e5412f');
PALETTE[PAL.glass] = hex('#59e2ff', true);
PALETTE[PAL.flame] = hex('#ff9a3a', true);
PALETTE[PAL.gold] = hex('#ffe066', true);
PALETTE[PAL.green] = hex('#5fd94e');
PALETTE[PAL.greenDark] = hex('#2c8a3c');
PALETTE[PAL.magenta] = hex('#e04cd8');
PALETTE[PAL.purple] = hex('#7d2fa6');
PALETTE[PAL.eye] = hex('#ff3b4e', true);
PALETTE[PAL.blue] = hex('#5a7cff');
PALETTE[PAL.blueDark] = hex('#2c3a9e');
PALETTE[PAL.cyanGlow] = hex('#7cfff0', true);
PALETTE[PAL.skin] = hex('#f2b98d');
PALETTE[PAL.hair] = hex('#4a2c1d');
PALETTE[PAL.pants] = hex('#33407a');
PALETTE[PAL.shirtA] = hex('#ff6b8a');
PALETTE[PAL.shirtB] = hex('#ffd24a');
PALETTE[PAL.shirtC] = hex('#52c7ff');
PALETTE[PAL.shirtD] = hex('#ff8f3a');
PALETTE[PAL.white] = hex('#ffffff', true);
PALETTE[PAL.orange] = hex('#ff8a2a');
PALETTE[PAL.bark] = hex('#6b4636');
PALETTE[PAL.leaf] = hex('#3fbf8f');
PALETTE[PAL.leafDark] = hex('#23806a');
PALETTE[PAL.crystal] = hex('#c27bff', true);
PALETTE[PAL.logoFace] = hex('#ffcf4a');
PALETTE[PAL.logoSide] = hex('#e5412f');
PALETTE[PAL.redGlow] = hex('#ff4a3a', true);
PALETTE[PAL.pinkGlow] = hex('#ff7ad9', true);
PALETTE[PAL.sand] = hex('#e2b36b');
PALETTE[PAL.sandDark] = hex('#b9844a');
PALETTE[PAL.cactus] = hex('#4f9a4a');
PALETTE[PAL.cactusDark] = hex('#2f6b3a');
PALETTE[PAL.bone] = hex('#efe6cf');
PALETTE[PAL.snow] = hex('#f4f7ff');
PALETTE[PAL.ice] = hex('#9fdcf5');
PALETTE[PAL.iceGlow] = hex('#bff4ff', true);
PALETTE[PAL.pine] = hex('#2c6a5a');
PALETTE[PAL.obsidian] = hex('#2a2234');
PALETTE[PAL.obsidianHi] = hex('#4a3d5e');
PALETTE[PAL.lava] = hex('#ff6a1a', true);
PALETTE[PAL.lavaHot] = hex('#ffd04a', true);
PALETTE[PAL.shroomCap] = hex('#3fffd2', true);
PALETTE[PAL.shroomStem] = hex('#c9b8ff');
PALETTE[PAL.voidFlesh] = hex('#6b2f8f');
PALETTE[PAL.voidDark] = hex('#2b1640');
PALETTE[PAL.hullDark] = hex('#4a5068');
PALETTE[PAL.wormSkin] = hex('#8d5f9e');
PALETTE[PAL.wormPlate] = hex('#4f3466');
PALETTE[PAL.wormBelly] = hex('#e9c9a0');
PALETTE[PAL.tooth] = hex('#fff4d8');
PALETTE[PAL.iron] = hex('#6a6c7c');
PALETTE[PAL.ironDark] = hex('#383a48');
PALETTE[PAL.rust] = hex('#9a4a2a');
PALETTE[PAL.brain] = hex('#ff8fb8');
PALETTE[PAL.brainDark] = hex('#c0507e');
PALETTE[PAL.eyeWhite] = hex('#fff4f0', true);
PALETTE[PAL.iris] = hex('#ff2a3a', true);
PALETTE[PAL.pupil] = hex('#1a0010');
PALETTE[PAL.tentacle] = hex('#a8407a');
PALETTE[PAL.tentacleDark] = hex('#6b2050');
PALETTE[PAL.prismCore] = hex('#e9fbff', true);
PALETTE[PAL.shard] = hex('#7fd0f5');
PALETTE[PAL.hullMid] = hex('#b7bfd3');
PALETTE[PAL.amberGlow] = hex('#ffb347', true);
// The title wordmark's face colours (scripts/logo.py), its dark-red sides and black backing plate.
const LOGO_BASE = PALETTE.length;
LOGO_COLOURS.forEach((c, i) => (PALETTE[LOGO_BASE + i] = hex(c)));
const LOGO_SIDE = PALETTE.length;
PALETTE[LOGO_SIDE] = hex('#9a2a0c');
PALETTE[LOGO_SIDE + 1] = hex('#6e1a08');
PALETTE[LOGO_SIDE + 2] = hex('#1a0905');

/** The player's ship. Nose points +x. 17 × 7 × 9 voxels. */
export function shipModel(): VoxelGrid {
  const g = new VoxelGrid(18, 7, 9);
  const P = PAL;
  // Fuselage.
  g.box(2, 2, 3, 13, 3, 5, P.hull);
  g.box(14, 2, 3, 15, 3, 5, P.hull);
  g.box(16, 2, 4, 17, 2, 4, P.hull);
  g.box(16, 3, 4, 16, 3, 4, P.hull);
  g.box(3, 1, 3, 12, 1, 5, P.steel);
  // Red stripe down both flanks.
  g.box(4, 3, 3, 13, 3, 3, P.red);
  // Cockpit canopy.
  g.box(9, 4, 4, 12, 4, 4, P.glass);
  g.box(10, 4, 3, 11, 4, 5, P.glass);
  g.box(13, 4, 4, 13, 4, 4, P.hull);
  // Tail fin.
  g.box(2, 4, 4, 4, 4, 4, P.hull);
  g.box(2, 5, 4, 3, 5, 4, P.hull);
  g.box(2, 6, 4, 2, 6, 4, P.red);
  // Wings: swept back, steel with red tips.
  g.box(4, 2, 1, 9, 2, 2, P.steel);
  g.box(5, 2, 0, 7, 2, 0, P.steel);
  g.box(5, 2, 0, 5, 2, 0, P.red);
  g.box(3, 1, 2, 5, 1, 2, P.dark);
  // Engine block + nozzle glow.
  g.box(0, 2, 3, 1, 3, 5, P.dark);
  g.box(0, 2, 4, 0, 3, 4, P.flame);
  return g.mirrorZ();
}

/** Lander: green saucer with a glowing gold dome and four legs. */
export function landerModel(): VoxelGrid {
  const g = new VoxelGrid(11, 9, 11);
  const P = PAL;
  g.ellipsoid(5, 3.5, 5, 5.2, 1.6, 5.2, P.green);
  g.ellipsoid(5, 2.6, 5, 4, 1, 4, P.greenDark);
  g.ellipsoid(5, 5.5, 5, 2.6, 2.4, 2.6, P.gold);
  // Rim lights.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    g.set(Math.round(5 + Math.cos(a) * 5), 3, Math.round(5 + Math.sin(a) * 5), k % 2 ? P.cyanGlow : P.eye);
  }
  // Legs.
  for (const [lx, lz] of [
    [2, 2],
    [8, 2],
    [2, 8],
    [8, 8],
  ]) {
    g.set(lx, 1, lz, P.greenDark);
    g.set(lx + Math.sign(lx - 5), 0, lz + Math.sign(lz - 5), P.dark);
  }
  return g;
}

/** Mutant: a lander gone wrong — spiky, magenta, with a red eye. */
export function mutantModel(): VoxelGrid {
  const g = new VoxelGrid(11, 11, 11);
  const P = PAL;
  g.ellipsoid(5, 5, 5, 3.6, 3, 3.6, P.magenta);
  g.ellipsoid(5, 5, 5, 4.6, 1.2, 4.6, P.purple);
  // Spikes in every direction.
  for (const [x, y, z] of [
    [0, 5, 5],
    [10, 5, 5],
    [5, 5, 0],
    [5, 5, 10],
    [5, 10, 5],
    [5, 0, 5],
    [1, 8, 1],
    [9, 8, 9],
    [1, 2, 9],
    [9, 2, 1],
  ]) {
    g.set(x, y, z, P.purple);
    g.set(Math.round((x + 5) / 2), Math.round((y + 5) / 2), Math.round((z + 5) / 2), P.magenta);
  }
  // Glowing eyes on all four sides so it always stares at you.
  g.box(5, 5, 1, 5, 6, 1, P.eye);
  g.box(5, 5, 9, 5, 6, 9, P.eye);
  g.box(1, 5, 5, 1, 6, 5, P.eye);
  g.box(9, 5, 5, 9, 6, 5, P.eye);
  g.set(5, 8, 5, P.cyanGlow);
  return g;
}

/** Bomber: a heavy tumbling block that lays mines. */
export function bomberModel(): VoxelGrid {
  const g = new VoxelGrid(9, 9, 9);
  const P = PAL;
  g.box(1, 1, 1, 7, 7, 7, P.blue);
  g.box(0, 3, 3, 8, 5, 5, P.blueDark);
  g.box(3, 0, 3, 5, 8, 5, P.blueDark);
  g.box(3, 3, 0, 5, 5, 8, P.blueDark);
  g.box(4, 4, 0, 4, 4, 8, P.flame);
  g.box(0, 4, 4, 8, 4, 4, P.flame);
  g.box(4, 0, 4, 4, 8, 4, P.flame);
  return g;
}

/** Baiter: a fast flat saucer sent when you dawdle. */
export function baiterModel(): VoxelGrid {
  const g = new VoxelGrid(15, 4, 9);
  const P = PAL;
  g.ellipsoid(7, 1.5, 4, 7.2, 1.4, 4.2, P.greenDark);
  g.ellipsoid(7, 2.2, 4, 4, 1.2, 2.4, P.green);
  g.box(1, 1, 4, 13, 1, 4, P.cyanGlow);
  g.box(6, 3, 4, 8, 3, 4, P.eye);
  return g;
}

const SHIRTS = [PAL.shirtA, PAL.shirtB, PAL.shirtC, PAL.shirtD];

/** A human. 5 × 9 × 3 voxels, facing +x. */
export function humanModel(variant: number): VoxelGrid {
  const g = new VoxelGrid(3, 9, 5);
  const P = PAL;
  const shirt = SHIRTS[variant % SHIRTS.length];
  // Built facing +x: z is the width axis.
  g.box(1, 0, 1, 1, 2, 1, P.pants);
  g.box(1, 0, 3, 1, 2, 3, P.pants);
  g.box(0, 3, 1, 2, 5, 3, shirt);
  g.box(1, 3, 0, 1, 5, 0, P.skin);
  g.box(1, 3, 4, 1, 5, 4, P.skin);
  g.box(0, 6, 1, 2, 7, 3, P.skin);
  g.box(0, 8, 1, 2, 8, 3, P.hair);
  g.box(0, 7, 1, 0, 7, 3, P.hair);
  g.set(2, 7, 1, P.dark);
  g.set(2, 7, 3, P.dark);
  return g;
}

/** Alien tree for the scenery: trunk + a lumpy two-tone canopy. */
export function treeModel(seed: number): VoxelGrid {
  const h = 5 + (seed % 3);
  const g = new VoxelGrid(7, h + 6, 7);
  g.box(3, 0, 3, 3, h, 3, PAL.bark);
  g.ellipsoid(3, h + 2, 3, 3.2, 2.6, 3.2, PAL.leafDark);
  g.ellipsoid(3, h + 3, 3, 2.6, 2.2, 2.6, PAL.leaf);
  if (seed % 2) g.set(3, h + 5, 3, PAL.pinkGlow);
  return g;
}

/** Glowing crystal cluster for the scenery. */
export function crystalModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(5, 7, 5);
  g.box(2, 0, 2, 2, 5 + (seed % 2), 2, PAL.crystal);
  g.box(1, 0, 2, 1, 3, 2, PAL.crystal);
  g.box(3, 0, 1, 3, 2 + (seed % 3), 1, PAL.crystal);
  g.box(2, 0, 3, 2, 2, 3, PAL.purple);
  return g;
}

/**
 * The SKYGUARD wordmark in voxels: each letter pixel is a column `depth` deep with its painted
 * colour on the front and dark red behind, standing on a 2-deep black plate that rims the letters
 * like the 2D logo's outline.
 */
export function logoModel(depth = 5): VoxelGrid {
  const h = LOGO_ART.length;
  const w = LOGO_ART[0].length;
  const g = new VoxelGrid(w, h, depth);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const ch = LOGO_ART[r][c];
      const y = h - 1 - r;
      if (ch === '#') {
        g.box(c, y, 0, c, y, 1, LOGO_SIDE + 2);
      } else if (ch !== '.') {
        for (let z = 0; z < depth; z++)
          g.set(
            c,
            y,
            z,
            z === depth - 1 ? LOGO_BASE + ch.charCodeAt(0) - 97 : z >= depth - 3 ? LOGO_SIDE : LOGO_SIDE + 1,
          );
      }
    }
  return g;
}

/**
 * Voxel letters built from a bitmap font: every lit pixel becomes a column `depth` voxels deep,
 * gold face with a red back (the 3D logo on the title screen).
 */
export function textModel(rows: string[], depth: number): VoxelGrid {
  const w = rows[0].length;
  const h = rows.length;
  const g = new VoxelGrid(w, h, depth);
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      if (rows[r][c] !== '#') continue;
      for (let z = 0; z < depth; z++) g.set(c, h - 1 - r, z, z === depth - 1 ? PAL.logoFace : PAL.logoSide);
    }
  return g;
}
