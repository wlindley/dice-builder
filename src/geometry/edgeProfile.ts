import type { Manifold, ManifoldToplevel, Vec3 as ManifoldVec3 } from 'manifold-3d';
import { type BoundingBox3D, type Plane, Vec3 } from '../math';
import type { PolyhedronSpec, VertexSpec } from '../shapes';

const VERTEX_ON_PLANE_EPS_MM = 1e-4;
const PARALLEL_DOT_THRESHOLD = 0.999;
const MIN_INSET_COSINE = 0.35;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export function assertValidManifold(body: Manifold, context: string): void {
  const status = body.status();
  if (status !== 'NoError') throw new Error(`${context} failed with Manifold status: ${status}`);
  if (body.isEmpty() || body.volume() <= 0) {
    throw new Error(`${context} collapsed to an empty or zero-volume Manifold`);
  }
}

export function computeBoundExtent(b: BoundingBox3D): number {
  return Math.max(Math.abs(b.min.x), Math.abs(b.min.y), Math.abs(b.min.z), Math.abs(b.max.x), Math.abs(b.max.y), Math.abs(b.max.z));
}

export function extractMeshVertices(manifold: Manifold): readonly Vec3[] {
  const { vertProperties, numProp } = manifold.getMesh();
  const count = Math.floor(vertProperties.length / numProp);
  const verts: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const b = i * numProp;
    verts.push(new Vec3(vertProperties[b]!, vertProperties[b + 1]!, vertProperties[b + 2]!));
  }
  return verts;
}

/** Intersects inward-offset half-spaces from a bounding cube to construct a polyhedral body. */
export function buildHalfSpaceBody(
  wasm: ManifoldToplevel,
  halfSpaces: readonly Plane[],
  insetMm: number,
  boundExtentMm: number,
): Manifold {
  if (halfSpaces.length < 4) throw new Error(`Half-space body requires at least 4 planes, got ${halfSpaces.length}`);
  if (!Number.isFinite(insetMm) || insetMm < 0) throw new Error(`Half-space insetMm must be >= 0, got ${insetMm}`);
  if (!Number.isFinite(boundExtentMm) || boundExtentMm <= 0) throw new Error(`boundExtentMm must be > 0, got ${boundExtentMm}`);
  const extent = boundExtentMm * 3 + 20;
  let current = wasm.Manifold.cube([extent, extent, extent], true);
  try {
    for (const p of halfSpaces) {
      // trimByPlane keeps n.dot(x) >= offset; negate outward normal to retain p.normal.dot(x) <= p.distance - insetMm.
      const trimmed = current.trimByPlane([-p.normal.x, -p.normal.y, -p.normal.z], insetMm - p.distance);
      current.delete();
      current = trimmed;
    }
    assertValidManifold(current, `Half-space body (inset=${insetMm} mm)`);
    return current;
  } catch (err) {
    current.delete();
    throw err;
  }
}

function findSharedEdgeMidpoint(planeA: Plane, planeB: Plane, vertices: readonly VertexSpec[]): Vec3 | null {
  if (Math.abs(planeA.normal.dot(planeB.normal)) > PARALLEL_DOT_THRESHOLD) return null;
  let sum = new Vec3(0, 0, 0);
  let count = 0;
  for (const v of vertices) {
    const onA = Math.abs(planeA.signedDistanceTo(v.position)) <= VERTEX_ON_PLANE_EPS_MM;
    const onB = Math.abs(planeB.signedDistanceTo(v.position)) <= VERTEX_ON_PLANE_EPS_MM;
    if (onA && onB) {
      sum = sum.add(v.position);
      count++;
    }
  }
  return count >= 2 ? sum.scale(1 / count) : null;
}

