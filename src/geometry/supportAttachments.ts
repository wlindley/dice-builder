import type { Manifold, ManifoldToplevel, Vec3 as ManifoldVec3 } from 'manifold-3d';
import type { FinSupportConfig } from '../project';
import type { PolyhedronSpec } from '../shapes';
import { type Point2D, convexHull2D } from './hull2D';

export { type Point2D } from './hull2D';

export const EMBED_UP_MM = 0.15;
const TIP_CLUSTER_EPS_MM = 0.05;
const MIN_PIN_HEIGHT_MM = 0.05;
const CIRCLE_SEGMENTS_PIN = 24;
const CIRCLE_SEGMENTS_RAFT = 12;
const MAX_RAFT_BEVEL_MM = 0.25;

export interface LowestTipLocation {
  readonly x: number;
  readonly y: number;
  readonly minVertexZ: number;
}

export interface PinSupportResult {
  readonly manifold: Manifold;
  readonly baseCircle: readonly Point2D[];
}

function sampleCircle2D(cx: number, cy: number, radius: number, count: number): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count;
    pts.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
  }
  return pts;
}

function pushExpandedHullLayer(
  out: ManifoldVec3[],
  hull: readonly Point2D[],
  offsetMm: number,
  z: number,
): void {
  if (offsetMm > 1e-6) {
    for (const p of hull) {
      for (const q of sampleCircle2D(p.x, p.y, offsetMm, CIRCLE_SEGMENTS_RAFT)) {
        out.push([q.x, q.y, z]);
      }
    }
    return;
  }
  if (offsetMm >= -1e-6) {
    for (const p of hull) out.push([p.x, p.y, z]);
    return;
  }
  const cx = hull.reduce((sum, p) => sum + p.x, 0) / hull.length;
  const cy = hull.reduce((sum, p) => sum + p.y, 0) / hull.length;
  const inset = -offsetMm;
  for (const p of hull) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const dist = Math.hypot(dx, dy);
    const scale = dist > 1e-6 ? Math.max(0.5, (dist - Math.min(dist * 0.5, inset)) / dist) : 1;
    out.push([cx + dx * scale, cy + dy * scale, z]);
  }
}

/** Finds the lowest rotated die vertex (or cluster centroid within 0.05 mm) in print orientation. */
export function findLowestTipXY(spec: PolyhedronSpec): LowestTipLocation {
  if (spec.vertices.length === 0) return { x: 0, y: 0, minVertexZ: 0 };
  const rotated = spec.vertices.map((v) => spec.printOrientation.rotateVec3(v.position));
  let minVertexZ = Infinity;
  for (const rv of rotated) {
    if (rv.z < minVertexZ) minVertexZ = rv.z;
  }
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (const rv of rotated) {
    if (rv.z <= minVertexZ + TIP_CLUSTER_EPS_MM) {
      sumX += rv.x;
      sumY += rv.y;
      count++;
    }
  }
  return { x: sumX / count, y: sumY / count, minVertexZ };
}

/** Builds a vertical tapered pin frustum directly beneath the lowest die tip down to plateZ. */
export function buildBottomTaperedPin(
  wasm: ManifoldToplevel,
  tipX: number,
  tipY: number,
  lowestDieZ: number,
  plateZ: number,
  config: FinSupportConfig,
): PinSupportResult | null {
  if (
    config.bottomTipSupport !== 'tapered-pin' ||
    !Number.isFinite(config.tipBaseDiameterMm) ||
    config.tipBaseDiameterMm <= 0 ||
    !Number.isFinite(config.tipContactDiameterMm) ||
    config.tipContactDiameterMm < 0
  ) {
    return null;
  }
  const pinHeight = lowestDieZ + EMBED_UP_MM - plateZ;
  if (pinHeight <= MIN_PIN_HEIGHT_MM) return null;

  const baseRadius = config.tipBaseDiameterMm * 0.5;
  const rawCyl = wasm.Manifold.cylinder(
    pinHeight, baseRadius, config.tipContactDiameterMm * 0.5, CIRCLE_SEGMENTS_PIN,
  );
  let pin: Manifold;
  try {
    pin = rawCyl.translate([tipX, tipY, plateZ]);
  } finally {
    rawCyl.delete();
  }
  if (pin.status() !== 'NoError' || pin.isEmpty() || pin.volume() <= 0) {
    pin.delete();
    return null;
  }
  return { manifold: pin, baseCircle: sampleCircle2D(tipX, tipY, baseRadius, CIRCLE_SEGMENTS_RAFT) };
}

/** Builds a chamfered resin build-plate raft pad enveloping all fin and tip-pin bases. */
export function buildBaseRaftPad(
  wasm: ManifoldToplevel,
  basePoints: readonly Point2D[],
  plateZ: number,
  config: FinSupportConfig,
): Manifold | null {
  if (
    !config.baseRaftEnabled ||
    !Number.isFinite(config.baseRaftThicknessMm) ||
    config.baseRaftThicknessMm <= 0 ||
    !Number.isFinite(config.baseRaftMarginMm) ||
    config.baseRaftMarginMm < 0 ||
    basePoints.length < 3
  ) {
    return null;
  }
  const hull = convexHull2D(basePoints);
  if (hull.length < 3) return null;

  const bevel = Math.min(MAX_RAFT_BEVEL_MM, config.baseRaftThicknessMm * 0.5);
  const hullPts: ManifoldVec3[] = [];
  pushExpandedHullLayer(hullPts, hull, config.baseRaftMarginMm, plateZ);
  pushExpandedHullLayer(
    hullPts, hull, config.baseRaftMarginMm - bevel, plateZ + config.baseRaftThicknessMm,
  );
  const raft = wasm.Manifold.hull(hullPts);
  if (raft.status() !== 'NoError' || raft.isEmpty() || raft.volume() <= 0) {
    raft.delete();
    return null;
  }
  return raft;
}
