import { Vec2, Vec3 } from './vec';

const DEGENERATE_AREA_EPSILON = 1e-12;

/** Immutable axis-aligned 2D bounding box. */
export class BoundingBox2D {
  public readonly minX: number;
  public readonly minY: number;
  public readonly maxX: number;
  public readonly maxY: number;

  public constructor(minX: number, minY: number, maxX: number, maxY: number) {
    if (minX > maxX) {
      throw new Error(`Invalid BoundingBox2D: minX (${minX}) > maxX (${maxX})`);
    }
    if (minY > maxY) {
      throw new Error(`Invalid BoundingBox2D: minY (${minY}) > maxY (${maxY})`);
    }
    this.minX = minX;
    this.minY = minY;
    this.maxX = maxX;
    this.maxY = maxY;
  }

  public get width(): number {
    return this.maxX - this.minX;
  }

  public get height(): number {
    return this.maxY - this.minY;
  }

  public get center(): Vec2 {
    return new Vec2((this.minX + this.maxX) * 0.5, (this.minY + this.maxY) * 0.5);
  }

  public static fromPoints(pts: readonly Vec2[]): BoundingBox2D {
    if (pts.length === 0) {
      throw new Error('Cannot compute BoundingBox2D from an empty point list');
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return new BoundingBox2D(minX, minY, maxX, maxY);
  }
}

/** Immutable axis-aligned 3D bounding box. */
export class BoundingBox3D {
  public readonly min: Vec3;
  public readonly max: Vec3;

  public constructor(min: Vec3, max: Vec3) {
    if (min.x > max.x || min.y > max.y || min.z > max.z) {
      throw new Error('Invalid BoundingBox3D: min exceeds max on at least one axis');
    }
    this.min = min;
    this.max = max;
  }

  public get size(): Vec3 {
    return this.max.sub(this.min);
  }

  public get center(): Vec3 {
    return this.min.add(this.max).scale(0.5);
  }

  public static fromPoints(pts: readonly Vec3[]): BoundingBox3D {
    if (pts.length === 0) {
      throw new Error('Cannot compute BoundingBox3D from an empty point list');
    }
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.z < minZ) minZ = p.z;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
      if (p.z > maxZ) maxZ = p.z;
    }
    return new BoundingBox3D(new Vec3(minX, minY, minZ), new Vec3(maxX, maxY, maxZ));
  }
}

/** Immutable 2D polygon with CCW outer ring and CW holes. */
export class Polygon2D {
  public readonly outer: readonly Vec2[];
  public readonly holes: readonly (readonly Vec2[])[];

  public constructor(
    outer: readonly Vec2[],
    holes: readonly (readonly Vec2[])[] = [],
  ) {
    if (outer.length < 3) {
      throw new Error('Polygon2D outer ring must have at least 3 vertices');
    }
    for (const hole of holes) {
      if (hole.length < 3) {
        throw new Error('Polygon2D hole ring must have at least 3 vertices');
      }
    }
    this.outer = Object.freeze(ensureCcw(outer));
    this.holes = Object.freeze(holes.map((hole) => Object.freeze(ensureCw(hole))));
  }
}

/** Signed shoelace area: positive for CCW, negative for CW. */
export function signedArea2D(ring: readonly Vec2[]): number {
  const n = ring.length;
  if (n < 3) {
    return 0;
  }
  let doubleArea = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    doubleArea += a.cross(b);
  }
  return doubleArea * 0.5;
}

export function ensureCcw(ring: readonly Vec2[]): readonly Vec2[] {
  return signedArea2D(ring) < 0 ? [...ring].reverse() : [...ring];
}

export function ensureCw(ring: readonly Vec2[]): readonly Vec2[] {
  return signedArea2D(ring) > 0 ? [...ring].reverse() : [...ring];
}

function meanPoint2D(ring: readonly Vec2[]): Vec2 {
  let sx = 0;
  let sy = 0;
  for (const p of ring) {
    sx += p.x;
    sy += p.y;
  }
  return new Vec2(sx / ring.length, sy / ring.length);
}

/** Area-weighted polygon centroid, falling back to vertex mean for zero-area rings. */
export function polygonCentroid2D(ring: readonly Vec2[]): Vec2 {
  const n = ring.length;
  if (n === 0) {
    throw new Error('Cannot compute centroid of an empty ring');
  }
  let doubleArea = 0;
  let cxAcc = 0;
  let cyAcc = 0;
  for (let i = 0; i < n; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % n]!;
    const cross = a.cross(b);
    doubleArea += cross;
    cxAcc += (a.x + b.x) * cross;
    cyAcc += (a.y + b.y) * cross;
  }
  if (Math.abs(doubleArea) <= DEGENERATE_AREA_EPSILON) {
    return meanPoint2D(ring);
  }
  const factor = 1 / (3 * doubleArea);
  return new Vec2(cxAcc * factor, cyAcc * factor);
}

export function pointToSegmentDistance2D(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = b.sub(a);
  const lenSq = ab.lengthSquared;
  if (lenSq === 0) {
    return p.distanceTo(a);
  }
  const t = Math.max(0, Math.min(1, p.sub(a).dot(ab) / lenSq));
  return p.distanceTo(a.add(ab.scale(t)));
}

/** Minimum distance from center (default: centroid) to any edge of a convex ring. */
export function inscribedRadius2D(ring: readonly Vec2[], center?: Vec2): number {
  const n = ring.length;
  if (n < 3) {
    throw new Error('Polygon ring must have at least 3 vertices');
  }
  const origin = center ?? polygonCentroid2D(ring);
  let minDist = Infinity;
  for (let i = 0; i < n; i++) {
    const dist = pointToSegmentDistance2D(origin, ring[i]!, ring[(i + 1) % n]!);
    if (dist < minDist) {
      minDist = dist;
    }
  }
  return minDist;
}
