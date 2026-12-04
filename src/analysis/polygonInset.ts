import { Vec2, ensureCcw, signedArea2D } from '../math';

const EDGE_EPS = 1e-9;
const AREA_EPS = 1e-9;
const HALF_PLANE_TOL = 1e-6;

interface ShiftedEdgeLine {
  readonly point: Vec2;
  readonly dir: Vec2;
  readonly normal: Vec2;
  readonly origA: Vec2;
}

function buildShiftedLines(ring: readonly Vec2[], marginMm: number): ShiftedEdgeLine[] | null {
  const n = ring.length;
  const lines: ShiftedEdgeLine[] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    const dir = b.sub(a);
    if (dir.length <= EDGE_EPS) {
      return null;
    }
    const normal = new Vec2(-dir.y, dir.x).normalized();
    lines.push({
      point: a.add(normal.scale(marginMm)),
      dir,
      normal,
      origA: a,
    });
  }
  return lines;
}

function intersectLines(l1: ShiftedEdgeLine, l2: ShiftedEdgeLine): Vec2 | null {
  const denom = l1.dir.cross(l2.dir);
  if (Math.abs(denom) <= EDGE_EPS) {
    return null;
  }
  const t = l2.point.sub(l1.point).cross(l2.dir) / denom;
  return l1.point.add(l1.dir.scale(t));
}

function isVertexValid(
  v: Vec2,
  lines: readonly ShiftedEdgeLine[],
  marginMm: number,
): boolean {
  for (const line of lines) {
    const offset = v.sub(line.origA);
    if (line.dir.cross(offset) <= EDGE_EPS) {
      return false;
    }
    // Reject vertices that crossed past another shifted half-plane on collapsed edges.
    if (line.normal.dot(offset) < marginMm - HALF_PLANE_TOL) {
      return false;
    }
  }
  return true;
}

function isInsetValid(
  inset: readonly Vec2[],
  lines: readonly ShiftedEdgeLine[],
  marginMm: number,
): boolean {
  if (signedArea2D(inset) <= AREA_EPS) {
    return false;
  }
  const n = inset.length;
  for (let i = 0; i < n; i++) {
    const v = inset[i]!;
    const vNext = inset[(i + 1) % n]!;
    if (!isVertexValid(v, lines, marginMm)) {
      return false;
    }
    if (vNext.sub(v).dot(lines[i]!.dir) <= EDGE_EPS) {
      return false;
    }
  }
  return true;
}

/** Insets a CCW convex 2D polygon inward by marginMm; returns [] if collapsed. */
export function insetConvexPolygon2D(
  boundary2D: readonly Vec2[],
  marginMm: number,
): readonly Vec2[] {
  if (!Number.isFinite(marginMm)) {
    throw new Error(`marginMm must be finite, got ${marginMm}`);
  }
  if (marginMm <= 0) {
    return boundary2D;
  }
  if (boundary2D.length < 3) {
    return [];
  }
  const ccw = ensureCcw(boundary2D);
  const lines = buildShiftedLines(ccw, marginMm);
  if (!lines) {
    return [];
  }
  const n = lines.length;
  const inset: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const pt = intersectLines(lines[(i + n - 1) % n]!, lines[i]!);
    if (!pt) {
      return [];
    }
    inset.push(pt);
  }
  return isInsetValid(inset, lines, marginMm) ? Object.freeze(inset) : [];
}
