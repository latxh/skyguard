/** Voxel models for the bosses (built in code, like every other model). */
import { PAL } from './models';
import { VoxelGrid } from './voxel';

/** Voxel sizes for the boss meshes (world units per voxel). */
export const BOSS_VOXEL = {
  mothership: 1.25,
  worm: 1.1,
  prism: 1.15,
  walker: 1.15,
  hive: 1.0,
};

/**
 * The Mothership: a huge saucer battleship. 60 × 18 × 38 voxels, centred on its middle.
 * Five turrets along the front of the belly line up with the rules' turret positions.
 */
export function mothershipModel(): VoxelGrid {
  const g = new VoxelGrid(60, 18, 38);
  const P = PAL;
  const cx = 29.5;
  const cz = 18.5;
  // Underside, main disc, upper deck.
  g.ellipsoid(cx, 7, cz, 25, 2.6, 15.5, P.hullDark);
  g.ellipsoid(cx, 9, cz, 29.5, 2.2, 18.5, P.hullMid);
  g.ellipsoid(cx, 10.5, cz, 24, 1.6, 15, P.hull);
  // Panel lines radiating out.
  g.paint((x, y, z) => {
    const a = Math.atan2(z - cz, (x - cx) * 0.62);
    return y >= 9 && Math.abs(Math.sin(a * 6)) < 0.12;
  }, P.steel);
  // A running band of lights round the rim.
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(a) * 29.2);
    const z = Math.round(cz + Math.sin(a) * 18.2);
    g.set(x, 9, z, k % 3 === 0 ? P.redGlow : P.amberGlow);
  }
  // Bridge dome with a glass band and antennae.
  g.ellipsoid(cx, 12.5, cz, 11, 4.2, 9, P.hullMid);
  g.ellipsoid(cx, 13.5, cz, 9.5, 2.2, 7.8, P.glass);
  g.ellipsoid(cx, 15, cz, 7, 1.6, 5.5, P.hull);
  g.box(29, 16, 18, 30, 17, 19, P.steel);
  g.set(29, 17, 18, P.redGlow);
  g.box(20, 14, 18, 20, 16, 18, P.steel);
  g.set(20, 16, 18, P.cyanGlow);
  g.box(39, 14, 19, 39, 16, 19, P.steel);
  g.set(39, 16, 19, P.cyanGlow);
  // The glowing belly (its weak spot).
  g.ellipsoid(cx, 4.5, cz, 7.5, 2.4, 6.5, P.dark);
  g.ellipsoid(cx, 3.6, cz, 6, 1.8, 5, P.cyanGlow);
  g.set(29, 2, 18, P.white);
  g.set(30, 2, 19, P.white);
  // Turrets under the front and back of the rim.
  for (const dx of [-27, -13.5, 0, 13.5, 27]) {
    const x = Math.round(cx + dx / 1.25);
    for (const z of [Math.round(cz + 11), Math.round(cz - 11)]) {
      g.box(x - 1, 5, z - 1, x + 1, 6, z + 1, P.dark);
      g.box(x, 4, z, x, 4, z, P.eye);
    }
  }
  // Engine glows on the back half.
  g.box(2, 8, 15, 3, 9, 22, P.flame);
  g.box(56, 8, 15, 57, 9, 22, P.flame);
  return g;
}

/** Dune Worm head: armoured, with an open ring of teeth. Faces +x. 14 × 13 × 11. */
export function wormHeadModel(): VoxelGrid {
  const g = new VoxelGrid(14, 13, 11);
  const P = PAL;
  g.ellipsoid(6, 6, 5, 6.2, 5.6, 5, P.wormSkin);
  g.ellipsoid(5, 8.5, 5, 5.5, 3.2, 4.2, P.wormPlate);
  g.ellipsoid(6, 3, 5, 5, 2.4, 3.6, P.wormBelly);
  // Mouth: a hollow ring with teeth pointing in.
  g.ellipsoid(12, 6, 5, 2.6, 3.6, 3.6, 0);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    g.set(11, Math.round(6 + Math.sin(a) * 3.2), Math.round(5 + Math.cos(a) * 3.2), P.tooth);
    g.set(12, Math.round(6 + Math.sin(a) * 2.2), Math.round(5 + Math.cos(a) * 2.2), P.tooth);
  }
  g.box(11, 5, 4, 11, 7, 6, P.redGlow);
  // Eyes and horn ridges.
  g.set(8, 9, 1, P.eye);
  g.set(8, 9, 9, P.eye);
  for (let x = 1; x < 9; x += 2) g.set(x, 11, 5, P.tooth);
  return g;
}

