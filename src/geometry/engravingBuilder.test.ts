import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ParsedFont, type TextLayoutRequest } from '../vector';
import { buildEngravingCutter } from './engravingBuilder';
import { loadManifold } from './manifoldLoader';

function loadOpenSansBold(): ParsedFont {
  const bytes = readFileSync(
    new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url),
  );
  return ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
}

function makeLayout(text: string, quality: 'preview' | 'export' = 'preview'): TextLayoutRequest {
  return {
    text,
    targetHeightMm: 10,
    letterSpacingEm: 0,
    twoDigitScale: 0.82,
    showIndicator: false,
    quality,
  };
}

describe('buildEngravingCutter', () => {
  const font = loadOpenSansBold();

  it('returns null for empty artwork or non-positive depthMm', async () => {
    const wasm = await loadManifold();
    const blank = font.buildTextArtwork(makeLayout(''));
    const one = font.buildTextArtwork(makeLayout('1'));

    expect(buildEngravingCutter(wasm, blank, 0.8, 10, 'preview')).toBeNull();
    expect(buildEngravingCutter(wasm, one, 0, 10, 'preview')).toBeNull();
    expect(buildEngravingCutter(wasm, one, -0.5, 10, 'preview')).toBeNull();
  });

  it('builds a straight cutter spanning [-depthMm, +0.05] when draftAngleDeg <= 0', async () => {
    const wasm = await loadManifold();
    const art = font.buildTextArtwork(makeLayout('1'));
    const cutter = buildEngravingCutter(wasm, art, 0.8, 0, 'preview');

    expect(cutter).not.toBeNull();
    try {
      expect(cutter!.status()).toBe('NoError');
      expect(cutter!.isEmpty()).toBe(false);
      expect(cutter!.volume()).toBeGreaterThan(0);

      const bb = cutter!.boundingBox();
      expect(bb.min[2]).toBeCloseTo(-0.8, 4);
      expect(bb.max[2]).toBeCloseTo(0.05, 4);
    } finally {
      cutter!.delete();
    }
  });

  it('builds a drafted cutter with strictly smaller volume than straight cutter', async () => {
    const wasm = await loadManifold();
    const art = font.buildTextArtwork(makeLayout('4', 'export'));
    const straight = buildEngravingCutter(wasm, art, 0.8, 0, 'export');
    const drafted = buildEngravingCutter(wasm, art, 0.8, 15, 'export');

    expect(straight).not.toBeNull();
    expect(drafted).not.toBeNull();
    try {
      expect(drafted!.status()).toBe('NoError');
      expect(drafted!.volume()).toBeGreaterThan(0);
      expect(drafted!.volume()).toBeLessThan(straight!.volume());

      const bb = drafted!.boundingBox();
      expect(bb.max[2]).toBeCloseTo(0.05, 4);
      expect(bb.min[2]).toBeGreaterThanOrEqual(-0.8 - 1e-4);
    } finally {
      straight!.delete();
      drafted!.delete();
    }
  });

  it('preserves hollow glyph holes for 0, 6, 8, and 9 in both straight and drafted cutters', async () => {
    const wasm = await loadManifold();

    for (const digit of ['0', '6', '8', '9']) {
      const art = font.buildTextArtwork(makeLayout(digit, 'preview'));
      const straight = buildEngravingCutter(wasm, art, 0.8, 0, 'preview');
      const drafted = buildEngravingCutter(wasm, art, 0.8, 10, 'preview');
      expect(straight).not.toBeNull();
      expect(drafted).not.toBeNull();

      try {
        expect(straight!.status()).toBe('NoError');
        expect(drafted!.status()).toBe('NoError');
        // Expected topological genus: 1 hole -> genus 1, 2 holes ('8') -> genus 2.
        const expectedGenus = digit === '8' ? 2 : 1;
        expect(straight!.genus()).toBe(expectedGenus);
        expect(drafted!.genus()).toBe(expectedGenus);

        // Verify center of '0' and '8' hole remains un-cut (outside cutter solid).
        if (digit === '0') {
          const hits = drafted!.rayCast([0, 0, 1], [0, 0, -2]);
          expect(hits).toHaveLength(0);
        }
      } finally {
        straight!.delete();
        drafted!.delete();
      }
    }
  });

  it('handles deep draft angles where thin strokes pinch off cleanly', async () => {
    const wasm = await loadManifold();
    const art = font.buildTextArtwork(makeLayout('1', 'preview'));
    const deep = buildEngravingCutter(wasm, art, 3.0, 35, 'preview');

    expect(deep).not.toBeNull();
    try {
      expect(deep!.status()).toBe('NoError');
      expect(deep!.volume()).toBeGreaterThan(0);
    } finally {
      deep!.delete();
    }
  });

  it('throws on non-finite depthMm or invalid draftAngleDeg', async () => {
    const wasm = await loadManifold();
    const art = font.buildTextArtwork(makeLayout('1'));

    expect(() => buildEngravingCutter(wasm, art, Number.NaN, 10, 'preview')).toThrow(/depthMm/i);
    expect(() => buildEngravingCutter(wasm, art, 0.8, 90, 'preview')).toThrow(/draftAngleDeg/i);
  });
});
