import type { Manifold, ManifoldToplevel, Vec3 as ManifoldVec3 } from 'manifold-3d';
import { type Quaternion, Vec3 } from '../math';
import type { FinSupportConfig } from '../project';
import type { EdgeSegment, PolyhedronSpec } from '../shapes';

const EMBED_UP_MM = 0.15;
const MIN_FIN_LENGTH_MM = 0.5;
const MAX_CLEARANCE_FRACTION = 0.25;

function toManifoldVec3(v: Vec3): ManifoldVec3 {
  return [v.x, v.y, v.z];
}

function buildFinPrismPoints(a: Vec3, b: Vec3, config: FinSupportConfig): ManifoldVec3[] {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const horizLen = Math.hypot(dx, dy);
  const perp = horizLen > 1e-6 ? new Vec3(-dy / horizLen, dx / horizLen, 0) : new Vec3(1, 0, 0);
  const offset = perp.scale(config.finThicknessMm * 0.5);
  const topZ = new Vec3(0, 0, EMBED_UP_MM);
  const botZ = new Vec3(0, 0, -config.finDepthMm);

  return [
    toManifoldVec3(a.add(offset).add(topZ)),
    toManifoldVec3(a.sub(offset).add(topZ)),
    toManifoldVec3(b.add(offset).add(topZ)),
    toManifoldVec3(b.sub(offset).add(topZ)),
    toManifoldVec3(a.add(offset).add(botZ)),
    toManifoldVec3(a.sub(offset).add(botZ)),
    toManifoldVec3(b.add(offset).add(botZ)),
    toManifoldVec3(b.sub(offset).add(botZ)),
  ];
}

function buildSingleFin(
  wasm: ManifoldToplevel,
  edge: EdgeSegment,
  orientation: Quaternion,
  config: FinSupportConfig,
): Manifold | null {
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
  const fin = wasm.Manifold.hull(buildFinPrismPoints(a, b, config));
  if (fin.status() !== 'NoError' || fin.isEmpty() || fin.volume() <= 0) {
    fin.delete();
    return null;
  }
  return fin;
}

/** Builds SLA print-support fins beneath downward-facing die edges in print orientation. */
export function buildFinSupports(
  wasm: ManifoldToplevel,
  spec: PolyhedronSpec,
  config: FinSupportConfig,
): Manifold | null {
  if (
    spec.finEdges.length === 0 ||
    !Number.isFinite(config.finDepthMm) ||
    config.finDepthMm <= 0 ||
    !Number.isFinite(config.finThicknessMm) ||
    config.finThicknessMm <= 0
  ) {
    return null;
  }
  const fins: Manifold[] = [];
  try {
    for (const edge of spec.finEdges) {
      const fin = buildSingleFin(wasm, edge, spec.printOrientation, config);
      if (fin) {
        fins.push(fin);
      }
    }
    if (fins.length === 0) {
      return null;
    }
    if (fins.length === 1) {
      return fins.pop()!;
    }
    return wasm.Manifold.union(fins);
  } finally {
    for (const fin of fins) {
      fin.delete();
    }
  }
}