/** Dune Worm body ring. 9 × 9 × 9. */
export function wormSegModel(tail = false): VoxelGrid {
  const g = new VoxelGrid(9, 9, 9);
  const P = PAL;
  const r = tail ? 3 : 4.3;
  g.ellipsoid(4, 4, 4, r, r, r, P.wormSkin);
  g.ellipsoid(4, 5.2, 4, r * 0.95, r * 0.7, r * 0.9, P.wormPlate);
  g.ellipsoid(4, 2.6, 4, r * 0.8, r * 0.5, r * 0.7, P.wormBelly);
  if (!tail) {
    g.paint((x) => x === 4, P.wormSkin);
    g.set(4, 8, 4, P.tooth);
    g.set(4, 8, 3, P.tooth);
  }
  return g;
}

/** The Prism's core: a tall double pyramid of glowing ice. 11 × 21 × 11. */
export function prismCoreModel(): VoxelGrid {
  const g = new VoxelGrid(11, 21, 11);
  for (let y = 0; y < 21; y++) {
    const r = 5.4 * (1 - Math.abs(y - 10) / 10.6);
    for (let z = 0; z < 11; z++)
      for (let x = 0; x < 11; x++) {
        const d = Math.abs(x - 5) + Math.abs(z - 5);
        if (d <= r) g.set(x, y, z, d <= r - 1.6 ? PAL.prismCore : (x + y + z) % 4 ? PAL.shard : PAL.iceGlow);
      }
  }
  return g;
}

/** An orbiting shard. 5 × 9 × 5. */
export function prismShardModel(): VoxelGrid {
  const g = new VoxelGrid(5, 9, 5);
  for (let y = 0; y < 9; y++) {
    const r = 2.4 * (1 - Math.abs(y - 4) / 4.6);
    for (let z = 0; z < 5; z++)
      for (let x = 0; x < 5; x++) {
        const d = Math.abs(x - 2) + Math.abs(z - 2);
        if (d <= r) g.set(x, y, z, d === 0 ? PAL.iceGlow : PAL.shard);
      }
  }
  return g;
}

/**
 * The Forge Walker's body: armour plates above and below a furnace band that glows all the way
 * round. Faces +x. 30 × 24 × 22, pivot at the bottom (world y 33.5 when standing).
 */
export function walkerBodyModel(): VoxelGrid {
  const g = new VoxelGrid(30, 24, 22);
  const P = PAL;
  // Lower armour (hips).
  g.box(2, 0, 3, 27, 4, 18, P.ironDark);
  g.box(3, 1, 2, 26, 3, 19, P.rust);
  // Furnace band.
  g.box(1, 5, 2, 28, 10, 19, P.lava);
  g.box(2, 6, 2, 27, 9, 19, P.lavaHot);
  // Grille bars over the furnace.
  for (let x = 2; x < 28; x += 3) g.box(x, 5, 1, x, 10, 20, P.ironDark);
  for (let z = 3; z < 19; z += 3) {
    g.box(0, 5, z, 0, 10, z, P.ironDark);
    g.box(29, 5, z, 29, 10, z, P.ironDark);
  }
  // Upper armour.
  g.box(1, 11, 2, 28, 19, 19, P.iron);
  g.box(3, 19, 4, 26, 21, 17, P.iron);
  g.box(0, 12, 1, 29, 13, 20, P.ironDark);
  g.box(0, 16, 1, 29, 16, 20, P.rust);
  // Rivets.
  g.paint((x, y, z) => (y === 14 || y === 18) && (x + z) % 4 === 0, P.steel);
  // Smokestacks at the back.
  g.box(3, 19, 5, 5, 23, 7, P.ironDark);
  g.box(3, 19, 14, 5, 23, 16, P.ironDark);
  g.set(4, 23, 6, P.flame);
  g.set(4, 23, 15, P.flame);
  // A visor at the front.
  g.box(27, 14, 7, 29, 15, 14, P.eye);
  return g;
}