/** Trims flat chamfer bevels along every shared polyhedron edge. */
export function applyChamferEdges(
  _wasm: ManifoldToplevel,
  body: Manifold,
  spec: PolyhedronSpec,
  widthMm: number,
  insetMm: number,
): Manifold {
  if (!Number.isFinite(widthMm) || widthMm <= 0) return body;
  let current = body;
  try {
    for (let i = 0; i < spec.halfSpaces.length; i++) {
      const planeA = spec.halfSpaces[i]!;
      for (let j = i + 1; j < spec.halfSpaces.length; j++) {
        const planeB = spec.halfSpaces[j]!;
        const midpoint = findSharedEdgeMidpoint(planeA, planeB, spec.vertices);
        if (!midpoint) continue;
        const nOut = planeA.normal.add(planeB.normal).normalized();
        const dOut = nOut.dot(midpoint) - widthMm - insetMm / Math.max(nOut.dot(planeA.normal), MIN_INSET_COSINE);
        const trimmed = current.trimByPlane([-nOut.x, -nOut.y, -nOut.z], -dOut);
        current.delete();
        current = trimmed;
      }
    }
    assertValidManifold(current, `Chamfered body (width=${widthMm} mm)`);
    return current;
  } catch (err) {
    current.delete();
    throw err;
  }
}

function buildSphereDirections(sampleCount: number, planes: readonly Plane[]): readonly Vec3[] {
  const dirs: Vec3[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const y = 1 - ((i + 0.5) / sampleCount) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * i;
    dirs.push(new Vec3(Math.cos(theta) * r, y, Math.sin(theta) * r));
  }
  // Include exact face normals so Minkowski hull reaches each outer face plane with zero shrinkage.
  for (const p of planes) dirs.push(p.normal);
  return dirs;
}

function buildRoundedCore(
  wasm: ManifoldToplevel,
  spec: PolyhedronSpec,
  radiusMm: number,
  insetMm: number,
  extent: number,
): { readonly core: Manifold; readonly effectiveRadius: number } {
  try {
    return { core: buildHalfSpaceBody(wasm, spec.halfSpaces, insetMm + radiusMm, extent), effectiveRadius: radiusMm };
  } catch {
    const insetBody = buildHalfSpaceBody(wasm, spec.halfSpaces, insetMm, extent);
    const verts = extractMeshVertices(insetBody);
    insetBody.delete();
    let centroid = new Vec3(0, 0, 0);
    for (const v of verts) centroid = centroid.add(v);
    centroid = centroid.scale(1 / verts.length);
    let minInradius = Infinity;
    for (const p of spec.halfSpaces) minInradius = Math.min(minInradius, p.distance - insetMm - p.normal.dot(centroid));
    const effectiveRadius = Math.min(radiusMm, minInradius * 0.9);
    if (effectiveRadius <= 0) throw new Error(`Rounded core collapsed at inset=${insetMm} mm`);
    return { core: buildHalfSpaceBody(wasm, spec.halfSpaces, insetMm + effectiveRadius, extent), effectiveRadius };
  }
}

/** Builds a smooth watertight rounded-edge body via Minkowski convex hull of an inset core. */
export function buildRoundedBody(
  wasm: ManifoldToplevel,
  spec: PolyhedronSpec,
  radiusMm: number,
  segments: number,
  insetMm: number,
): Manifold {
  if (!Number.isFinite(radiusMm) || radiusMm <= 0) throw new Error(`radiusMm must be > 0, got ${radiusMm}`);
  if (!Number.isFinite(insetMm) || insetMm < 0) throw new Error(`insetMm must be >= 0, got ${insetMm}`);
  const { core, effectiveRadius } = buildRoundedCore(wasm, spec, radiusMm, insetMm, computeBoundExtent(spec.bounds3D));
  let coreVerts: readonly Vec3[];
  try {
    coreVerts = extractMeshVertices(core);
  } finally {
    core.delete();
  }
  const samples = buildSphereDirections(Math.max(18, segments * 4), spec.halfSpaces);
  const points: ManifoldVec3[] = coreVerts.flatMap((v) =>
    samples.map((s): ManifoldVec3 => [v.x + s.x * effectiveRadius, v.y + s.y * effectiveRadius, v.z + s.z * effectiveRadius]),
  );
  const rounded = wasm.Manifold.hull(points);
  try {
    assertValidManifold(rounded, `Rounded body (radius=${effectiveRadius} mm)`);
    return rounded;
  } catch (err) {
    rounded.delete();
    throw err;
  }
}
