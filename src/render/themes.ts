/** The look of each planet: ground colours, scenery, sky, light, fog and sea. */
import type { ThemeId } from '../game/sections';
import type { TerrainStyle } from '../game/terrain';
import {
  boneModel,
  boulderModel,
  cactusModel,
  crystalModel,
  emberRockModel,
  iceChunkModel,
  iceSpikeModel,
  mushroomModel,
  obsidianModel,
  pineModel,
  podModel,
  tendrilModel,
  treeModel,
  ventModel,
} from './worldModels';
import { hex, type VoxelGrid } from './voxel';

type RGB = [number, number, number];
const c = (h: string): RGB => hex(h).rgb;

export interface GroundColours {
  grassA: RGB;
  grassB: RGB;
  path: RGB;
  pathB: RGB;
  dirtA: RGB;
  dirtB: RGB;
  bedrock: RGB;
  rockA: RGB;
  rockB: RGB;
  rockTop: RGB;
  high: RGB;
  snow: RGB;
  pebble: RGB;
  /** Glowing basin floor (lava), when the terrain has basins. */
  basin?: RGB;
}

export interface DecorKind {
  model: (seed: number) => VoxelGrid;
  size: number;
}

export interface Theme {
  id: ThemeId;
  seed: number;
  terrain: TerrainStyle;
  ground: GroundColours;
  decor: { a: DecorKind; b: DecorKind; c: DecorKind };
  sky: {
    top: RGB;
    mid: RGB;
    low: RGB;
    planetA: RGB;
    planetB: RGB;
    /** Ring colour, or null for no ring. */
    ring: RGB | null;
    moon: RGB;
    /** 0 none, 1 desert sun, 2 aurora, 3 embers, 4 nebula. */
    fx: number;
  };
  fog: RGB;
  light: { hemi: RGB; base: RGB; sun: RGB };
  sea: { deep: RGB; mid: RGB; foam: RGB; glow: boolean; foamGlow: boolean };
  /** Scanner skyline colour. */
  scanner: string;
}

