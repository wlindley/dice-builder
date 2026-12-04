import type {
  BoundingBox3D,
  FaceFrame,
  Plane,
  Quaternion,
  Vec2,
  Vec3,
} from '../math';

/** Standard Milestone 1 die shape identifiers. */
export type StandardShapeId =
  | 'd4-tetra'
  | 'd6-cube'
  | 'd8-octa'
  | 'd10-trap'
  | 'd100-trap'
  | 'd12-dodeca'
  | 'd20-icosa';

/** Variant Milestone 2 die shape identifiers. */
export type VariantShapeId =
  | 'd4-crystal'
  | 'd4-shard'
  | 'd12-rhombic'
  | 'd2-coin'
  | 'd3-crystal';

/** Extensible die shape identifier supporting standard, variant, and custom shapes. */
export type ShapeId = StandardShapeId | VariantShapeId | (string & {});

/** Edge finishing profile for beveling or rounding die edges. */
export type EdgeProfile =
  | { readonly kind: 'sharp' }
  | { readonly kind: 'chamfer'; readonly widthMm: number }
  | { readonly kind: 'round'; readonly radiusMm: number; readonly segments: number };

/** Vertex selection scope for flat point-cut truncation. */
export type PointCutScope = 'all' | 'acute-tips-only' | 'by-angle' | 'by-group';

/** Optional flat truncation configuration for sharp die tips. */
export type PointCutConfig =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'flat';
      readonly cutDepthMm: number;
      readonly scope: PointCutScope;
      readonly maxApexAngleDeg?: number;
      readonly groups?: readonly string[];
    };

/** Declarative numeric parameter slider specification exposed by a DieShape. */
export interface ShapeParameterSpec {
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue: number;
  readonly unit: string;
}

/** Named face-numbering layout preset exposed by a DieShape. */
export interface NumberingPreset {
  readonly id: string;
  readonly label: string;
  readonly description: string;
}

/** Directed 3D line segment along a polyhedron edge. */
export interface EdgeSegment {
  readonly start: Vec3;
  readonly end: Vec3;
}

/** Topological and geometric specification of a single polyhedron vertex. */
export interface VertexSpec {
  readonly position: Vec3;
  readonly outwardNormal: Vec3;
  readonly isAcuteTip: boolean;
  readonly minEdgeAngleDeg: number;
  readonly group: string;
}

/** 2D numeral placement slot within a face's local FaceFrame. */
export interface FaceSlotSpec {
  readonly slotIndex: number;
  readonly anchor2D: Vec2;
  readonly rotationDeg: number;
  readonly maxRadiusMm: number;
  readonly defaultValue: string;
}

/** Complete 3D and 2D specification of a single polyhedral face. */
export interface FaceSpec {
  readonly faceIndex: number;
  readonly frame: FaceFrame;
  readonly boundary2D: readonly Vec2[];
  readonly inscribedRadiusMm: number;
  readonly slots: readonly FaceSlotSpec[];
}

/** Exact convex polyhedron specification produced by DieShape.build(). */
export interface PolyhedronSpec {
  readonly shapeId: ShapeId;
  readonly halfSpaces: readonly Plane[];
  readonly vertices: readonly VertexSpec[];
  readonly faces: readonly FaceSpec[];
  readonly bounds3D: BoundingBox3D;
  readonly printOrientation: Quaternion;
  readonly finEdges: readonly EdgeSegment[];
  readonly allowPointCut: boolean;
}

/** Polymorphic domain contract implemented by every die shape. */
export interface DieShape {
  readonly id: ShapeId;
  readonly displayName: string;
  readonly faceCount: number;
  readonly defaultSizeMm: number;
  readonly hasSixAndNine: boolean;
  readonly parameterSpecs: readonly ShapeParameterSpec[];
  readonly layoutPresets: readonly NumberingPreset[];
  build(
    sizeMm: number,
    params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec;
}
