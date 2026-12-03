import type opentype from 'opentype.js';
import {
  BoundingBox2D,
  Polygon2D,
  Vec2,
  pointToSegmentDistance2D,
  signedArea2D,
} from '../math';
import type { CurveQuality } from './types';

interface FlattenParams {
  readonly toleranceMm: number;
  readonly maxDepth: number;
}

const QUALITY_PARAMS: Record<CurveQuality, FlattenParams> = {
  preview: { toleranceMm: 0.04, maxDepth: 5 },
  export: { toleranceMm: 0.008, maxDepth: 8 },
};

const POINT_EPSILON = 1e-7;
const MIN_RING_AREA = 1e-9;

function pushPoint(ring: Vec2[], point: Vec2): void {
  const last = ring[ring.length - 1];
  if (!last || !last.equals(point, POINT_EPSILON)) {
    ring.push(point);
  }
}

function mid(a: Vec2, b: Vec2): Vec2 {
  return new Vec2((a.x + b.x) * 0.5, (a.y + b.y) * 0.5);
}

function flattenQuadratic(
  p0: Vec2, p1: Vec2, p2: Vec2,
  params: FlattenParams, depth: number, out: Vec2[],
): void {
  if (depth >= params.maxDepth || pointToSegmentDistance2D(p1, p0, p2) <= params.toleranceMm) {
    pushPoint(out, p2);
    return;
  }
  const q0 = mid(p0, p1);
  const q1 = mid(p1, p2);
  const m = mid(q0, q1);
  flattenQuadratic(p0, q0, m, params, depth + 1, out);
  flattenQuadratic(m, q1, p2, params, depth + 1, out);
}

function flattenCubic(
  p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2,
  params: FlattenParams, depth: number, out: Vec2[],
): void {
  const err = Math.max(
    pointToSegmentDistance2D(p1, p0, p3),
    pointToSegmentDistance2D(p2, p0, p3),
  );
  if (depth >= params.maxDepth || err <= params.toleranceMm) {
    pushPoint(out, p3);
    return;
  }
  const q0 = mid(p0, p1);
  const q1 = mid(p1, p2);
  const q2 = mid(p2, p3);
  const r0 = mid(q0, q1);
  const r1 = mid(q1, q2);
  const m = mid(r0, r1);
  flattenCubic(p0, q0, r0, m, params, depth + 1, out);
  flattenCubic(m, r1, q2, p3, params, depth + 1, out);
}

function finalizeRing(ring: Vec2[], rings: Vec2[][]): void {
  if (ring.length > 1 && ring[ring.length - 1]!.equals(ring[0]!, POINT_EPSILON)) {
    ring.pop();
  }
  if (ring.length >= 3 && Math.abs(signedArea2D(ring)) > MIN_RING_AREA) {
    rings.push(ring);
  }
}

function extractClosedRings(
  commands: readonly opentype.PathCommand[],
  quality: CurveQuality,
): Vec2[][] {
  const params = QUALITY_PARAMS[quality];
  const rings: Vec2[][] = [];
  let current: Vec2[] = [];
  let cursor = new Vec2(0, 0);

  // Negate Y on every command to convert opentype.js Y-down space into math Y-up space.
  for (const cmd of commands) {
    if (cmd.type === 'M') {
      finalizeRing(current, rings);
      cursor = new Vec2(cmd.x, -cmd.y);
      current = [cursor];
    } else if (cmd.type === 'L') {
      cursor = new Vec2(cmd.x, -cmd.y);
      pushPoint(current, cursor);
    } else if (cmd.type === 'Q') {
      const end = new Vec2(cmd.x, -cmd.y);
      flattenQuadratic(cursor, new Vec2(cmd.x1, -cmd.y1), end, params, 0, current);
      cursor = end;
    } else if (cmd.type === 'C') {
      const end = new Vec2(cmd.x, -cmd.y);
      flattenCubic(cursor, new Vec2(cmd.x1, -cmd.y1), new Vec2(cmd.x2, -cmd.y2), end, params, 0, current);
      cursor = end;
    } else {
      finalizeRing(current, rings);
      current = [];
    }
  }
  finalizeRing(current, rings);
  return rings;
}

function ringContainsPoint(ring: readonly Vec2[], bounds: BoundingBox2D, point: Vec2): boolean {
  if (point.x < bounds.minX || point.x > bounds.maxX || point.y < bounds.minY || point.y > bounds.maxY) {
    return false;
  }
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if ((a.y > point.y) !== (b.y > point.y)) {
      const intersectX = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
      if (point.x < intersectX) {
        inside = !inside;
      }
    }
  }
  return inside;
}

interface RingGroup {
  readonly outer: readonly Vec2[];
  readonly holes: (readonly Vec2[])[];
}

function groupRingsIntoPolygons(rings: readonly (readonly Vec2[])[]): Polygon2D[] {
  // Sorting largest-area-first guarantees every containing ring precedes its nested children.
  const ordered = [...rings].sort((a, b) => Math.abs(signedArea2D(b)) - Math.abs(signedArea2D(a)));
  const boundsList = ordered.map((r) => BoundingBox2D.fromPoints(r));
  const groups: RingGroup[] = [];
  const groupIndexByRing = new Map<number, number>();

  for (let i = 0; i < ordered.length; i++) {
    const probe = ordered[i]![0]!;
    let depth = 0;
    let parentIdx = -1;
    for (let j = 0; j < i; j++) {
      if (ringContainsPoint(ordered[j]!, boundsList[j]!, probe)) {
        depth++;
        parentIdx = j;
      }
    }
    if (depth % 2 === 0) {
      groupIndexByRing.set(i, groups.length);
      groups.push({ outer: ordered[i]!, holes: [] });
    } else {
      const groupIdx = groupIndexByRing.get(parentIdx);
      if (groupIdx !== undefined) {
        groups[groupIdx]!.holes.push(ordered[i]!);
      }
    }
  }
  return groups.map((g) => new Polygon2D(g.outer, g.holes));
}

export function commandsToPolygons(
  commands: readonly opentype.PathCommand[],
  quality: CurveQuality,
): Polygon2D[] {
  const rings = extractClosedRings(commands, quality);
  return rings.length === 0 ? [] : groupRingsIntoPolygons(rings);
}
