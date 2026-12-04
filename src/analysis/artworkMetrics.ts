import {
  Polygon2D,
  Vec2,
  ensureCcw,
  inscribedRadius2D,
  pointToSegmentDistance2D,
  polygonCentroid2D,
} from '../math';
import type { FaceSlotSpec } from '../shapes';
import type { VectorArtwork2D } from '../vector';

export { measureMinStrokeWidthMm } from './strokeWidth';

const DEG_TO_RAD = Math.PI / 180;
const INSIDE_EPS = 1e-9;
const MAX_ISLAND_ASPECT_RATIO = 2.5;

export interface FragileIslandFinding {
  readonly diameterMm: number;
  readonly aspectRatio: number;
  readonly reason: 'width' | 'aspect';
}

function transformRing(ring: readonly Vec2[], radians: number, offset: Vec2): Vec2[] {
  return ring.map((pt) => pt.rotate(radians).add(offset));
}

/** Places local artwork polygons into face 2D coordinates using slot and face overrides. */
export function transformArtworkToFace2D(
  artwork: VectorArtwork2D,
  slot: FaceSlotSpec,
  offsetXMm: number,
  offsetYMm: number,
  rotationDeg: number,
): readonly Polygon2D[] {
  const rad = (slot.rotationDeg + rotationDeg) * DEG_TO_RAD;
  const offset = new Vec2(slot.anchor2D.x + offsetXMm, slot.anchor2D.y + offsetYMm);
  return Object.freeze(
    artwork.polygons.map(
      (poly) =>
        new Polygon2D(
          transformRing(poly.outer, rad, offset),
          poly.holes.map((hole) => transformRing(hole, rad, offset)),
        ),
    ),
  );
}

function isStrictlyInsideConvexCcw(pt: Vec2, boundaryCcw: readonly Vec2[]): boolean {
  const n = boundaryCcw.length;
  for (let i = 0; i < n; i++) {
    const a = boundaryCcw[i]!;
    const b = boundaryCcw[(i + 1) % n]!;
    if (b.sub(a).cross(pt.sub(a)) <= INSIDE_EPS) {
      return false;
    }
  }
  return true;
}

function minDistanceToBoundary(pt: Vec2, boundaryCcw: readonly Vec2[]): number {
  const n = boundaryCcw.length;
  let minDist = Infinity;
  for (let i = 0; i < n; i++) {
    const d = pointToSegmentDistance2D(pt, boundaryCcw[i]!, boundaryCcw[(i + 1) % n]!);
    if (d < minDist) {
      minDist = d;
    }
  }
  return minDist;
}

/** Returns signed min distance from outer artwork vertices to face boundary (negative if outside). */
export function computeMinEdgeDistanceMm(
  polygons: readonly Polygon2D[],
  boundary2D: readonly Vec2[],
): number | null {
  if (polygons.length === 0 || boundary2D.length < 3) {
    return null;
  }
  const ccw = ensureCcw(boundary2D);
  let minSigned = Infinity;
  for (const poly of polygons) {
    for (const v of poly.outer) {
      const dist = minDistanceToBoundary(v, ccw);
      const signed = isStrictlyInsideConvexCcw(v, ccw) ? dist : dist === 0 ? 0 : -dist;
      if (signed < minSigned) {
        minSigned = signed;
      }
    }
  }
  return Number.isFinite(minSigned) ? minSigned : null;
}

/** Measures enclosed hole islands (0, 4, 6, 8, 9) for minimum width or tall pillar aspect ratio. */
export function measureFragileIslands(
  polygons: readonly Polygon2D[],
  depthMm: number,
  minFeatureWidthMm: number,
): readonly FragileIslandFinding[] {
  const findings: FragileIslandFinding[] = [];
  for (const poly of polygons) {
    for (const hole of poly.holes) {
      const ccwHole = ensureCcw(hole);
      const center = polygonCentroid2D(ccwHole);
      const diameterMm = 2 * inscribedRadius2D(ccwHole, center);
      const aspectRatio = diameterMm > 0 ? depthMm / diameterMm : depthMm > 0 ? Infinity : 0;
      if (diameterMm < minFeatureWidthMm) {
        findings.push({ diameterMm, aspectRatio, reason: 'width' });
      } else if (diameterMm > 0 && aspectRatio > MAX_ISLAND_ASPECT_RATIO) {
        findings.push({ diameterMm, aspectRatio, reason: 'aspect' });
      }
    }
  }
  return Object.freeze(findings);
}
