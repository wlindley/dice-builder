import type { Manifold, ManifoldToplevel, Vec3 as ManifoldVec3 } from 'manifold-3d';
import { type Quaternion, Vec3 } from '../math';
import type { FinSupportConfig } from '../project';
import type { EdgeSegment, PolyhedronSpec } from '../shapes';
import {
  EMBED_UP_MM,
  type Point2D,
  buildBaseRaftPad,
  buildBottomTaperedPin,
  findLowestTipXY,
} from './supportAttachments';

const MIN_FIN_LENGTH_MM = 0.5;
const MAX_CLEARANCE_FRACTION = 0.25;
const MIN_FIN_HEIGHT_EPS_MM = 0.05;

interface FinBuildResult {
  readonly manifold: Manifold;
  readonly baseCorners: readonly Point2D[];
}

function toManifoldVec3(v: Vec3): ManifoldVec3 {
  return [v.x, v.y, v.z];
}

function buildFinFootprint(
  a: Vec3,
  b: Vec3,
  finThicknessMm: number,
): readonly [Vec3, Vec3, Vec3, Vec3] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const horizLen = Math.hypot(dx, dy);
  const perp = horizLen > 1e-6 ? new Vec3(-dy / horizLen, dx / horizLen, 0) : new Vec3(1, 0, 0);
  const offset = perp.scale(finThicknessMm * 0.5);
  return [a.add(offset), a.sub(offset), b.add(offset), b.sub(offset)];
}

function buildFinPrismPoints(
  a: Vec3,
  b: Vec3,
  corners: readonly [Vec3, Vec3, Vec3, Vec3],
  plateZ: number,
): ManifoldVec3[] {
  const [aPlus, aMinus, bPlus, bMinus] = corners;
  return [
    toManifoldVec3(new Vec3(aPlus.x, aPlus.y, a.z + EMBED_UP_MM)),
    toManifoldVec3(new Vec3(aMinus.x, aMinus.y, a.z + EMBED_UP_MM)),
    toManifoldVec3(new Vec3(bPlus.x, bPlus.y, b.z + EMBED_UP_MM)),
    toManifoldVec3(new Vec3(bMinus.x, bMinus.y, b.z + EMBED_UP_MM)),
    toManifoldVec3(new Vec3(aPlus.x, aPlus.y, plateZ)),
    toManifoldVec3(new Vec3(aMinus.x, aMinus.y, plateZ)),
    toManifoldVec3(new Vec3(bPlus.x, bPlus.y, plateZ)),
    toManifoldVec3(new Vec3(bMinus.x, bMinus.y, plateZ)),
  ];
}

function buildSingleFin(
  wasm: ManifoldToplevel,
  edge: EdgeSegment,
  orientation: Quaternion,
  plateZ: number,
  config: FinSupportConfig,
): FinBuildResult | null {
  const p0 = orientation.rotateVec3(edge.start);
  const p1 = orientation.rotateVec3(edge.end);
  const delta = p1.sub(p0);
  const edgeLen = delta.length;
  if (edgeLen <= 1e-6) return null;
  const clearance = Math.min(Math.max(0, config.tipClearanceMm), edgeLen * MAX_CLEARANCE_FRACTION);
  if (edgeLen - 2 * clearance < MIN_FIN_LENGTH_MM) return null;

  const unitDir = delta.scale(1 / edgeLen);
  const a = p0.add(unitDir.scale(clearance));
  const b = p1.sub(unitDir.scale(clearance));
  // Skip edges whose trimmed endpoints already sit at or below the flat build-plate plane.
  if (a.z + EMBED_UP_MM <= plateZ + MIN_FIN_HEIGHT_EPS_MM && b.z + EMBED_UP_MM <= plateZ + MIN_FIN_HEIGHT_EPS_MM) {
    return null;
  }

  const corners = buildFinFootprint(a, b, config.finThicknessMm);
  const fin = wasm.Manifold.hull(buildFinPrismPoints(a, b, corners, plateZ));
  if (fin.status() !== 'NoError' || fin.isEmpty() || fin.volume() <= 0) {
    fin.delete();
    return null;
  }
  return { manifold: fin, baseCorners: corners.map((c) => ({ x: c.x, y: c.y })) };
}

/** Builds SLA print-support fins, optional bottom tapered pin, and optional build-plate raft pad. */
export function buildFinSupports(
  wasm: ManifoldToplevel,
  spec: PolyhedronSpec,
  config: FinSupportConfig,
  minDieZ?: number,
): Manifold | null {
  if (
    spec.finEdges.length === 0 ||
    !Number.isFinite(config.finDepthMm) ||
    config.finDepthMm < 0 ||
    !Number.isFinite(config.finThicknessMm) ||
    config.finThicknessMm <= 0
  ) {
    return null;
  }
  const tip = findLowestTipXY(spec);
  const lowestDieZ = minDieZ !== undefined && Number.isFinite(minDieZ) ? minDieZ : tip.minVertexZ;
  const plateZ = lowestDieZ - Math.max(0, config.finDepthMm);

  const parts: Manifold[] = [];
  const basePoints: Point2D[] = [];
  try {
    for (const edge of spec.finEdges) {
      const fin = buildSingleFin(wasm, edge, spec.printOrientation, plateZ, config);
      if (!fin) continue;
      parts.push(fin.manifold);
      basePoints.push(...fin.baseCorners);
    }
    const pin = buildBottomTaperedPin(wasm, tip.x, tip.y, lowestDieZ, plateZ, config);
    if (pin) {
      parts.push(pin.manifold);
      basePoints.push(...pin.baseCircle);
    }
    const raft = buildBaseRaftPad(wasm, basePoints, plateZ, config);
    if (raft) parts.push(raft);

    if (parts.length === 0) return null;
    if (parts.length === 1) return parts.pop()!;
    return wasm.Manifold.union(parts);
  } finally {
    for (const part of parts) part.delete();
  }
}
