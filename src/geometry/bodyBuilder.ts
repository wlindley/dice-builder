import type { Manifold, ManifoldToplevel, Vec3 as ManifoldVec3 } from 'manifold-3d';
import type { PointCutConfig, PolyhedronSpec, VertexSpec } from '../shapes';

function assertValidBody(body: Manifold, context: string): void {
  const status = body.status();
  if (status !== 'NoError') {
    throw new Error(`${context} failed with Manifold status: ${status}`);
  }
  if (body.isEmpty() || body.volume() <= 0) {
    throw new Error(`${context} produced an empty or zero-volume Manifold`);
  }
}

function shouldTrimVertex(vertex: VertexSpec, pointCut: Extract<PointCutConfig, { kind: 'flat' }>): boolean {
  if (pointCut.scope === 'acute-tips-only' && !vertex.isAcuteTip) {
    return false;
  }
  return pointCut.maxApexAngleDeg === undefined || vertex.minEdgeAngleDeg <= pointCut.maxApexAngleDeg;
}

function applyFlatPointCut(
  initialBody: Manifold,
  vertices: readonly VertexSpec[],
  pointCut: Extract<PointCutConfig, { kind: 'flat' }>,
): Manifold {
  if (!Number.isFinite(pointCut.cutDepthMm) || pointCut.cutDepthMm <= 0) {
    initialBody.delete();
    throw new Error(`pointCut.cutDepthMm must be positive finite, got ${pointCut.cutDepthMm}`);
  }
  let current = initialBody;
  for (const vertex of vertices) {
    if (!shouldTrimVertex(vertex, pointCut)) {
      continue;
    }
    const n = vertex.outwardNormal;
    // trimByPlane keeps points with normal.dot(p) >= originOffset; negate outwardNormal to keep interior.
    const inwardNormal: ManifoldVec3 = [-n.x, -n.y, -n.z];
    const originOffset = pointCut.cutDepthMm - n.dot(vertex.position);
    const trimmed = current.trimByPlane(inwardNormal, originOffset);
    current.delete();
    current = trimmed;
  }
  try {
    assertValidBody(current, 'Point-cut polyhedron');
    return current;
  } catch (err) {
    current.delete();
    throw err;
  }
}

/** Builds an exact watertight Manifold body from a PolyhedronSpec, optionally applying flat point cuts. */
export function buildPolyhedronBody(
  wasm: ManifoldToplevel,
  spec: PolyhedronSpec,
  pointCut: PointCutConfig = { kind: 'none' },
): Manifold {
  if (spec.vertices.length < 4) {
    throw new Error(`Polyhedron requires at least 4 vertices, got ${spec.vertices.length}`);
  }
  const points: ManifoldVec3[] = spec.vertices.map((v) => [v.position.x, v.position.y, v.position.z]);
  const hull = wasm.Manifold.hull(points);
  try {
    assertValidBody(hull, `Polyhedron hull (${spec.shapeId})`);
  } catch (err) {
    hull.delete();
    throw err;
  }
  if (pointCut.kind === 'none') {
    return hull;
  }
  return applyFlatPointCut(hull, spec.vertices, pointCut);
}
