import { Plane, Vec3 } from '../../math';
import type { PointCutConfig, PolyhedronSpec, VertexSpec } from '../../shapes';

export type CavitySurfaceKind = 'outer' | 'engraving-wall' | 'engraving-floor';

const OUTER_PLANE_THRESHOLD_MM = -0.025;
const FLOOR_NORMAL_DOT_THRESHOLD = 0.72;

// Warm light resin family with subtle AO depth tint so drafted walls vividly show light gradients.
const SURFACE_RGB: Readonly<Record<CavitySurfaceKind, readonly [number, number, number]>> = {
  outer: [0.84, 0.81, 0.76],
  'engraving-wall': [0.79, 0.76, 0.71],
  'engraving-floor': [0.67, 0.64, 0.59],
};

function shouldTrimVertex(
  vertex: VertexSpec,
  pointCut: Extract<PointCutConfig, { kind: 'flat' }>,
): boolean {
  if (pointCut.scope === 'acute-tips-only' && !vertex.isAcuteTip) {
    return false;
  }
  return (
    pointCut.maxApexAngleDeg === undefined ||
    vertex.minEdgeAngleDeg <= pointCut.maxApexAngleDeg
  );
}

function activePointCutPlanes(
  spec: PolyhedronSpec,
  pointCut?: PointCutConfig,
): readonly Plane[] {
  if (!pointCut || pointCut.kind === 'none') {
    return [];
  }
  if (!Number.isFinite(pointCut.cutDepthMm) || pointCut.cutDepthMm <= 0) {
    return [];
  }
  const planes: Plane[] = [];
  for (const vertex of spec.vertices) {
    if (!shouldTrimVertex(vertex, pointCut)) {
      continue;
    }
    // Mirrors bodyBuilder.ts flat point-cut trimming so truncated tips classify as outer faces.
    const cutOrigin = vertex.position.sub(vertex.outwardNormal.scale(pointCut.cutDepthMm));
    planes.push(Plane.fromPointAndNormal(cutOrigin, vertex.outwardNormal));
  }
  return planes;
}

function classifyAgainstPlanes(
  centroid: Vec3,
  normal: Vec3,
  outerPlanes: readonly Plane[],
): CavitySurfaceKind {
  if (outerPlanes.length === 0) {
    return 'outer';
  }
  let nearestPlane = outerPlanes[0]!;
  let maxSignedDist = -Infinity;
  for (const plane of outerPlanes) {
    const dist = plane.signedDistanceTo(centroid);
    if (dist > maxSignedDist) {
      maxSignedDist = dist;
      nearestPlane = plane;
    }
  }
  if (maxSignedDist >= OUTER_PLANE_THRESHOLD_MM) {
    return 'outer';
  }
  const unitNormal = normal.lengthSquared > 0 ? normal.normalized() : normal;
  return Math.abs(unitNormal.dot(nearestPlane.normal)) > FLOOR_NORMAL_DOT_THRESHOLD
    ? 'engraving-floor'
    : 'engraving-wall';
}

/** Classifies a mesh triangle centroid/normal as outer die face, cavity wall, or recessed floor. */
export function classifyTriangleSurface(
  centroid: Vec3,
  normal: Vec3,
  spec: PolyhedronSpec,
  pointCut?: PointCutConfig,
): CavitySurfaceKind {
  const outerPlanes = [...spec.halfSpaces, ...activePointCutPlanes(spec, pointCut)];
  return classifyAgainstPlanes(centroid, normal, outerPlanes);
}

function triangleCentroid(positions: Float32Array, offset: number): Vec3 {
  return new Vec3(
    (positions[offset]! + positions[offset + 3]! + positions[offset + 6]!) / 3,
    (positions[offset + 1]! + positions[offset + 4]! + positions[offset + 7]!) / 3,
    (positions[offset + 2]! + positions[offset + 5]! + positions[offset + 8]!) / 3,
  );
}

function triangleNormal(normals: Float32Array, offset: number): Vec3 {
  return new Vec3(
    (normals[offset]! + normals[offset + 3]! + normals[offset + 6]!) / 3,
    (normals[offset + 1]! + normals[offset + 4]! + normals[offset + 7]!) / 3,
    (normals[offset + 2]! + normals[offset + 5]! + normals[offset + 8]!) / 3,
  );
}

/**
 * Computes packed linear-RGB vertex colors for a non-indexed triangle mesh so
 * recessed engraving floors and walls retain gentle AO depth without darkening resin hue.
 */
export function buildCavityVertexColors(
  positions: Float32Array,
  normals: Float32Array,
  spec: PolyhedronSpec,
  pointCut?: PointCutConfig,
): Float32Array {
  if (positions.length !== normals.length) {
    throw new Error(
      `positions (${positions.length}) and normals (${normals.length}) length mismatch`,
    );
  }
  if (positions.length % 9 !== 0) {
    throw new Error(`positions length (${positions.length}) must be a multiple of 9`);
  }
  const colors = new Float32Array(positions.length);
  const outerPlanes = [...spec.halfSpaces, ...activePointCutPlanes(spec, pointCut)];

  for (let i = 0; i < positions.length; i += 9) {
    const kind = classifyAgainstPlanes(
      triangleCentroid(positions, i),
      triangleNormal(normals, i),
      outerPlanes,
    );
    const [r, g, b] = SURFACE_RGB[kind];
    colors[i] = r;
    colors[i + 1] = g;
    colors[i + 2] = b;
    colors[i + 3] = r;
    colors[i + 4] = g;
    colors[i + 5] = b;
    colors[i + 6] = r;
    colors[i + 7] = g;
    colors[i + 8] = b;
  }
  return colors;
}
