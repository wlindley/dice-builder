import { describe, expect, it } from 'vitest';
import { Vec2, inscribedRadius2D, signedArea2D } from '../math';
import { insetConvexPolygon2D } from './polygonInset';

function regularPolygonCcw(sides: number, circumradius: number): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (2 * Math.PI * i) / sides;
    pts.push(new Vec2(circumradius * Math.cos(angle), circumradius * Math.sin(angle)));
  }
  return pts;
}

describe('insetConvexPolygon2D', () => {
  const square16: readonly Vec2[] = [
    new Vec2(-8, -8),
    new Vec2(8, -8),
    new Vec2(8, 8),
    new Vec2(-8, 8),
  ];

  it('returns boundary2D unchanged when marginMm is zero or negative', () => {
    expect(insetConvexPolygon2D(square16, 0)).toBe(square16);
    expect(insetConvexPolygon2D(square16, -0.5)).toBe(square16);
  });

  it('throws when marginMm is non-finite', () => {
    expect(() => insetConvexPolygon2D(square16, Number.NaN)).toThrow();
    expect(() => insetConvexPolygon2D(square16, Number.POSITIVE_INFINITY)).toThrow();
  });

  it('returns empty array for fewer than 3 vertices or degenerate zero-length edges', () => {
    expect(insetConvexPolygon2D([new Vec2(0, 0), new Vec2(1, 0)], 0.5)).toEqual([]);
    const dupEdge = [new Vec2(0, 0), new Vec2(0, 0), new Vec2(4, 0), new Vec2(0, 4)];
    expect(insetConvexPolygon2D(dupEdge, 0.5)).toEqual([]);
  });

  it('insets a 16x16 square by 1 mm into a 14x14 CCW square', () => {
    const inset = insetConvexPolygon2D(square16, 1);
    expect(inset).toHaveLength(4);
    expect(signedArea2D(inset)).toBeCloseTo(196, 9);
    const expected = [new Vec2(-7, -7), new Vec2(7, -7), new Vec2(7, 7), new Vec2(-7, 7)];
    for (let i = 0; i < 4; i++) {
      expect(inset[i]!.equals(expected[i]!, 1e-9)).toBe(true);
    }
  });

  it('handles CW input polygons by normalizing orientation before insetting', () => {
    const cwSquare = [...square16].reverse();
    const inset = insetConvexPolygon2D(cwSquare, 1);
    expect(inset).toHaveLength(4);
    expect(signedArea2D(inset)).toBeCloseTo(196, 9);
  });

  it('insets an equilateral triangle preserving concentric inradius reduction', () => {
    const tri = regularPolygonCcw(3, 10);
    const origInradius = inscribedRadius2D(tri, new Vec2(0, 0));
    const inset = insetConvexPolygon2D(tri, 1);
    expect(inset).toHaveLength(3);
    expect(signedArea2D(inset)).toBeGreaterThan(0);
    expect(inscribedRadius2D(inset, new Vec2(0, 0))).toBeCloseTo(origInradius - 1, 9);
  });

  it('insets a regular pentagon preserving concentric inradius reduction', () => {
    const pentagon = regularPolygonCcw(5, 8);
    const origInradius = inscribedRadius2D(pentagon, new Vec2(0, 0));
    const inset = insetConvexPolygon2D(pentagon, 0.8);
    expect(inset).toHaveLength(5);
    expect(signedArea2D(inset)).toBeGreaterThan(0);
    expect(inscribedRadius2D(inset, new Vec2(0, 0))).toBeCloseTo(origInradius - 0.8, 9);
  });

  it('returns empty array when marginMm collapses or inverts the polygon', () => {
    expect(insetConvexPolygon2D(square16, 8)).toEqual([]);
    expect(insetConvexPolygon2D(square16, 12)).toEqual([]);

    const thinRect = [new Vec2(-10, -1), new Vec2(10, -1), new Vec2(10, 1), new Vec2(-10, 1)];
    expect(insetConvexPolygon2D(thinRect, 1.5)).toEqual([]);

    const tri = regularPolygonCcw(3, 6);
    expect(insetConvexPolygon2D(tri, 3.5)).toEqual([]);
  });
});
