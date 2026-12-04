import type { Manifold, ManifoldToplevel, Vec3 as ManifoldVec3 } from 'manifold-3d';
import type { Vec3 } from '../math';
import type { EdgeProfile, PointCutConfig, PointCutScope, PolyhedronSpec, VertexSpec } from '../shapes';
import {
  applyChamferEdges,
  assertValidManifold,
  buildHalfSpaceBody,
  buildRoundedBody,
  computeBoundExtent,
  extractMeshVertices,
} from './edgeProfile';

type FlatPointCut = Extract<PointCutConfig, { kind: 'flat' }>;

const SCOPE_PREDICATES: Readonly<
  Record<PointCutScope, (vertex: VertexSpec, pointCut: FlatPointCut) => boolean>
> = {
  all: () => true,
  'acute-tips-only': (vertex, pointCut) =>
    vertex.isAcuteTip &&
    (pointCut.maxApexAngleDeg === undefined || vertex.minEdgeAngleDeg <= pointCut.maxApexAngleDeg),
  'by-angle': (vertex, pointCut) =>
    vertex.minEdgeAngleDeg <= (pointCut.maxApexAngleDeg ?? 90),
  'by-group': (vertex, pointCut) => Boolean(pointCut.groups?.includes(vertex.group)),
};

function shouldTrimVertex(vertex: VertexSpec, pointCut: FlatPointCut): boolean {
  return SCOPE_PREDICATES[pointCut.scope](vertex, pointCut);
}

function maxVertexProjection(verts: readonly Vec3[], normal: Vec3): number {
  let maxDot = -Infinity;
  for (const v of verts) {
    const dot = normal.dot(v);
    if (dot > maxDot) maxDot = dot;
  }
  return maxDot;
}

function computeTargetMaxDot(
  normal: Vec3,
  bodyVerts: readonly Vec3[],
  masterPositions: readonly Vec3[],
  cutDepthMm: number,
  insetMm: number,
): number | null {
  const bodyMaxDot = maxVertexProjection(bodyVerts, normal);
  if (insetMm <= 0) {
    return bodyMaxDot - cutDepthMm;
  }
  // Anchor blank point cuts to the master tip inset by insetMm so acute tips are never double-clipped.
  const targetMaxDot = maxVertexProjection(masterPositions, normal) - cutDepthMm - insetMm;
  return bodyMaxDot > targetMaxDot + 1e-4 ? targetMaxDot : null;
}

function applyFlatPointCut(
  initialBody: Manifold,
  vertices: readonly VertexSpec[],
  pointCut: Extract<PointCutConfig, { kind: 'flat' }>,
  insetMm = 0,
): Manifold {
  if (!Number.isFinite(pointCut.cutDepthMm) || pointCut.cutDepthMm <= 0) {
    initialBody.delete();
    throw new Error(`pointCut.cutDepthMm must be positive finite, got ${pointCut.cutDepthMm}`);
  }
  const bodyVerts = extractMeshVertices(initialBody);
  const masterPositions = insetMm > 0 ? vertices.map((v) => v.position) : [];
  let current = initialBody;
  try {
    for (const vertex of vertices) {
      if (!shouldTrimVertex(vertex, pointCut)) continue;
      const n = vertex.outwardNormal;
      const targetMaxDot = computeTargetMaxDot(n, bodyVerts, masterPositions, pointCut.cutDepthMm, insetMm);
      if (targetMaxDot === null) continue;
      // trimByPlane keeps n.dot(p) >= offset; negate outwardNormal to retain interior <= targetMaxDot.
      const trimmed = current.trimByPlane([-n.x, -n.y, -n.z], -targetMaxDot);
      current.delete();
      current = trimmed;
    }
    assertValidManifold(current, 'Point-cut polyhedron');
    return current;
  } catch (err) {
    current.delete();
    throw err;
  }
}

function buildSharpBody(wasm: ManifoldToplevel, spec: PolyhedronSpec, insetMm: number): Manifold {
  if (insetMm > 0) {
    return buildHalfSpaceBody(wasm, spec.halfSpaces, insetMm, computeBoundExtent(spec.bounds3D));
  }
  const points: ManifoldVec3[] = spec.vertices.map((v) => [v.position.x, v.position.y, v.position.z]);
  const hull = wasm.Manifold.hull(points);
  try {
    assertValidManifold(hull, `Polyhedron hull (${spec.shapeId})`);
    return hull;
  } catch (err) {
    hull.delete();
    throw err;
  }
}

function buildProfiledBody(
  wasm: ManifoldToplevel,
  spec: PolyhedronSpec,
  edgeProfile: EdgeProfile,
  insetMm: number,
): Manifold {
  if (edgeProfile.kind === 'round') {
    return buildRoundedBody(wasm, spec, edgeProfile.radiusMm, edgeProfile.segments, insetMm);
  }
  const base = buildSharpBody(wasm, spec, insetMm);
  if (edgeProfile.kind === 'chamfer') {
    return applyChamferEdges(wasm, base, spec, edgeProfile.widthMm, insetMm);
  }
  return base;
}

/** Builds a watertight Manifold body with optional edge profile, wall inset, and flat point cuts. */
export function buildPolyhedronBody(
  wasm: ManifoldToplevel,
  spec: PolyhedronSpec,
  pointCut: PointCutConfig = { kind: 'none' },
  edgeProfile: EdgeProfile = { kind: 'sharp' },
  insetMm = 0,
): Manifold {
  if (spec.vertices.length < 4) {
    throw new Error(`Polyhedron requires at least 4 vertices, got ${spec.vertices.length}`);
  }
  if (!Number.isFinite(insetMm) || insetMm < 0) {
    throw new Error(`insetMm must be non-negative finite, got ${insetMm}`);
  }
  const body = buildProfiledBody(wasm, spec, edgeProfile, insetMm);
  if (pointCut.kind === 'none' || !spec.allowPointCut) {
    return body;
  }
  return applyFlatPointCut(body, spec.vertices, pointCut, insetMm);
}
