import { Plane, type Vec3 } from '../../math';
import type { FaceSpec, PolyhedronSpec } from '../../shapes';

const DEFAULT_DISTANCE_FACTOR = 3.2;
const ORTHO_RADIUS_SCALE = 1.45;
const NORMAL_DOT_THRESHOLD = 0.3;
const PLANE_TIE_EPSILON_MM = 1e-4;
const NORMAL_LENGTH_EPSILON = 1e-9;

/** Target camera pose for inspecting a single polyhedral face dead-on. */
export interface FaceCameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly up: Vec3;
  readonly orthoHalfExtent: number;
}

interface FaceScore {
  readonly faceIndex: number;
  readonly planeDist: number;
  readonly originDist: number;
  readonly normalDot: number;
}

/** Computes a camera pose aligned strictly along `face.frame.normal` with `vAxis` up. */
export function computeFaceNormalPose(
  face: FaceSpec,
  dieRadiusMm: number,
  distanceFactor = DEFAULT_DISTANCE_FACTOR,
): FaceCameraPose {
  if (!(dieRadiusMm > 0) || !Number.isFinite(dieRadiusMm)) {
    throw new Error('dieRadiusMm must be a positive finite number');
  }
  if (!(distanceFactor > 0) || !Number.isFinite(distanceFactor)) {
    throw new Error('distanceFactor must be a positive finite number');
  }

  const target = face.frame.origin;
  const position = target.add(face.frame.normal.scale(dieRadiusMm * distanceFactor));
  return {
    position,
    target,
    up: face.frame.vAxis,
    orthoHalfExtent: dieRadiusMm * ORTHO_RADIUS_SCALE,
  };
}

/** Computes the bounding sphere radius around the polyhedron's bounding-box center. */
export function computeBoundingRadius(spec: PolyhedronSpec): number {
  if (spec.vertices.length === 0) {
    return spec.bounds3D.size.length * 0.5;
  }
  const center = spec.bounds3D.center;
  let maxRadius = 0;
  for (const vertex of spec.vertices) {
    const distance = vertex.position.distanceTo(center);
    if (distance > maxRadius) {
      maxRadius = distance;
    }
  }
  return maxRadius;
}

function scoreFace(
  face: FaceSpec,
  worldPoint: Vec3,
  unitNormal: Vec3 | undefined,
): FaceScore {
  const plane = Plane.fromPointAndNormal(face.frame.origin, face.frame.normal);
  return {
    faceIndex: face.faceIndex,
    planeDist: Math.abs(plane.signedDistanceTo(worldPoint)),
    originDist: worldPoint.distanceTo(face.frame.origin),
    normalDot: unitNormal ? face.frame.normal.dot(unitNormal) : 0,
  };
}

function isBetterByPlane(candidate: FaceScore, best: FaceScore): boolean {
  const delta = candidate.planeDist - best.planeDist;
  if (Math.abs(delta) > PLANE_TIE_EPSILON_MM) {
    return delta < 0;
  }
  if (Math.abs(candidate.originDist - best.originDist) > PLANE_TIE_EPSILON_MM) {
    return candidate.originDist < best.originDist;
  }
  return candidate.normalDot > best.normalDot;
}

function pickBestByPlane(scores: readonly FaceScore[]): FaceScore {
  let best = scores[0]!;
  for (let i = 1; i < scores.length; i++) {
    const candidate = scores[i]!;
    if (isBetterByPlane(candidate, best)) {
      best = candidate;
    }
  }
  return best;
}

function pickBestByNormal(scores: readonly FaceScore[]): FaceScore {
  let best = scores[0]!;
  for (let i = 1; i < scores.length; i++) {
    const candidate = scores[i]!;
    if (candidate.normalDot > best.normalDot) {
      best = candidate;
    }
  }
  return best;
}

/**
 * Matches a 3D surface hit point (and optional surface normal) to the best `FaceSpec` index.
 * When `worldNormal` is given, favors faces with `normal.dot(worldNormal) > 0.3` and
 * smallest plane distance, falling back to nearest normal dot product.
 */
export function matchPointToFaceIndex(
  spec: PolyhedronSpec,
  worldPoint: Vec3,
  worldNormal?: Vec3,
): number {
  if (spec.faces.length === 0) {
    throw new Error('Cannot match point on a PolyhedronSpec with no faces');
  }
  const unitNormal =
    worldNormal && worldNormal.length > NORMAL_LENGTH_EPSILON
      ? worldNormal.normalized()
      : undefined;
  const scores = spec.faces.map((face) => scoreFace(face, worldPoint, unitNormal));
  if (!unitNormal) {
    return pickBestByPlane(scores).faceIndex;
  }
  const forwardFacing = scores.filter((s) => s.normalDot > NORMAL_DOT_THRESHOLD);
  if (forwardFacing.length > 0) {
    return pickBestByPlane(forwardFacing).faceIndex;
  }
  return pickBestByNormal(scores).faceIndex;
}
