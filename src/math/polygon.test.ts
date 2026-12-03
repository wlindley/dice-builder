import { describe, expect, it } from 'vitest';
import {
  BoundingBox2D,
  BoundingBox3D,
  Polygon2D,
  ensureCcw,
  ensureCw,
  inscribedRadius2D,
  pointToSegmentDistance2D,
  polygonCentroid2D,
  signedArea2D,
} from './polygon';
import { Vec2, Vec3 } from './vec';

describe('BoundingBox2D', () => {
  it('computes bounds, width, height, and center from points', () => {
    const box = BoundingBox2D.fromPoints([
      new Vec2(-2, 5),
      new Vec2(4, -1),
      new Vec2(1, 3),
    ]);

    expect(box.minX).toBe(-2);
    expect(box.minY).toBe(-1);
    expect(box.maxX).toBe(4);
    expect(box.maxY).toBe(5);
    expect(box.width).toBe(6);
    expect(box.height).toBe(6);
    expect(box.center.equals(new Vec2(1, 2))).toBe(true);
  });

  it('rejects empty point arrays and inverted bounds', () => {
    expect(() => BoundingBox2D.fromPoints([])).toThrow(/empty/i);
    expect(() => new BoundingBox2D(2, 0, 1, 5)).toThrow(/minX/i);
    expect(() => new BoundingBox2D(0, 5, 2, 1)).toThrow(/minY/i);
  });
});

describe('BoundingBox3D', () => {
  it('computes bounds, size, and center from points', () => {
    const box = BoundingBox3D.fromPoints([
      new Vec3(1, -2, 3),
      new Vec3(-3, 4, 9),
      new Vec3(0, 0, 5),
    ]);

    expect(box.min.equals(new Vec3(-3, -2, 3))).toBe(true);
    expect(box.max.equals(new Vec3(1, 4, 9))).toBe(true);
    expect(box.size.equals(new Vec3(4, 6, 6))).toBe(true);
    expect(box.center.equals(new Vec3(-1, 1, 6))).toBe(true);
  });

  it('rejects empty point arrays and inverted bounds', () => {
    expect(() => BoundingBox3D.fromPoints([])).toThrow(/empty/i);
    expect(() => new BoundingBox3D(new Vec3(2, 0, 0), new Vec3(1, 1, 1))).toThrow(/min/i);
    expect(() => new BoundingBox3D(new Vec3(0, 2, 0), new Vec3(1, 1, 1))).toThrow(/min/i);
    expect(() => new BoundingBox3D(new Vec3(0, 0, 2), new Vec3(1, 1, 1))).toThrow(/min/i);
  });
});

describe('Polygon2D and winding helpers', () => {
  const ccwSquare = [
    new Vec2(0, 0),
    new Vec2(4, 0),
    new Vec2(4, 4),
    new Vec2(0, 4),
  ];
  const cwHole = [
    new Vec2(1, 1),
    new Vec2(1, 2),
    new Vec2(2, 2),
    new Vec2(2, 1),
  ];

  it('computes signedArea2D for CCW, CW, collinear, and short rings', () => {
    expect(signedArea2D(ccwSquare)).toBe(16);
    expect(signedArea2D([...ccwSquare].reverse())).toBe(-16);
    expect(signedArea2D([new Vec2(0, 0), new Vec2(1, 0), new Vec2(2, 0)])).toBe(0);
    expect(signedArea2D([new Vec2(0, 0), new Vec2(1, 0)])).toBe(0);
  });

  it('enforces CCW and CW winding without mutating input arrays', () => {
    const cwSquare = [...ccwSquare].reverse();
    expect(signedArea2D(ensureCcw(cwSquare))).toBeGreaterThan(0);
    expect(signedArea2D(ensureCcw(ccwSquare))).toBeGreaterThan(0);
    expect(signedArea2D(ensureCw(ccwSquare))).toBeLessThan(0);
    expect(signedArea2D(ensureCw(cwSquare))).toBeLessThan(0);
    expect(signedArea2D(cwSquare)).toBe(-16);
  });

  it('constructs immutable Polygon2D with CCW outer and CW holes', () => {
    const cwOuter = [...ccwSquare].reverse();
    const ccwHole = [...cwHole].reverse();
    const poly = new Polygon2D(cwOuter, [ccwHole]);

    expect(signedArea2D(poly.outer)).toBe(16);
    expect(poly.holes).toHaveLength(1);
    expect(signedArea2D(poly.holes[0]!)).toBe(-1);

    cwOuter.pop();
    ccwHole.pop();
    expect(poly.outer).toHaveLength(4);
    expect(poly.holes[0]).toHaveLength(4);

    const noHoles = new Polygon2D(ccwSquare);
    expect(noHoles.holes).toEqual([]);
  });

  it('rejects polygons or holes with fewer than 3 vertices', () => {
    expect(() => new Polygon2D([new Vec2(0, 0), new Vec2(1, 0)])).toThrow(/at least 3/i);
    expect(() => new Polygon2D(ccwSquare, [[new Vec2(1, 1), new Vec2(2, 2)]])).toThrow(
      /at least 3/i,
    );
  });
});

describe('polygonCentroid2D, pointToSegmentDistance2D, and inscribedRadius2D', () => {
  it('computes area-weighted centroid for non-uniform and degenerate rings', () => {
    const rightTriangle = [new Vec2(0, 0), new Vec2(3, 0), new Vec2(0, 3)];
    expect(polygonCentroid2D(rightTriangle).equals(new Vec2(1, 1))).toBe(true);

    const collinear = [new Vec2(0, 0), new Vec2(2, 0), new Vec2(4, 0)];
    expect(polygonCentroid2D(collinear).equals(new Vec2(2, 0))).toBe(true);

    expect(() => polygonCentroid2D([])).toThrow(/empty/i);
  });

  it('computes point-to-segment distance for interior, endpoint, and degenerate segments', () => {
    const a = new Vec2(0, 0);
    const b = new Vec2(4, 0);

    expect(pointToSegmentDistance2D(new Vec2(2, 3), a, b)).toBeCloseTo(3, 12);
    expect(pointToSegmentDistance2D(new Vec2(-3, 4), a, b)).toBeCloseTo(5, 12);
    expect(pointToSegmentDistance2D(new Vec2(7, 4), a, b)).toBeCloseTo(5, 12);
    expect(pointToSegmentDistance2D(new Vec2(3, 4), a, a)).toBeCloseTo(5, 12);
  });

  it('computes inscribedRadius2D from centroid or explicit center and rejects < 3 vertices', () => {
    const rect = [
      new Vec2(-2, -1),
      new Vec2(2, -1),
      new Vec2(2, 1),
      new Vec2(-2, 1),
    ];
    expect(inscribedRadius2D(rect)).toBeCloseTo(1, 12);
    expect(inscribedRadius2D(rect, new Vec2(1.5, 0))).toBeCloseTo(0.5, 12);

    const side = 2;
    const h = (Math.sqrt(3) / 2) * side;
    const eqTri = [
      new Vec2(-1, -h / 3),
      new Vec2(1, -h / 3),
      new Vec2(0, (2 * h) / 3),
    ];
    expect(inscribedRadius2D(eqTri)).toBeCloseTo(h / 3, 12);

    expect(() => inscribedRadius2D([new Vec2(0, 0), new Vec2(1, 0)])).toThrow(/at least 3/i);
  });
});
