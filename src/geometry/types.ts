import type { BoundingBox3D } from '../math';
import type { FontRef } from '../project';
import type { PolyhedronSpec } from '../shapes';
import type { CurveQuality, ParsedFont } from '../vector';

/** Packed triangle mesh in millimeter units ready for rendering or export. */
export interface IndexedMesh {
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly triangleCount: number;
  readonly volumeMm3: number;
  readonly bounds: BoundingBox3D;
}

/** Topological and geometric validation summary for a built Manifold mesh. */
export interface MeshValidationReport {
  readonly isManifold: boolean;
  readonly statusCode: number;
  readonly triangleCount: number;
  readonly volumeMm3: number;
  readonly errors: readonly string[];
}

/** Build options controlling curve tessellation, mode, supports, and coordinate frame. */
export interface DieBuildOptions {
  readonly quality: CurveQuality;
  readonly orientation?: 'canonical' | 'print';
  readonly mode?: 'master' | 'blank';
  readonly includeFinSupports?: boolean;
}

/** Complete output produced by building a single die from a DiceProject. */
export interface DieBuildResult {
  readonly dieId: string;
  readonly mesh: IndexedMesh;
  readonly spec: PolyhedronSpec;
  readonly validation: MeshValidationReport;
}

/** Synchronous dependency-injected font lookup decoupling geometry from I/O. */
export type FontResolver = (fontRef: FontRef) => ParsedFont;