/** One leg bone (thigh or shin): 6 × 16 × 6, centred. */
export function walkerLegModel(shin: boolean): VoxelGrid {
  const g = new VoxelGrid(6, 16, 6);
  const P = PAL;
  g.box(1, 1, 1, 4, 14, 4, shin ? P.ironDark : P.iron);
  g.box(0, 0, 0, 5, 2, 5, P.ironDark);
  g.box(0, 13, 0, 5, 15, 5, P.ironDark);
  g.box(2, 4, 0, 3, 11, 0, P.rust);
  g.box(2, 4, 5, 3, 11, 5, P.rust);
  if (shin) g.box(2, 6, 0, 3, 7, 0, P.lava);
  return g;
}

export function walkerFootModel(): VoxelGrid {
  const g = new VoxelGrid(12, 3, 8);
  g.box(0, 0, 0, 11, 1, 7, PAL.ironDark);
  g.box(2, 2, 2, 9, 2, 5, PAL.iron);
  g.box(11, 0, 1, 11, 0, 6, PAL.rust);
  return g;
}

/** Head cannon, barrel along +x. 12 × 7 × 7. */
export function walkerCannonModel(): VoxelGrid {
  const g = new VoxelGrid(12, 7, 7);
  const P = PAL;
  g.box(0, 0, 0, 6, 6, 6, P.iron);
  g.box(1, 5, 1, 5, 6, 5, P.ironDark);
  g.box(6, 2, 2, 11, 4, 4, P.ironDark);
  g.set(11, 3, 3, P.lavaHot);
  g.box(4, 3, 0, 5, 4, 0, P.eye);
  g.box(4, 3, 6, 5, 4, 6, P.eye);
  return g;
}

/** The Hive Mind: a huge folded brain with an eye socket at the front. 38 × 30 × 30. */
export function brainModel(): VoxelGrid {
  const g = new VoxelGrid(38, 30, 30);
  const P = PAL;
  g.ellipsoid(18.5, 16, 14.5, 18.5, 13, 14.5, P.brain);
  // Folds.
  g.paint((x, y, z) => {
    const f = Math.sin(x * 0.7 + Math.sin(z * 0.5) * 2) + Math.sin(y * 0.9 + Math.sin(x * 0.4) * 1.6);
    return Math.abs(f) < 0.28;
  }, P.brainDark);
  // The split between the halves.
  g.paint((x, y) => Math.abs(x - 18.5) < 0.8 && y > 14, P.brainDark);
  // Fleshy underside where the tentacles hang.
  g.paint((_x, y) => y < 8, P.tentacle);
  g.paint((x, y, z) => y < 6 && (x + z) % 3 === 0, P.tentacleDark);
  // Eye socket (the eye itself is a separate mesh) and veins glowing on top.
  g.ellipsoid(18.5, 15, 29, 7, 6, 3, P.tentacleDark);
  g.paint((x, y, z) => y > 26 && (x * 7 + z * 3) % 11 === 0, P.pinkGlow);
  return g;
}

/** The eye, looking out towards +z. 13 × 13 × 7. */
export function eyeModel(): VoxelGrid {
  const g = new VoxelGrid(13, 13, 7);
  const P = PAL;
  g.ellipsoid(6, 6, 3, 6, 6, 3.4, P.eyeWhite);
  g.ellipsoid(6, 6, 6, 3.4, 3.4, 1.2, P.iris);
  g.ellipsoid(6, 6, 6.5, 1.6, 2.4, 1, P.pupil);
  g.set(4, 8, 6, P.white);
  return g;
}

export function tentacleModel(): VoxelGrid {
  const g = new VoxelGrid(5, 5, 5);
  g.ellipsoid(2, 2, 2, 2.4, 2.4, 2.4, PAL.tentacle);
  g.set(2, 2, 4, PAL.pinkGlow);
  g.set(0, 3, 2, PAL.tentacleDark);
  g.set(4, 1, 2, PAL.tentacleDark);
  return g;
}
