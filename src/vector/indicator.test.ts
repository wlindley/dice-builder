import { describe, expect, it } from 'vitest';
import { BoundingBox2D, signedArea2D } from '../math';
import { buildIndicatorPolygons, shouldShowIndicator69 } from './indicator';
import type { Indicator69Config } from './types';

function makeConfig(overrides: Partial<Indicator69Config> = {}): Indicator69Config {
  return {
    style: 'dot',
    placement: 'below',
    sizeMm: 1.2,
    widthMm: 4.0,
    offsetMm: 0.8,
    applyToD6D8: false,
    ...overrides,
  };
}

describe('shouldShowIndicator69', () => {
  it('returns false when style is none regardless of text or die type', () => {
    const cfg = makeConfig({ style: 'none', applyToD6D8: true });
    expect(shouldShowIndicator69('6', true, cfg)).toBe(false);
    expect(shouldShowIndicator69('9', true, cfg)).toBe(false);
  });

  it('shows for 6 and 9 when the die has both 6 and 9', () => {
    const cfg = makeConfig({ style: 'dot', applyToD6D8: false });
    expect(shouldShowIndicator69('6', true, cfg)).toBe(true);
    expect(shouldShowIndicator69('9', true, cfg)).toBe(true);
    expect(shouldShowIndicator69('8', true, cfg)).toBe(false);
    expect(shouldShowIndicator69('69', true, cfg)).toBe(false);
    expect(shouldShowIndicator69('', true, cfg)).toBe(false);
  });

  it('respects applyToD6D8 when die does not have both 6 and 9', () => {
    const disabled = makeConfig({ applyToD6D8: false });
    expect(shouldShowIndicator69('6', false, disabled)).toBe(false);
    expect(shouldShowIndicator69('9', false, disabled)).toBe(false);

    const enabled = makeConfig({ applyToD6D8: true });
    expect(shouldShowIndicator69('6', false, enabled)).toBe(true);
    expect(shouldShowIndicator69('9', false, enabled)).toBe(false);
  });
});

describe('buildIndicatorPolygons', () => {
  const glyphBounds = new BoundingBox2D(2, 0, 8, 10);

  it('returns an empty array when style is none', () => {
    expect(buildIndicatorPolygons(glyphBounds, makeConfig({ style: 'none' }), 'preview')).toEqual([]);
  });

  it('builds a regular CCW dot centered below the glyph', () => {
    const cfg = makeConfig({ style: 'dot', placement: 'below', sizeMm: 2, offsetMm: 1 });
    const preview = buildIndicatorPolygons(glyphBounds, cfg, 'preview');
    const exp = buildIndicatorPolygons(glyphBounds, cfg, 'export');

    expect(preview).toHaveLength(1);
    expect(exp).toHaveLength(1);
    expect(preview[0]!.outer).toHaveLength(16);
    expect(exp[0]!.outer).toHaveLength(32);
    expect(signedArea2D(preview[0]!.outer)).toBeGreaterThan(0);

    const box = BoundingBox2D.fromPoints(exp[0]!.outer);
    expect(box.center.x).toBeCloseTo(5, 6);
    expect(box.maxY).toBeCloseTo(-1, 6);
    expect(box.minY).toBeCloseTo(-3, 6);
    expect(box.width).toBeCloseTo(2, 6);
    expect(box.height).toBeCloseTo(2, 6);
  });

  it('builds a dot at bottom-right adjacent to the glyph', () => {
    const cfg = makeConfig({
      style: 'dot',
      placement: 'bottom-right',
      sizeMm: 1.6,
      offsetMm: 0.5,
    });
    const polys = buildIndicatorPolygons(glyphBounds, cfg, 'preview');

    expect(polys).toHaveLength(1);
    const box = BoundingBox2D.fromPoints(polys[0]!.outer);
    expect(box.minX).toBeCloseTo(8.5, 6);
    expect(box.maxX).toBeCloseTo(10.1, 6);
    expect(box.minY).toBeCloseTo(0, 6);
    expect(box.maxY).toBeCloseTo(1.6, 6);
  });

  it('builds a crisp CCW underline bar centered below the glyph', () => {
    const cfg = makeConfig({
      style: 'underline',
      placement: 'below',
      sizeMm: 0.9,
      widthMm: 4.5,
      offsetMm: 0.6,
    });
    const polys = buildIndicatorPolygons(glyphBounds, cfg, 'preview');

    expect(polys).toHaveLength(1);
    expect(polys[0]!.outer).toHaveLength(4);
    expect(polys[0]!.holes).toHaveLength(0);
    expect(signedArea2D(polys[0]!.outer)).toBeCloseTo(0.9 * 4.5, 6);

    const box = BoundingBox2D.fromPoints(polys[0]!.outer);
    expect(box.center.x).toBeCloseTo(5, 6);
    expect(box.maxY).toBeCloseTo(-0.6, 6);
    expect(box.minY).toBeCloseTo(-1.5, 6);
    expect(box.width).toBeCloseTo(4.5, 6);
    expect(box.height).toBeCloseTo(0.9, 6);
  });

  it('validates indicator dimensions at the boundary', () => {
    expect(() =>
      buildIndicatorPolygons(glyphBounds, makeConfig({ sizeMm: 0 }), 'preview'),
    ).toThrow(/sizeMm/i);
    expect(() =>
      buildIndicatorPolygons(glyphBounds, makeConfig({ offsetMm: -0.1 }), 'preview'),
    ).toThrow(/offsetMm/i);
    expect(() =>
      buildIndicatorPolygons(glyphBounds, makeConfig({ style: 'underline', widthMm: 0 }), 'preview'),
    ).toThrow(/widthMm/i);
  });
});
