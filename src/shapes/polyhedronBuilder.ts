import {
  BoundingBox3D, FaceFrame, Plane, Vec2, Vec3, ensureCcw, inscribedRadius2D,
} from '../math';
import {
  buildVertexSpecs, collectEdges, computePrintOrientation, extractFinEdges,
} from './polyhedronTopology';
import type { FaceSlotSpec, FaceSpec, PolyhedronSpec, ShapeId } from './types';
import { validateSizeMm } from './validation';

const PLANARITY_EPSILON_MM = 1e-6;
const DEFAULT_HINT_UP = new Vec3(0, 0, 1);

/** Input description of one outward-CCW convex face for buildPolyhedronSpec. */
export interface FaceInput {
  readonly vertexIndices: readonly number[];
  readonly defaultValue?: string;
  readonly defaultRotationDeg?: number;
  readonly slots?: readonly FaceSlotSpec[];
  readonly hintUp?: Vec3;
  readonly frameOrigin?: Vec3;
  readonly playable?: boolean;
}

/** Input descriptor for building a complete PolyhedronSpec. */
export interface PolyhedronBuildInput {
  readonly shapeId: ShapeId;
  readonly sizeMm: number;
  readonly vertices: readonly Vec3[];
  readonly faces: readonly FaceInput[];
  readonly printTipVertexIndex?: number;
  readonly allowPointCut?: boolean;
  readonly vertexGroups?: readonly string[];
}

function meanVec3(points: readonly Vec3[]): Vec3 {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
    sz += p.z;
  }
  const inv = 1 / points.length;
  return new Vec3(sx * inv, sy * inv, sz * inv);
}

function computeFaceNormal(
  loopVertices: readonly Vec3[],
  polyCenter: Vec3,
): Vec3 {
  // Newell normal is numerically stable for arbitrary convex n-gons.
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < loopVertices.length; i++) {
    const cur = loopVertices[i]!;
    const next = loopVertices[(i + 1) % loopVertices.length]!;
    nx += (cur.y - next.y) * (cur.z + next.z);
    ny += (cur.z - next.z) * (cur.x + next.x);
    nz += (cur.x - next.x) * (cur.y + next.y);
  }
  const normal = new Vec3(nx, ny, nz).normalized();
  const facePoint = loopVertices[0]!;
  if (normal.dot(facePoint.sub(polyCenter)) <= 0) {
    throw new Error('Face vertex loop must be wound outward CCW');
  }
  return normal;
}

interface ValidatedFace {
  readonly halfSpace: Plane;
  readonly origin: Vec3;
  readonly loopVertices: readonly Vec3[];
}

function validateFacePlane(
  faceIndex: number,
  face: FaceInput,
  allVertices: readonly Vec3[],
  polyCenter: Vec3,
): ValidatedFace {
  if (face.vertexIndices.length < 3) {
    throw new Error(`Face ${faceIndex} must have at least 3 vertices`);
  }
  const loopVertices = face.vertexIndices.map((idx) => {
    const v = allVertices[idx];
    if (!v) {
      throw new Error(`Face ${faceIndex} references invalid vertex index ${idx}`);
    }
    return v;
  });

  const normal = computeFaceNormal(loopVertices, polyCenter);
  const origin = face.frameOrigin ?? meanVec3(loopVertices);
  const halfSpace = Plane.fromPointAndNormal(origin, normal);
  for (const v of loopVertices) {
    if (Math.abs(halfSpace.signedDistanceTo(v)) > PLANARITY_EPSILON_MM) {
      throw new Error(`Face ${faceIndex} vertices are not coplanar`);
    }
  }
  return { halfSpace, origin, loopVertices };
}

function buildFaceSpec(
  faceIndex: number,
  face: FaceInput,
  validated: ValidatedFace,
): FaceSpec {
  const frame = FaceFrame.fromNormalAndHintUp(
    validated.origin,
    validated.halfSpace.normal,
    face.hintUp ?? DEFAULT_HINT_UP,
  );
  const boundary2D = Object.freeze(
    ensureCcw(validated.loopVertices.map((v) => frame.toLocal(v))),
  );
  const inscribedRadiusMm = inscribedRadius2D(boundary2D, new Vec2(0, 0));
  const slots: readonly FaceSlotSpec[] = Object.freeze(
    face.slots ?? [
      {
        slotIndex: 0,
        anchor2D: new Vec2(0, 0),
        rotationDeg: face.defaultRotationDeg ?? 0,
        maxRadiusMm: inscribedRadiusMm,
        defaultValue: face.defaultValue ?? String(faceIndex + 1),
      },
    ],
  );
  return { faceIndex, frame, boundary2D, inscribedRadiusMm, slots };
}

/** Builds a validated, immutable PolyhedronSpec from exact vertices and outward-CCW faces. */
export function buildPolyhedronSpec(input: PolyhedronBuildInput): PolyhedronSpec {
  validateSizeMm(input.sizeMm);
  const polyCenter = meanVec3(input.vertices);
  const validated = input.faces.map((f, i) => validateFacePlane(i, f, input.vertices, polyCenter));
  const halfSpaces = Object.freeze(validated.map((v) => v.halfSpace));
  const playableFaces: FaceSpec[] = [];
  for (let i = 0; i < input.faces.length; i++) {
    const face = input.faces[i]!;
    if (face.playable !== false) {
      playableFaces.push(buildFaceSpec(playableFaces.length, face, validated[i]!));
    }
  }
  const faces = Object.freeze(playableFaces);
  const faceNormals = halfSpaces.map((p) => p.normal);
  const faceLoops = input.faces.map((f) => f.vertexIndices);

  const edges = collectEdges(faceLoops);
  const vertices = Object.freeze(
    buildVertexSpecs(input.vertices, faceLoops, faceNormals, edges, input.vertexGroups),
  );
  const printOrientation = computePrintOrientation(vertices, input.printTipVertexIndex);
  const finEdges = extractFinEdges(input.vertices, faceNormals, edges, printOrientation);

  return {
    shapeId: input.shapeId,
    halfSpaces,
    vertices,
    faces,
    bounds3D: BoundingBox3D.fromPoints(input.vertices),
    printOrientation,
    finEdges,
    allowPointCut: input.allowPointCut ?? true,
  };
}
