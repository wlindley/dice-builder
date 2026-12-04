import {
  BoundingBox2D,
  Polygon2D,
  Vec2,
  polygonCentroid2D,
  signedArea2D,
} from '../math';
import type { VectorArtwork2D } from './types';

/** Computes the combined axis-aligned bounding box of non-empty polygons. */
export function boundsOfPolygons(polygons: readonly Polygon2D[]): BoundingBox2D {
  const points: Vec2[] = [];
  for (const poly of polygons) {
    for (const pt of poly.outer) {
      points.push(pt);
    }
  }
  return BoundingBox2D.fromPoints(points);
}

/** Computes signed-area-weighted centroid across outer and hole rings. */
export function computeOpticalCenter(polygons: readonly Polygon2D[]): Vec2 {
  let totalArea = 0;
  let weightedX = 0;
  let weightedY = 0;
  for (const poly of polygons) {
    const rings = [poly.outer, ...poly.holes];
    for (const ring of rings) {
      // Holes carry negative signed area, subtracting hole mass from the weighted sum.
      const area = signedArea2D(ring);
      const centroid = polygonCentroid2D(ring);
      totalArea += area;
      weightedX += centroid.x * area;
      weightedY += centroid.y * area;
    }
  }
  if (Math.abs(totalArea) <= 1e-12) {
    return new Vec2(0, 0);
  }
  return new Vec2(weightedX / totalArea, weightedY / totalArea);
}

function mapRing(ring: readonly Vec2[], fn: (pt: Vec2) => Vec2): Vec2[] {
  return ring.map(fn);
}

/** Uniformly scales polygons to fit `targetMm` and centers their bounding box at `(0, 0)`. */
export function finalizeScaledArtwork(
  polygons: readonly Polygon2D[],
  targetMm: number,
  scaleBy: 'height' | 'maxDim',
): VectorArtwork2D {
  if (!Number.isFinite(targetMm) || targetMm <= 0) {
    throw new Error(`Target size must be a positive finite number, got ${targetMm}`);
  }
  if (polygons.length === 0) {
    throw new Error('Cannot build VectorArtwork2D from zero closed polygons');
  }
  const rawBounds = boundsOfPolygons(polygons);
  const referenceDim =
    scaleBy === 'height' ? rawBounds.height : Math.max(rawBounds.width, rawBounds.height);
  if (referenceDim <= 1e-12) {
    throw new Error('Cannot scale degenerate zero-size polygons');
  }

  const factor = targetMm / referenceDim;
  const center = rawBounds.center;
  const xform = (pt: Vec2): Vec2 => pt.sub(center).scale(factor);
  const normalized = Object.freeze(
    polygons.map(
      (poly) =>
        new Polygon2D(
          mapRing(poly.outer, xform),
          poly.holes.map((hole) => mapRing(hole, xform)),
        ),
    ),
  );
  return {
    polygons: normalized,
    bounds: boundsOfPolygons(normalized),
    opticalCenter: computeOpticalCenter(normalized),
  };
}
