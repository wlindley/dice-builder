import { describe, expect, it } from 'vitest';
import { BoundingBox2D, Polygon2D, Vec2 } from '../math';
import type { FaceSlotSpec } from '../shapes';
import type { VectorArtwork2D } from '../vector';
import {
  computeMinEdgeDistanceMm,
  measureFragileIslands,
  measureMinStrokeWidthMm,
  transformArtworkToFace2D,
} from './artworkMetrics';

function makeRectPolygon(cx: number, cy: number, w: number, h: number): Polygon2D {
  const hw = w * 0.5;
  const hh = h * 0.5;
  return new Polygon2D([
    new Vec2(cx - hw, cy - hh),
    new Vec2(cx + hw, cy - hh),
    new Vec2(cx + hw, cy + hh),
    new Vec2(cx - hw, cy + hh),
  ]);
}

function makeArtwork(polygons: readonly Polygon2D[]): VectorArtwork2D {
  const pts = polygons.flatMap((p) => p.outer);
  const bounds = pts.length > 0 ? BoundingBox2D.fromPoints(pts) : new BoundingBox2D(0, 0, 0, 0);
  return {
    polygons,
    bounds,
    opticalCenter: bounds.center,
  };
}

describe('transformArtworkToFace2D', () => {
  it('rotates by slot.rotationDeg + rotationDeg and translates by anchor2D + offset', () => {
    const artwork = makeArtwork([makeRectPolygon(0, 0, 4, 2)]);
    const slot: FaceSlotSpec = {
      slotIndex: 0,
      anchor2D: new Vec2(1, -2),
      rotationDeg: 45,
      maxRadiusMm: 5,
      defaultValue: '1',
    };
    const placed = transformArtworkToFace2D(artwork, slot, 0.5, 1.5, 45);
    expect(placed).toHaveLength(1);
    // Total rotation = 90 deg: 4x2 rect becomes 2x4 rect centered at (1.5, -0.5).
    const bounds = BoundingBox2D.fromPoints(placed[0]!.outer);
    expect(bounds.width).toBeCloseTo(2, 6);
    expect(bounds.height).toBeCloseTo(4, 6);
    expect(bounds.center.equals(new Vec2(1.5, -0.5), 1e-6)).toBe(true);
  });

  it('preserves and transforms polygon holes alongside outer ring', () => {
    const outer = makeRectPolygon(0, 0, 6, 6).outer;
    const hole = makeRectPolygon(0, 0, 2, 2).outer;
    const artwork = makeArtwork([new Polygon2D(outer, [hole])]);
    const slot: FaceSlotSpec = {
      slotIndex: 0,
      anchor2D: new Vec2(2, 3),
      rotationDeg: 0,
      maxRadiusMm: 5,
      defaultValue: '0',
    };
    const placed = transformArtworkToFace2D(artwork, slot, -1, 0, 0);
    expect(placed[0]!.holes).toHaveLength(1);
    const holeBounds = BoundingBox2D.fromPoints(placed[0]!.holes[0]!);
    expect(holeBounds.center.equals(new Vec2(1, 3), 1e-6)).toBe(true);
  });
});

describe('computeMinEdgeDistanceMm', () => {
  const square16 = [
    new Vec2(-8, -8),
    new Vec2(8, -8),
    new Vec2(8, 8),
    new Vec2(-8, 8),
  ];

  it('returns null when polygons array is empty', () => {
    expect(computeMinEdgeDistanceMm([], square16)).toBeNull();
  });

  it('returns positive minimum distance when all vertices are strictly inside', () => {
    const insideRect = [makeRectPolygon(0, 0, 12, 10)];
    // X extends to +-6 (distance 2), Y extends to +-5 (distance 3).
    expect(computeMinEdgeDistanceMm(insideRect, square16)).toBeCloseTo(2, 9);
  });

  it('returns negative signed distance when any vertex lies outside boundary2D', () => {
    const protrudingRect = [makeRectPolygon(3, 0, 12, 4)];
    // Right edge at x = +9 protrudes 1 mm outside x = +8.
    expect(computeMinEdgeDistanceMm(protrudingRect, square16)).toBeCloseTo(-1, 9);
  });

  it('returns 0 when a vertex touches the boundary edge', () => {
    const touchingRect = [makeRectPolygon(2, 0, 12, 4)];
    // Right edge at x = +8 lies directly on boundary edge.
    expect(computeMinEdgeDistanceMm(touchingRect, square16)).toBeCloseTo(0, 9);
  });
});

describe('measureFragileIslands', () => {
  it('flags narrow enclosed islands below minFeatureWidthMm with reason width', () => {
    const outer = makeRectPolygon(0, 0, 6, 6).outer;
    const tinyHole = makeRectPolygon(0, 0, 0.2, 0.4).outer;
    const findings = measureFragileIslands([new Polygon2D(outer, [tinyHole])], 0.8, 0.25);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.diameterMm).toBeCloseTo(0.2, 6);
    expect(findings[0]!.reason).toBe('width');
  });

  it('flags tall thin islands with depth/diameter > 2.5 as aspect', () => {
    const outer = makeRectPolygon(0, 0, 8, 8).outer;
    const hole = makeRectPolygon(0, 0, 0.6, 0.6).outer;
    // diameter = 0.6 >= 0.25, depth = 1.8 => aspectRatio = 3.0 > 2.5
    const findings = measureFragileIslands([new Polygon2D(outer, [hole])], 1.8, 0.25);
    expect(findings).toHaveLength(1);
    expect(findings[0]!.diameterMm).toBeCloseTo(0.6, 6);
    expect(findings[0]!.aspectRatio).toBeCloseTo(3.0, 6);
    expect(findings[0]!.reason).toBe('aspect');
  });

  it('returns empty array when islands meet width and aspect ratio limits', () => {
    const outer = makeRectPolygon(0, 0, 8, 8).outer;
    const hole = makeRectPolygon(0, 0, 2, 2).outer;
    expect(measureFragileIslands([new Polygon2D(outer, [hole])], 0.8, 0.25)).toEqual([]);
  });
});

describe('measureMinStrokeWidthMm', () => {
  it('returns null for empty polygon list', () => {
    expect(measureMinStrokeWidthMm([])).toBeNull();
  });

  it('measures minimum width of a thin rectangular bar', () => {
    const thinBar = [makeRectPolygon(0, 0, 8, 0.12)];
    expect(measureMinStrokeWidthMm(thinBar)).toBeCloseTo(0.12, 6);
  });

  it('measures wall thickness of a hollow frame across outer and hole contours', () => {
    const outer = makeRectPolygon(0, 0, 10, 10).outer;
    const hole = makeRectPolygon(0, 0, 9.2, 9.2).outer;
    // Wall thickness = (10 - 9.2) / 2 = 0.4 mm.
    expect(measureMinStrokeWidthMm([new Polygon2D(outer, [hole])])).toBeCloseTo(0.4, 6);
  });
});
