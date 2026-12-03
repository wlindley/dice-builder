import type { ErrorStatus, Manifold } from 'manifold-3d';
import { BoundingBox3D, Vec3 } from '../math';
import type { IndexedMesh, MeshValidationReport } from './types';

const ERROR_STATUS_CODES: Readonly<Record<ErrorStatus, number>> = {
  NoError: 0,
  NonFiniteVertex: 1,
  NotManifold: 2,
  VertexOutOfBounds: 3,
  PropertiesWrongLength: 4,
  MissingPositionProperties: 5,
  MergeVectorsDifferentLengths: 6,
  MergeIndexOutOfBounds: 7,
  TransformWrongLength: 8,
  RunIndexWrongLength: 9,
  FaceIDWrongLength: 10,
  InvalidConstruction: 11,
  ResultTooLarge: 12,
  InvalidTangents: 13,
  Cancelled: 14,
};

function packPositions(vertProperties: Float32Array, numProp: number): Float32Array {
  if (numProp === 3) {
    return new Float32Array(vertProperties);
  }
  const vertCount = Math.floor(vertProperties.length / numProp);
  const packed = new Float32Array(vertCount * 3);
  for (let v = 0; v < vertCount; v++) {
    const src = v * numProp;
    const dst = v * 3;
    packed[dst] = vertProperties[src]!;
    packed[dst + 1] = vertProperties[src + 1]!;
    packed[dst + 2] = vertProperties[src + 2]!;
  }
  return packed;
}

/** Extracts packed millimeter triangle mesh data from a Manifold instance. */
export function extractIndexedMesh(manifold: Manifold): IndexedMesh {
  const raw = manifold.getMesh();
  const bb = manifold.boundingBox();
  const bounds =
    manifold.isEmpty()
      ? new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(0, 0, 0))
      : new BoundingBox3D(
          new Vec3(bb.min[0], bb.min[1], bb.min[2]),
          new Vec3(bb.max[0], bb.max[1], bb.max[2]),
        );

  return {
    positions: packPositions(raw.vertProperties, raw.numProp),
    indices: new Uint32Array(raw.triVerts),
    triangleCount: raw.numTri,
    volumeMm3: manifold.volume(),
    bounds,
  };
}

function hasNonFinitePositions(positions: Float32Array): boolean {
  for (let i = 0; i < positions.length; i++) {
    if (!Number.isFinite(positions[i]!)) {
      return true;
    }
  }
  return false;
}

function hasInvalidOrDegenerateTriangle(mesh: IndexedMesh): boolean {
  const { positions, indices, triangleCount } = mesh;
  const vertCount = Math.floor(positions.length / 3);
  for (let t = 0; t < triangleCount; t++) {
    const i0 = indices[t * 3]!;
    const i1 = indices[t * 3 + 1]!;
    const i2 = indices[t * 3 + 2]!;
    if (i0 >= vertCount || i1 >= vertCount || i2 >= vertCount) {
      return true;
    }
    if (i0 === i1 || i1 === i2 || i2 === i0) {
      return true;
    }
    const p0 = i0 * 3, p1 = i1 * 3, p2 = i2 * 3;
    const ux = positions[p1]! - positions[p0]!, uy = positions[p1 + 1]! - positions[p0 + 1]!, uz = positions[p1 + 2]! - positions[p0 + 2]!;
    const vx = positions[p2]! - positions[p0]!, vy = positions[p2 + 1]! - positions[p0 + 1]!, vz = positions[p2 + 2]! - positions[p0 + 2]!;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz === 0) {
      return true;
    }
  }
  return false;
}

/** Validates Manifold topological status and extracted mesh geometric invariants. */
export function validateManifold(manifold: Manifold, mesh: IndexedMesh): MeshValidationReport {
  const status = manifold.status();
  const statusCode = ERROR_STATUS_CODES[status];
  const errors: string[] = [];

  if (status !== 'NoError') {
    errors.push(`Manifold status error: ${status}`);
  }
  if (manifold.isEmpty()) {
    errors.push('Manifold is empty');
  }
  if (mesh.triangleCount <= 0) {
    errors.push('Mesh has zero triangles');
  }
  if (!Number.isFinite(mesh.volumeMm3) || mesh.volumeMm3 <= 0) {
    errors.push(`Mesh volume must be positive and finite, got ${mesh.volumeMm3}`);
  }
  if (hasNonFinitePositions(mesh.positions)) {
    errors.push('Mesh contains non-finite vertex coordinates');
  }
  if (hasInvalidOrDegenerateTriangle(mesh)) {
    errors.push('Mesh contains degenerate or out-of-bounds triangles');
  }

  return {
    isManifold: errors.length === 0,
    statusCode,
    triangleCount: mesh.triangleCount,
    volumeMm3: mesh.volumeMm3,
    errors: Object.freeze(errors),
  };
}
