export type {
  StandardShapeId,
  VariantShapeId,
  ShapeId,
  EdgeProfile,
  PointCutScope,
  PointCutConfig,
  ShapeParameterSpec,
  NumberingPreset,
  EdgeSegment,
  VertexSpec,
  FaceSlotSpec,
  FaceSpec,
  PolyhedronSpec,
  DieShape,
} from './types';
export {
  buildPolyhedronSpec,
  type FaceInput,
  type PolyhedronBuildInput,
} from './polyhedronBuilder';
export { D4TetraShape } from './d4Tetra';
export {
  D6CubeShape,
  D8OctaShape,
  D12DodecaShape,
  D20IcosaShape,
} from './platonic';
export { D10TrapShape, D100TrapShape } from './d10Trap';
export { D3CrystalShape, D4CrystalShape } from './crystalPrism';
export { D4ShardShape } from './d4Shard';
export { D12RhombicShape } from './d12Rhombic';
export { D2CoinShape } from './d2Coin';
export { ShapeRegistry, defaultShapeRegistry } from './registry';
