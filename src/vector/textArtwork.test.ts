import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vec2, signedArea2D } from '../math';
import { ParsedFont } from './textArtwork';
import type { Indicator69Config, TextLayoutRequest } from './types';

function loadOpenSansBold(): ParsedFont {
  const bytes = readFileSync(
    new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url),
  );
  return ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
}

function makeRequest(overrides: Partial<TextLayoutRequest> = {}): TextLayoutRequest {
  return {
    text: '1',
    targetHeightMm: 10,
    letterSpacingEm: 0,
    twoDigitScale: 0.85,
    showIndicator: false,
    quality: 'preview',
    ...overrides,
  };
}

const DOT_BELOW: Indicator69Config = {
  style: 'dot',
  placement: 'below',
  sizeMm: 1.2,
  widthMm: 4.0,
  offsetMm: 0.8,
  applyToD6D8: false,
};

describe('ParsedFont', () => {
  const font = loadOpenSansBold();

  it('loads OpenSans-Bold.ttf from an ArrayBuffer and exposes familyName', () => {
    expect(font.familyName).toBe('Open Sans');
  });

  it('rejects empty or invalid font buffers', () => {
    expect(() => ParsedFont.fromArrayBuffer(new ArrayBuffer(0))).toThrow(/empty/i);
    expect(() => ParsedFont.fromArrayBuffer(new Uint8Array([1, 2, 3, 4]).buffer)).toThrow();
  });

  it('builds single-digit polygons with exact outer and hole counts', () => {
    const one = font.buildTextArtwork(makeRequest({ text: '1' }));
    expect(one.polygons).toHaveLength(1);
    expect(one.polygons[0]!.holes).toHaveLength(0);

    for (const digit of ['0', '6', '9']) {
      const art = font.buildTextArtwork(makeRequest({ text: digit }));
      expect(art.polygons).toHaveLength(1);
      expect(art.polygons[0]!.holes).toHaveLength(1);
      expect(signedArea2D(art.polygons[0]!.outer)).toBeGreaterThan(0);
      expect(signedArea2D(art.polygons[0]!.holes[0]!)).toBeLessThan(0);
    }

    const eight = font.buildTextArtwork(makeRequest({ text: '8' }));
    expect(eight.polygons).toHaveLength(1);
    expect(eight.polygons[0]!.holes).toHaveLength(2);
  });

  it('lays out 2-digit numbers with twoDigitScale and letterSpacingEm', () => {
    const twentyTight = font.buildTextArtwork(
      makeRequest({ text: '20', targetHeightMm: 10, twoDigitScale: 0.85, letterSpacingEm: 0 }),
    );
    const twentySpaced = font.buildTextArtwork(
      makeRequest({ text: '20', targetHeightMm: 10, twoDigitScale: 0.85, letterSpacingEm: 0.25 }),
    );
    const twentyUnscaled = font.buildTextArtwork(
      makeRequest({ text: '20', targetHeightMm: 10, twoDigitScale: 1.0, letterSpacingEm: 0 }),
    );

    expect(twentyTight.polygons).toHaveLength(2);
    expect(twentyTight.bounds.height).toBeCloseTo(8.5, 1);
    expect(twentyUnscaled.bounds.height).toBeCloseTo(10, 1);
    expect(twentySpaced.bounds.width).toBeGreaterThan(twentyTight.bounds.width);

    const doubleZero = font.buildTextArtwork(makeRequest({ text: '00' }));
    expect(doubleZero.polygons).toHaveLength(2);
    expect(doubleZero.polygons[0]!.holes).toHaveLength(1);
    expect(doubleZero.polygons[1]!.holes).toHaveLength(1);
  });

  it('appends 6/9 indicator only when showIndicator is true', () => {
    const withoutFlag = font.buildTextArtwork(
      makeRequest({ text: '6', indicator: DOT_BELOW, showIndicator: false }),
    );
    expect(withoutFlag.polygons).toHaveLength(1);

    const withDot = font.buildTextArtwork(
      makeRequest({ text: '6', indicator: DOT_BELOW, showIndicator: true }),
    );
    expect(withDot.polygons).toHaveLength(2);
    expect(withDot.bounds.height).toBeGreaterThan(withoutFlag.bounds.height);

    const withUnderline = font.buildTextArtwork(
      makeRequest({
        text: '9',
        indicator: { ...DOT_BELOW, style: 'underline' },
        showIndicator: true,
      }),
    );
    expect(withUnderline.polygons).toHaveLength(2);
  });

  it('centers artwork at (0, 0) and computes area-weighted opticalCenter', () => {
    const zero = font.buildTextArtwork(makeRequest({ text: '0', quality: 'export' }));
    expect(zero.bounds.center.equals(new Vec2(0, 0), 1e-6)).toBe(true);
    expect(zero.opticalCenter.equals(new Vec2(0, 0), 0.15)).toBe(true);

    const sixWithDot = font.buildTextArtwork(
      makeRequest({ text: '6', indicator: DOT_BELOW, showIndicator: true }),
    );
    expect(sixWithDot.bounds.center.equals(new Vec2(0, 0), 1e-6)).toBe(true);
    expect(sixWithDot.opticalCenter.y).toBeGreaterThan(0);
  });

  it('produces more vertices in export quality than preview quality', () => {
    const preview = font.buildTextArtwork(makeRequest({ text: '0', quality: 'preview' }));
    const exp = font.buildTextArtwork(makeRequest({ text: '0', quality: 'export' }));

    expect(exp.polygons[0]!.outer.length).toBeGreaterThan(preview.polygons[0]!.outer.length);
  });

  it('returns empty artwork for blank or whitespace strings', () => {
    for (const blank of ['', '   ', '\t\n']) {
      const art = font.buildTextArtwork(makeRequest({ text: blank }));
      expect(art.polygons).toEqual([]);
      expect(art.bounds.width).toBe(0);
      expect(art.bounds.height).toBe(0);
      expect(art.opticalCenter.equals(new Vec2(0, 0))).toBe(true);
    }
  });

  it('validates layout request numeric parameters', () => {
    expect(() => font.buildTextArtwork(makeRequest({ targetHeightMm: 0 }))).toThrow(/targetHeightMm/i);
    expect(() => font.buildTextArtwork(makeRequest({ twoDigitScale: -1 }))).toThrow(/twoDigitScale/i);
    expect(() =>
      font.buildTextArtwork(makeRequest({ letterSpacingEm: Number.NaN })),
    ).toThrow(/letterSpacingEm/i);
  });
});
