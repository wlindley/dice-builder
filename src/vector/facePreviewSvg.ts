import type { Polygon2D, Vec2 } from '../math';

function formatCoord(value: number): string {
  const rounded = Number(value.toFixed(4));
  // Normalize negative zero to '0' so SVG output stays clean.
  return rounded === 0 ? '0' : String(rounded);
}

/** Converts a 2D Y-up math ring into an SVG `d` subpath in Y-down coordinates. */
export function ringToSvgPathD(ring: readonly Vec2[]): string {
  if (ring.length === 0) {
    return '';
  }
  const parts: string[] = [];
  for (let i = 0; i < ring.length; i++) {
    const pt = ring[i]!;
    const cmd = i === 0 ? 'M' : 'L';
    parts.push(`${cmd} ${formatCoord(pt.x)} ${formatCoord(-pt.y)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/** Converts Y-up polygons (outer CCW + hole CW rings) into a single SVG `d` path string. */
export function polygonsToSvgPathD(polygons: readonly Polygon2D[]): string {
  if (polygons.length === 0) {
    return '';
  }
  const subpaths: string[] = [];
  for (const poly of polygons) {
    subpaths.push(ringToSvgPathD(poly.outer));
    for (const hole of poly.holes) {
      subpaths.push(ringToSvgPathD(hole));
    }
  }
  return subpaths.join(' ');
}
