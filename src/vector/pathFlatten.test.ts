import type opentype from 'opentype.js';
import { describe, expect, it } from 'vitest';
import { signedArea2D } from '../math';
import { commandsToPolygons } from './pathFlatten';

describe('commandsToPolygons', () => {
  it('returns an empty array for empty command lists or degenerate outlines', () => {
    expect(commandsToPolygons([], 'preview')).toEqual([]);

    const collinear: opentype.PathCommand[] = [
      { type: 'M', x: 0, y: 0 },
      { type: 'L', x: 5, y: 0 },
      { type: 'L', x: 10, y: 0 },
      { type: 'Z' },
    ];
    expect(commandsToPolygons(collinear, 'preview')).toEqual([]);
  });

  it('flips font Y-down coordinates to math Y-up and enforces CCW outer winding', () => {
    const rectYDown: opentype.PathCommand[] = [
      { type: 'M', x: 0, y: -10 },
      { type: 'L', x: 4, y: -10 },
      { type: 'L', x: 4, y: 0 },
      { type: 'L', x: 0, y: 0 },
      { type: 'Z' },
    ];

    const polys = commandsToPolygons(rectYDown, 'preview');
    expect(polys).toHaveLength(1);
    const poly = polys[0]!;
    expect(poly.holes).toHaveLength(0);
    expect(poly.outer).toHaveLength(4);
    expect(signedArea2D(poly.outer)).toBeCloseTo(40, 6);
    const ys = poly.outer.map((p) => p.y);
    expect(Math.min(...ys)).toBeCloseTo(0, 6);
    expect(Math.max(...ys)).toBeCloseTo(10, 6);
  });

  it('handles duplicate consecutive points and contours without a trailing Z', () => {
    const cmds: opentype.PathCommand[] = [
      { type: 'M', x: 0, y: 0 },
      { type: 'L', x: 0, y: 0 },
      { type: 'L', x: 6, y: 0 },
      { type: 'L', x: 6, y: -6 },
      { type: 'L', x: 0, y: -6 },
    ];

    const polys = commandsToPolygons(cmds, 'preview');
    expect(polys).toHaveLength(1);
    expect(polys[0]!.outer).toHaveLength(4);
    expect(signedArea2D(polys[0]!.outer)).toBeCloseTo(36, 6);
  });

  it('groups single and multiple nested holes regardless of input winding', () => {
    const eightLike: opentype.PathCommand[] = [
      // Outer 10x20
      { type: 'M', x: 0, y: 0 },
      { type: 'L', x: 10, y: 0 },
      { type: 'L', x: 10, y: -20 },
      { type: 'L', x: 0, y: -20 },
      { type: 'Z' },
      // Bottom hole (2..8, 2..8)
      { type: 'M', x: 2, y: -2 },
      { type: 'L', x: 8, y: -2 },
      { type: 'L', x: 8, y: -8 },
      { type: 'L', x: 2, y: -8 },
      { type: 'Z' },
      // Top hole (2..8, 12..18)
      { type: 'M', x: 2, y: -12 },
      { type: 'L', x: 8, y: -12 },
      { type: 'L', x: 8, y: -18 },
      { type: 'L', x: 2, y: -18 },
      { type: 'Z' },
    ];

    const polys = commandsToPolygons(eightLike, 'preview');
    expect(polys).toHaveLength(1);
    expect(polys[0]!.holes).toHaveLength(2);
    expect(signedArea2D(polys[0]!.outer)).toBeCloseTo(200, 6);
    for (const hole of polys[0]!.holes) {
      expect(signedArea2D(hole)).toBeCloseTo(-36, 6);
    }
  });

  it('treats an island inside a hole as a separate outer polygon', () => {
    const bullseye: opentype.PathCommand[] = [
      { type: 'M', x: 0, y: 0 },
      { type: 'L', x: 20, y: 0 },
      { type: 'L', x: 20, y: -20 },
      { type: 'L', x: 0, y: -20 },
      { type: 'Z' },
      { type: 'M', x: 2, y: -2 },
      { type: 'L', x: 18, y: -2 },
      { type: 'L', x: 18, y: -18 },
      { type: 'L', x: 2, y: -18 },
      { type: 'Z' },
      { type: 'M', x: 6, y: -6 },
      { type: 'L', x: 14, y: -6 },
      { type: 'L', x: 14, y: -14 },
      { type: 'L', x: 6, y: -14 },
      { type: 'Z' },
    ];

    const polys = commandsToPolygons(bullseye, 'preview');
    expect(polys).toHaveLength(2);
    expect(polys[0]!.holes).toHaveLength(1);
    expect(polys[1]!.holes).toHaveLength(0);
    expect(signedArea2D(polys[0]!.outer)).toBeCloseTo(400, 6);
    expect(signedArea2D(polys[1]!.outer)).toBeCloseTo(64, 6);
  });

  it('flattens quadratic Beziers with higher resolution in export than preview', () => {
    const quadDShape: opentype.PathCommand[] = [
      { type: 'M', x: 0, y: 0 },
      { type: 'L', x: 0, y: -10 },
      { type: 'Q', x1: 12, y1: -5, x: 0, y: 0 },
      { type: 'Z' },
    ];

    const preview = commandsToPolygons(quadDShape, 'preview');
    const exp = commandsToPolygons(quadDShape, 'export');

    expect(preview).toHaveLength(1);
    expect(exp).toHaveLength(1);
    expect(preview[0]!.outer.length).toBeGreaterThan(4);
    expect(exp[0]!.outer.length).toBeGreaterThan(preview[0]!.outer.length);
  });

  it('flattens cubic Beziers with higher resolution in export than preview', () => {
    const cubicShape: opentype.PathCommand[] = [
      { type: 'M', x: 0, y: 0 },
      { type: 'C', x1: 10, y1: 0, x2: 10, y2: -10, x: 0, y: -10 },
      { type: 'L', x: 0, y: 0 },
      { type: 'Z' },
    ];

    const preview = commandsToPolygons(cubicShape, 'preview');
    const exp = commandsToPolygons(cubicShape, 'export');

    expect(preview).toHaveLength(1);
    expect(exp).toHaveLength(1);
    expect(preview[0]!.outer.length).toBeGreaterThan(4);
    expect(exp[0]!.outer.length).toBeGreaterThan(preview[0]!.outer.length);
  });
});
