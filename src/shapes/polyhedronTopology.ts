import { Quaternion, Vec3 } from '../math';
import type { EdgeSegment, VertexSpec } from './types';

const ACUTE_APEX_LIMIT_DEG = 90 - 1e-4;
const DOWNWARD_NORMAL_EPSILON = -1e-6;
const RAD_TO_DEG = 180 / Math.PI;

export interface EdgeRecord {
  readonly a: number;
  readonly b: number;
  readonly faceIndices: number[];
}

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value));
}

function angleDeg(a: Vec3, b: Vec3): number {
  return Math.acos(clampUnit(a.dot(b))) * RAD_TO_DEG;
}

/** Collects unique undirected edges and the faces incident to each edge. */
export function collectEdges(
  faceVertexLoops: readonly (readonly number[])[],
): readonly EdgeRecord[] {
  const edgeMap = new Map<string, EdgeRecord>();
  for (let faceIndex = 0; faceIndex < faceVertexLoops.length; faceIndex++) {
    const loop = faceVertexLoops[faceIndex]!;
    for (let i = 0; i < loop.length; i++) {
      const u = loop[i]!;
      const v = loop[(i + 1) % loop.length]!;
      const a = Math.min(u, v);
      const b = Math.max(u, v);
      const key = `${a}:${b}`;
      let record = edgeMap.get(key);
      if (!record) {
        record = { a, b, faceIndices: [] };
        edgeMap.set(key, record);
      }
      record.faceIndices.push(faceIndex);
    }
  }
  return [...edgeMap.values()];
}

function computeVertexEdgeMetrics(
  position: Vec3,
  outwardNormal: Vec3,
  neighborPositions: readonly Vec3[],
): { readonly minEdgeAngleDeg: number; readonly isAcuteTip: boolean } {
  const edgeDirs = neighborPositions.map((n) => n.sub(position).normalized());
  let minPairAngle = 180;
  for (let i = 0; i < edgeDirs.length; i++) {
    for (let j = i + 1; j < edgeDirs.length; j++) {
      const pairAngle = angleDeg(edgeDirs[i]!, edgeDirs[j]!);
      if (pairAngle < minPairAngle) {
        minPairAngle = pairAngle;
      }
    }
  }
  // Full cone apex angle around -outwardNormal distinguishes 90 deg octahedron tips from < 90 deg acute tips.
  const inwardNormal = outwardNormal.negate();
  let maxHalfApex = 0;
  for (const dir of edgeDirs) {
    const halfApex = angleDeg(dir, inwardNormal);
    if (halfApex > maxHalfApex) {
      maxHalfApex = halfApex;
    }
  }
  return {
    minEdgeAngleDeg: minPairAngle,
    isAcuteTip: 2 * maxHalfApex < ACUTE_APEX_LIMIT_DEG,
  };
}

function validateVertexGroups(
  vertexGroups: readonly string[] | undefined,
  vertexCount: number,
): void {
  if (vertexGroups === undefined) return;
  if (vertexGroups.length !== vertexCount) {
    throw new Error(
      `vertexGroups length (${vertexGroups.length}) must match vertices length (${vertexCount})`,
    );
  }
  for (let i = 0; i < vertexGroups.length; i++) {
    if (vertexGroups[i]!.trim().length === 0) {
      throw new Error(`vertexGroups[${i}] must be a non-empty string`);
    }
  }
}

/** Builds VertexSpec entries with averaged outward normals and tip classifications. */
export function buildVertexSpecs(
  vertices: readonly Vec3[],
  faceVertexLoops: readonly (readonly number[])[],
  faceNormals: readonly Vec3[],
  edges: readonly EdgeRecord[],
  vertexGroups?: readonly string[],
): readonly VertexSpec[] {
  validateVertexGroups(vertexGroups, vertices.length);
  const normalSums = vertices.map(() => new Vec3(0, 0, 0));
  for (let f = 0; f < faceVertexLoops.length; f++) {
    const n = faceNormals[f]!;
    for (const vIdx of faceVertexLoops[f]!) {
      normalSums[vIdx] = normalSums[vIdx]!.add(n);
    }
  }

  const neighborSets = vertices.map(() => new Set<number>());
  for (const edge of edges) {
    neighborSets[edge.a]!.add(edge.b);
    neighborSets[edge.b]!.add(edge.a);
  }

  return vertices.map((position, idx) => {
    const outwardNormal = normalSums[idx]!.normalized();
    const neighbors = [...neighborSets[idx]!].map((nIdx) => vertices[nIdx]!);
    const metrics = computeVertexEdgeMetrics(position, outwardNormal, neighbors);
    return { position, outwardNormal, ...metrics, group: vertexGroups?.[idx] ?? 'corner' };
  });
}

/** Selects the canonical downward-pointing print orientation quaternion. */
export function computePrintOrientation(
  vertexSpecs: readonly VertexSpec[],
  explicitTipIndex?: number,
): Quaternion {
  let tipIndex = explicitTipIndex;
  if (tipIndex === undefined) {
    let bestZ = Infinity;
    for (let i = 0; i < vertexSpecs.length; i++) {
      const v = vertexSpecs[i]!;
      if (v.isAcuteTip && v.position.z < bestZ) {
        bestZ = v.position.z;
        tipIndex = i;
      }
    }
  }
  const target = vertexSpecs[tipIndex ?? 0]!;
  return Quaternion.fromUnitVectors(target.outwardNormal, new Vec3(0, 0, -1));
}

/** Extracts edges whose incident faces both face downward in printOrientation. */
export function extractFinEdges(
  vertices: readonly Vec3[],
  faceNormals: readonly Vec3[],
  edges: readonly EdgeRecord[],
  printOrientation: Quaternion,
): readonly EdgeSegment[] {
  const rotatedNormals = faceNormals.map((n) => printOrientation.rotateVec3(n));
  const result: EdgeSegment[] = [];
  for (const edge of edges) {
    const allDownward =
      edge.faceIndices.length > 0 &&
      edge.faceIndices.every((f) => rotatedNormals[f]!.z < DOWNWARD_NORMAL_EPSILON);
    if (allDownward) {
      result.push({ start: vertices[edge.a]!, end: vertices[edge.b]! });
    }
  }
  return Object.freeze(result);
}
