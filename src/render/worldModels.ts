/** Scenery for each planet: the two kinds of thing behind the lane and the bits on the foreground strip. */
import { PAL, crystalModel, treeModel } from './models';
import { VoxelGrid } from './voxel';

export function cactusModel(seed: number): VoxelGrid {
  const h = 6 + (seed % 4);
  const g = new VoxelGrid(7, h + 1, 3);
  g.box(3, 0, 1, 3, h, 1, PAL.cactus);
  g.set(3, h, 1, PAL.cactusDark);
  // Arms.
  const a = 2 + (seed % 2);
  g.box(1, a, 1, 2, a, 1, PAL.cactus);
  g.box(1, a, 1, 1, a + 3, 1, PAL.cactus);
  if (seed % 3) {
    const b = 3 + (seed % 3);
    g.box(4, b, 1, 5, b, 1, PAL.cactusDark);
    g.box(5, b, 1, 5, b + 2, 1, PAL.cactus);
  }
  if (seed % 5 === 0) g.set(3, h, 1, PAL.pinkGlow);
  return g;
}

export function boulderModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(7, 7, 6);
  g.ellipsoid(3, 2, 3, 3.2, 2.2, 2.6, PAL.sandDark);
  g.ellipsoid(3 + (seed % 2), 4.5, 3, 2, 1.6, 1.8, PAL.sand);
  return g;
}

export function boneModel(seed: number): VoxelGrid {
  // A half-buried ribcage.
  const g = new VoxelGrid(8, 5, 5);
  g.box(0, 0, 2, 7, 0, 2, PAL.bone);
  for (let x = 1; x < 7; x += 2) {
    const h = 2 + ((x + seed) % 3);
    g.box(x, 0, 0, x, h, 0, PAL.bone);
    g.box(x, 0, 4, x, h, 4, PAL.bone);
    g.set(x, h, 1, PAL.bone);
    g.set(x, h, 3, PAL.bone);
  }
  return g;
}

export function pineModel(seed: number): VoxelGrid {
  const h = 7 + (seed % 3);
  const g = new VoxelGrid(7, h + 3, 7);
  g.box(3, 0, 3, 3, 2, 3, PAL.bark);
  for (let y = 2; y <= h + 1; y++) {
    const r = Math.max(0.6, ((h + 2 - y) / h) * 3.2);
    g.ellipsoid(3, y, 3, r, 0.6, r, PAL.pine);
  }
  // Snow on the tiers.
  g.paint((x, y, z) => g.get(x, y + 1, z) === 0 && (y + x + z) % 3 !== 0, PAL.snow);
  g.set(3, h + 2, 3, PAL.snow);
  return g;
}

export function iceSpikeModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(5, 10, 5);
  const h = 6 + (seed % 4);
  g.box(2, 0, 2, 2, h, 2, PAL.iceGlow);
  g.box(1, 0, 2, 1, h - 3, 2, PAL.ice);
  g.box(3, 0, 1, 3, Math.max(2, h - 4), 1, PAL.ice);
  g.box(2, 0, 3, 2, 2, 3, PAL.ice);
  return g;
}

export function iceChunkModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(5, 4, 4);
  g.box(0, 0, 0, 3 + (seed % 2), 1, 3, PAL.ice);
  g.box(1, 2, 1, 2, 2 + (seed % 2), 2, PAL.snow);
  return g;
}

export function obsidianModel(seed: number): VoxelGrid {
  const h = 6 + (seed % 5);
  const g = new VoxelGrid(5, h + 1, 5);
  for (let y = 0; y <= h; y++) {
    const r = Math.max(0.5, 2.3 * (1 - y / (h + 1)));
    g.ellipsoid(2, y, 2, r, 0.6, r, y % 3 === 0 ? PAL.obsidianHi : PAL.obsidian);
  }
  // A glowing crack up one side.
  for (let y = 1; y < h - 1; y += 2) g.set(seed % 2 ? 1 : 3, y, 2, PAL.lava);
  return g;
}

export function ventModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(7, 5, 7);
  g.ellipsoid(3, 0.5, 3, 3.3, 2.4, 3.3, PAL.obsidian);
  g.ellipsoid(3, 1.5, 3, 2.2, 2.2, 2.2, PAL.obsidianHi);
  g.box(2, 2, 2, 4, 3, 4, 0);
  g.box(3, 2, 3, 3, 3, 3, seed % 2 ? PAL.lavaHot : PAL.lava);
  g.box(2, 2, 3, 4, 2, 3, PAL.lava);
  return g;
}

export function emberRockModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(4, 3, 4);
  g.box(0, 0, 0, 3, 1, 3, PAL.obsidian);
  g.set(1 + (seed % 2), 1, 1, PAL.lava);
  g.set(1, 2, 2, PAL.obsidianHi);
  return g;
}

export function mushroomModel(seed: number): VoxelGrid {
  const h = 4 + (seed % 4);
  const g = new VoxelGrid(9, h + 4, 9);
  g.box(4, 0, 4, 4, h, 4, PAL.shroomStem);
  g.ellipsoid(4, h + 1, 4, 4, 1.8, 4, PAL.voidFlesh);
  g.ellipsoid(4, h + 0.4, 4, 3.2, 0.8, 3.2, 0);
  // Glowing spots under and on the cap.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + seed;
    g.set(Math.round(4 + Math.cos(a) * 3), h + 1, Math.round(4 + Math.sin(a) * 3), PAL.shroomCap);
  }
  g.set(4, h + 2, 4, PAL.shroomCap);
  return g;
}

export function tendrilModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(7, 12, 7);
  let x = 3;
  let z = 3;
  const h = 7 + (seed % 5);
  for (let y = 0; y < h; y++) {
    g.set(x, y, z, y < 2 ? PAL.voidDark : PAL.voidFlesh);
    if (y % 3 === 2) x = Math.max(1, Math.min(5, x + ((seed + y) % 3) - 1));
    if (y % 4 === 3) z = Math.max(1, Math.min(5, z + ((seed + y) % 2 ? 1 : -1)));
  }
  g.set(x, h, z, PAL.pinkGlow);
  g.set(x, h + 1, z, PAL.shroomCap);
  return g;
}

export function podModel(seed: number): VoxelGrid {
  const g = new VoxelGrid(5, 5, 5);
  g.ellipsoid(2, 1.6, 2, 2, 1.8, 2, PAL.voidFlesh);
  g.set(2, 3 + (seed % 2), 2, PAL.shroomCap);
  g.set(1, 2, 3, PAL.shroomCap);
  return g;
}

export { crystalModel, treeModel };
