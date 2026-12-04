import { type Polygon2D, Vec2 } from '../math';

const EDGE_EPS = 1e-9;
const RAY_EPS = 1e-6;

interface RingEdge {
  readonly a: Vec2;
  readonly b: Vec2;
  readonly dir: Vec2;
  readonly inwardNormal: Vec2;
}

function collectPolygonEdges(poly: Polygon2D): RingEdge[] {
  const edges: RingEdge[] = [];
  const rings = [poly.outer, ...poly.holes];
  for (const ring of rings) {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % n]!;
      const dir = b.sub(a);
      if (dir.length > EDGE_EPS) {
        edges.push({ a, b, dir, inwardNormal: new Vec2(-dir.y, dir.x).normalized() });
      }
    }
  }
  return edges;
}

function rayHitDistance(origin: Vec2, rayDir: Vec2, edge: RingEdge): number | null {
  // Only count opposing edges whose inward normal points back against the ray.
  if (edge.inwardNormal.dot(rayDir) >= -RAY_EPS) {
    return null;
  }
  const denom = rayDir.cross(edge.dir);
  if (Math.abs(denom) <= EDGE_EPS) {
    return null;
  }
  const delta = edge.a.sub(origin);
  const t = delta.cross(edge.dir) / denom;
  const u = delta.cross(rayDir) / denom;
  if (t > RAY_EPS && u >= -EDGE_EPS && u <= 1 + EDGE_EPS) {
    return t;
  }
  return null;
}

function minPolygonStrokeWidth(poly: Polygon2D): number | null {
  const edges = collectPolygonEdges(poly);
  let minWidth = Infinity;
  for (let i = 0; i < edges.length; i++) {
    const src = edges[i]!;
    const mid = src.a.add(src.b).scale(0.5);
    let nearestHit = Infinity;
    for (let j = 0; j < edges.length; j++) {
      if (i === j) continue;
      const dist = rayHitDistance(mid, src.inwardNormal, edges[j]!);
      if (dist !== null && dist < nearestHit) {
        nearestHit = dist;
      }
    }
    if (nearestHit < minWidth) {
      minWidth = nearestHit;
    }
  }
  return Number.isFinite(minWidth) ? minWidth : null;
}

/** Estimates minimum stroke width by shooting inward-normal rays from segment midpoints. */
export function measureMinStrokeWidthMm(polygons: readonly Polygon2D[]): number | null {
  if (polygons.length === 0) {
    return null;
  }
  let minWidth = Infinity;
  for (const poly of polygons) {
    const width = minPolygonStrokeWidth(poly);
    if (width !== null && width < minWidth) {
      minWidth = width;
    }
  }
  return Number.isFinite(minWidth) ? minWidth : null;
}