export const THEMES: Theme[] = [
  {
    id: 'verdant',
    seed: 7,
    terrain: { mountains: 40, ridgePow: 1.35, hills: 4 },
    ground: {
      grassA: c('#3f9a54'),
      grassB: c('#378a4b'),
      path: c('#a58257'),
      pathB: c('#977650'),
      dirtA: c('#6e4c37'),
      dirtB: c('#5e3f2f'),
      bedrock: c('#3b2a33'),
      rockA: c('#6d5c92'),
      rockB: c('#5f5084'),
      rockTop: c('#8a7bb5'),
      high: c('#a99ad0'),
      snow: c('#ece6ff'),
      pebble: c('#8f87a8'),
    },
    decor: {
      a: { model: treeModel, size: 1.5 },
      b: { model: crystalModel, size: 1.1 },
      c: { model: crystalModel, size: 1.1 },
    },
    sky: {
      top: [0.035, 0.02, 0.11],
      mid: [0.16, 0.07, 0.3],
      low: [0.62, 0.25, 0.52],
      planetA: [0.95, 0.55, 0.42],
      planetB: [0.75, 0.32, 0.45],
      ring: [0.95, 0.72, 0.62],
      moon: [0.86, 0.84, 0.95],
      fx: 0,
    },
    fog: c('#6a4294'),
    light: { hemi: [0.22, 0.2, 0.42], base: [0.16, 0.12, 0.2], sun: [1, 0.86, 0.74] },
    sea: { deep: c('#2b4f8f'), mid: c('#335c9e'), foam: c('#7fa6dd'), glow: false, foamGlow: false },
    scanner: '#4a3d76',
  },
  {
    id: 'dunes',
    seed: 19,
    terrain: { mountains: 26, ridgePow: 1.1, hills: 6, dunes: true, terrace: 5 },
    ground: {
      grassA: c('#d9a55e'),
      grassB: c('#cf9a55'),
      path: c('#b98a52'),
      pathB: c('#a97b47'),
      dirtA: c('#a8703f'),
      dirtB: c('#925f35'),
      bedrock: c('#5a3424'),
      rockA: c('#c0714a'),
      rockB: c('#a95f3d'),
      rockTop: c('#e0a36a'),
      high: c('#eab27c'),
      snow: c('#f6dcb0'),
      pebble: c('#b48a64'),
    },
    decor: {
      a: { model: cactusModel, size: 1.4 },
      b: { model: boulderModel, size: 1.3 },
      c: { model: boneModel, size: 1.1 },
    },
    sky: {
      top: [0.14, 0.06, 0.16],
      mid: [0.58, 0.24, 0.2],
      low: [1.0, 0.64, 0.32],
      planetA: [0.92, 0.86, 0.76],
      planetB: [0.72, 0.62, 0.55],
      ring: null,
      moon: [1, 0.92, 0.72],
      fx: 1,
    },
    fog: c('#b8683e'),
    light: { hemi: [0.36, 0.25, 0.2], base: [0.2, 0.12, 0.1], sun: [1.05, 0.86, 0.6] },
    sea: { deep: c('#c48a4a'), mid: c('#b57c40'), foam: c('#e8c08a'), glow: false, foamGlow: false },
    scanner: '#8a5a3a',
  },
  {
    id: 'glacier',
    seed: 31,
    terrain: { mountains: 58, ridgePow: 2.0, hills: 3 },
    ground: {
      grassA: c('#e8eef8'),
      grassB: c('#dce6f4'),
      path: c('#b8c8e0'),
      pathB: c('#a9bbd6'),
      dirtA: c('#8aa0c0'),
      dirtB: c('#7a90b2'),
      bedrock: c('#3c4a6a'),
      rockA: c('#6f84b0'),
      rockB: c('#5f749f'),
      rockTop: c('#c9d8f0'),
      high: c('#e6eeff'),
      snow: c('#ffffff'),
      pebble: c('#a7bbd8'),
    },
    decor: {
      a: { model: pineModel, size: 1.4 },
      b: { model: iceSpikeModel, size: 1.2 },
      c: { model: iceChunkModel, size: 1.1 },
    },
    sky: {
      top: [0.01, 0.03, 0.08],
      mid: [0.05, 0.12, 0.26],
      low: [0.32, 0.56, 0.72],
      planetA: [0.78, 0.88, 1.0],
      planetB: [0.5, 0.6, 0.86],
      ring: [0.82, 0.92, 1.0],
      moon: [0.92, 0.96, 1],
      fx: 2,
    },
    fog: c('#5a7aa8'),
    light: { hemi: [0.26, 0.31, 0.46], base: [0.15, 0.18, 0.26], sun: [0.92, 0.96, 1.04] },
    sea: { deep: c('#1d4f7a'), mid: c('#2a6492'), foam: c('#e8f4ff'), glow: false, foamGlow: false },
    scanner: '#5a74a0',
  },
  {
    id: 'magma',
    seed: 43,
    terrain: { mountains: 38, ridgePow: 1.6, hills: 3, basins: 0.36 },
    ground: {
      grassA: c('#3a2e36'),
      grassB: c('#332830'),
      path: c('#5a4038'),
      pathB: c('#4e372f'),
      dirtA: c('#3a2422'),
      dirtB: c('#2e1c1b'),
      bedrock: c('#1a1014'),
      rockA: c('#4a3442'),
      rockB: c('#3e2c38'),
      rockTop: c('#5e4452'),
      high: c('#6e5060'),
      snow: c('#8a5a4a'),
      pebble: c('#50404a'),
      basin: c('#ff6a1a'),
    },
    decor: {
      a: { model: obsidianModel, size: 1.4 },
      b: { model: ventModel, size: 1.3 },
      c: { model: emberRockModel, size: 1.1 },
    },
    sky: {
      top: [0.06, 0.01, 0.02],
      mid: [0.26, 0.04, 0.05],
      low: [0.86, 0.26, 0.08],
      planetA: [0.62, 0.13, 0.08],
      planetB: [0.36, 0.05, 0.05],
      ring: null,
      moon: [1.0, 0.62, 0.4],
      fx: 3,
    },
    fog: c('#5a1e1a'),
    light: { hemi: [0.3, 0.13, 0.11], base: [0.19, 0.09, 0.09], sun: [1.1, 0.62, 0.36] },
    sea: { deep: c('#ff5a10'), mid: c('#e8400c'), foam: c('#ffc040'), glow: true, foamGlow: true },
    scanner: '#6a2a24',
  },
  {
    id: 'void',
    seed: 57,
    terrain: { mountains: 30, ridgePow: 1.2, hills: 3, spires: 0.006 },
    ground: {
      grassA: c('#3c2a5e'),
      grassB: c('#352452'),
      path: c('#24304a'),
      pathB: c('#1f2a42'),
      dirtA: c('#2a1a3e'),
      dirtB: c('#221434'),
      bedrock: c('#120a1e'),
      rockA: c('#3a2a5a'),
      rockB: c('#30224e'),
      rockTop: c('#4c3a78'),
      high: c('#5e4c90'),
      snow: c('#6fe8d0'),
      pebble: c('#4a3a6a'),
    },
    decor: {
      a: { model: mushroomModel, size: 1.4 },
      b: { model: tendrilModel, size: 1.3 },
      c: { model: podModel, size: 1.1 },
    },
    sky: {
      top: [0.0, 0.0, 0.025],
      mid: [0.06, 0.02, 0.13],
      low: [0.2, 0.06, 0.28],
      planetA: [0.32, 1.0, 0.82],
      planetB: [0.1, 0.5, 0.52],
      ring: [0.62, 0.32, 1.0],
      moon: [0.62, 1, 0.86],
      fx: 4,
    },
    fog: c('#2a1446'),
    light: { hemi: [0.2, 0.15, 0.36], base: [0.12, 0.08, 0.2], sun: [0.72, 0.82, 1.0] },
    sea: { deep: c('#140a2a'), mid: c('#1e1040'), foam: c('#3fffd2'), glow: false, foamGlow: true },
    scanner: '#3a2a66',
  },
];
