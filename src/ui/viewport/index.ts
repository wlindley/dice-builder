export type { DiceViewportProps } from './types';
export type { FaceCameraPose } from './cameraMath';
export {
  computeBoundingRadius,
  computeFaceNormalPose,
  matchPointToFaceIndex,
} from './cameraMath';
export type { CavitySurfaceKind } from './cavityShading';
export { buildCavityVertexColors, classifyTriangleSurface } from './cavityShading';
export { buildFaceGuideGroup, disposeGuideGroup } from './guideMesh';
export { DiceViewport } from './DiceViewport';
