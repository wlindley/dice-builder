export type {
  StandardShapeId,
  ShapeId,
  EdgeProfile,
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
export { ShapeRegistry, defaultShapeRegistry } from './registry';
