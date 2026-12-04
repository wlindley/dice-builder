import { describe, expect, it } from 'vitest';
import { Polygon2D, Vec2 } from '../math';
import { polygonsToSvgPathD, ringToSvgPathD } from './facePreviewSvg';

describe('ringToSvgPathD', () => {
  it('returns an empty string for an empty ring', () => {
    expect(ringToSvgPathD([])).toBe('');
  });

  it('converts Y-up math coordinates to Y-down SVG path commands', () => {
    const ring = [new Vec2(0, 10), new Vec2(5, -2.5), new Vec2(-3.25, 0)];
    expect(ringToSvgPathD(ring)).toBe('M 0 -10 L 5 2.5 L -3.25 0 Z');
  });

  it('formats floating-point values cleanly without -0 or excessive decimals', () => {
    const ring = [new Vec2(1.123456, -0), new Vec2(2.5, 3.00001)];
    expect(ringToSvgPathD(ring)).toBe('M 1.1235 0 L 2.5 -3 Z');
  });
});

describe('polygonsToSvgPathD', () => {
  it('returns an empty string for an empty polygon list', () => {
    expect(polygonsToSvgPathD([])).toBe('');
  });

  it('emits outer and hole rings concatenated with spaces', () => {
    const outer = [new Vec2(0, 0), new Vec2(10, 0), new Vec2(10, 10), new Vec2(0, 10)];
    const hole = [new Vec2(2, 2), new Vec2(8, 2), new Vec2(8, 8), new Vec2(2, 8)];
    const poly = new Polygon2D(outer, [hole]);

    const d = polygonsToSvgPathD([poly]);
    expect(d).toBe(
      'M 0 0 L 10 0 L 10 -10 L 0 -10 Z M 2 -8 L 8 -8 L 8 -2 L 2 -2 Z',
    );
  });

  it('emits multiple polygons in sequence', () => {
    const p1 = new Polygon2D([new Vec2(0, 0), new Vec2(2, 0), new Vec2(0, 2)]);
    const p2 = new Polygon2D([new Vec2(4, 0), new Vec2(6, 0), new Vec2(4, 2)]);
    expect(polygonsToSvgPathD([p1, p2])).toBe(
      'M 0 0 L 2 0 L 0 -2 Z M 4 0 L 6 0 L 4 -2 Z',
    );
  });
});
