import type { IndexedMesh } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import type { NamedMeshEntry } from './types';

/** Unpacked vertices, 0-based vertex indices, and outward unit normal for one triangle. */
export interface UnpackedTriangle {
  readonly i0: number;
  readonly i1: number;
  readonly i2: number;
  readonly v0: Vec3;
  readonly v1: Vec3;
  readonly v2: Vec3;
  readonly normal: Vec3;
}

/** Validates that a mesh has at least one triangle and consistent buffer lengths. */
export function assertExportableMesh(mesh: IndexedMesh): void {
  if (mesh.triangleCount <= 0) {
    throw new Error('Cannot export an empty mesh (triangleCount must be > 0)');
  }
  if (mesh.positions.length === 0 || mesh.positions.length % 3 !== 0) {
    throw new Error('Mesh positions buffer must contain a non-empty multiple of 3 floats');
  }
  if (mesh.indices.length < mesh.triangleCount * 3) {
    throw new Error('Mesh indices buffer is shorter than triangleCount * 3');
  }
}

/** Reads a 3D vertex from a packed Float32Array with bounds checking. */
export function readVertex(positions: Float32Array, vertexIndex: number): Vec3 {
  const base = vertexIndex * 3;
  const x = positions[base];
  const y = positions[base + 1];
  const z = positions[base + 2];
  if (x === undefined || y === undefined || z === undefined) {
    throw new Error(`Vertex index ${vertexIndex} is out of bounds`);
  }
  return new Vec3(x, y, z);
}

/** Computes the right-handed outward unit normal of triangle (v0, v1, v2). */
export function computeFacetNormal(v0: Vec3, v1: Vec3, v2: Vec3): Vec3 {
  const cross = v1.sub(v0).cross(v2.sub(v0));
  // Degenerate zero-area facets fall back to a zero normal rather than producing NaN.
  return cross.lengthSquared === 0 ? new Vec3(0, 0, 0) : cross.normalized();
}

/** Extracts indices, vertex coordinates, and outward normal for triangle `triIndex`. */
export function readTriangle(mesh: IndexedMesh, triIndex: number): UnpackedTriangle {
  const base = triIndex * 3;
  const i0 = mesh.indices[base];
  const i1 = mesh.indices[base + 1];
  const i2 = mesh.indices[base + 2];
  if (i0 === undefined || i1 === undefined || i2 === undefined) {
    throw new Error(`Triangle index ${triIndex} is out of bounds`);
  }
  const v0 = readVertex(mesh.positions, i0);
  const v1 = readVertex(mesh.positions, i1);
  const v2 = readVertex(mesh.positions, i2);
  return { i0, i1, i2, v0, v1, v2, normal: computeFacetNormal(v0, v1, v2) };
}

/** Normalizes a raw name into a lowercase ASCII-safe slug (preserving `.`, `_`, `-`). */
export function sanitizeFilename(raw: string): string {
  const ascii = raw
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  const slug = ascii
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/\.{2,}/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '');
  return slug.length > 0 ? slug : 'dice';
}

/** Rejects any entry whose validation report explicitly marks it non-manifold. */
export function assertManifoldEntry(entry: NamedMeshEntry): void {
  if (entry.validation !== undefined && !entry.validation.isManifold) {
    const detail = entry.validation.errors.join('; ');
    throw new Error(
      `Refusing to export non-manifold mesh "${entry.fileName}"${detail ? `: ${detail}` : ''}`,
    );
  }
}

function normalizeSignedZero(value: number): number {
  // Collapse IEEE-754 -0 to +0 so exact z = 0 checks never trip on signed zero.
  return value === 0 ? 0 : value;
}

/** Computes an exact BoundingBox3D from a packed xyz Float32Array. */
export function computePositionsBounds(positions: Float32Array): BoundingBox3D {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!;
    const y = positions[i + 1]!;
    const z = positions[i + 2]!;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  return new BoundingBox3D(
    new Vec3(normalizeSignedZero(minX), normalizeSignedZero(minY), normalizeSignedZero(minZ)),
    new Vec3(normalizeSignedZero(maxX), normalizeSignedZero(maxY), normalizeSignedZero(maxZ)),
  );
}
