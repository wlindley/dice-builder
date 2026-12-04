import { describe, expect, it } from 'vitest';
import { signedArea2D } from '../math';
import { parseSvgToArtwork } from './svgArtwork';
import { traceRgbaToSvg } from './rasterTracer';

function createRgba(width: number, height: number, fill: [number, number, number, number]): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = fill[0];
    buf[i + 1] = fill[1];
    buf[i + 2] = fill[2];
    buf[i + 3] = fill[3];
  }
  return buf;
}

function setPixel(
  buf: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  rgba: [number, number, number, number],
): void {
  const idx = (y * width + x) * 4;
  buf[idx] = rgba[0];
  buf[idx + 1] = rgba[1];
  buf[idx + 2] = rgba[2];
  buf[idx + 3] = rgba[3];
}

describe('traceRgbaToSvg', () => {
  it('validates buffer dimensions, length, and trace options', () => {
    const buf = createRgba(4, 4, [255, 255, 255, 255]);
    expect(() => traceRgbaToSvg(buf, 0, 4, { threshold: 128, invert: false })).toThrow(/width/i);
    expect(() => traceRgbaToSvg(buf, 4, -1, { threshold: 128, invert: false })).toThrow(/height/i);
    expect(() => traceRgbaToSvg(buf, 5, 4, { threshold: 128, invert: false })).toThrow(/length/i);
    expect(() => traceRgbaToSvg(buf, 4, 4, { threshold: 300, invert: false })).toThrow(/threshold/i);
    expect(() =>
      traceRgbaToSvg(buf, 4, 4, { threshold: 128, invert: false, simplifyTolerance: -1 }),
    ).toThrow(/simplifyTolerance/i);
    expect(() =>
      traceRgbaToSvg(buf, 4, 4, { threshold: 128, invert: false, smoothingPasses: -1 }),
    ).toThrow(/smoothingPasses/i);
  });

  it('treats fully transparent images as background even when invert is true', () => {
    const transparent = createRgba(8, 8, [0, 0, 0, 0]);
    const svgNormal = traceRgbaToSvg(transparent, 8, 8, { threshold: 128, invert: false });
    const svgInverted = traceRgbaToSvg(transparent, 8, 8, { threshold: 128, invert: true });
    expect(svgNormal).toContain('viewBox="0 0 8 8"');
    expect(svgNormal).not.toContain('<path');
    expect(svgInverted).not.toContain('<path');
  });

  it('supports invert: true for bright foreground on dark opaque background', () => {
    const buf = createRgba(16, 16, [0, 0, 0, 255]);
    for (let y = 4; y < 12; y++) {
      for (let x = 4; x < 12; x++) {
        setPixel(buf, 16, x, y, [255, 255, 255, 255]);
      }
    }
    const svg = traceRgbaToSvg(buf, 16, 16, { threshold: 128, invert: true });
    const art = parseSvgToArtwork(svg, 10, 'preview');
    expect(art.polygons).toHaveLength(1);
    expect(art.bounds.width).toBeCloseTo(10, 1);
    expect(art.bounds.height).toBeCloseTo(10, 1);
  });

  it('closes shapes that touch the image border cleanly via 1px padding', () => {
    const buf = createRgba(12, 12, [255, 255, 255, 255]);
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 6; x++) {
        setPixel(buf, 12, x, y, [0, 0, 0, 255]);
      }
    }
    const svg = traceRgbaToSvg(buf, 12, 12, { threshold: 128, invert: false });
    const art = parseSvgToArtwork(svg, 10, 'preview');
    expect(art.polygons).toHaveLength(1);
    expect(signedArea2D(art.polygons[0]!.outer)).toBeGreaterThan(0);
  });

  it('round-trips a synthetic RGBA square and hollow ring through parseSvgToArtwork', () => {
    // 1. Solid square
    const sqBuf = createRgba(24, 24, [255, 255, 255, 255]);
    for (let y = 4; y < 20; y++) {
      for (let x = 4; x < 20; x++) {
        setPixel(sqBuf, 24, x, y, [0, 0, 0, 255]);
      }
    }
    const sqSvg = traceRgbaToSvg(sqBuf, 24, 24, {
      threshold: 128,
      invert: false,
      simplifyTolerance: 1.2,
      smoothingPasses: 1,
    });
    const sqArt = parseSvgToArtwork(sqSvg, 10, 'preview');
    expect(sqArt.polygons).toHaveLength(1);
    expect(sqArt.polygons[0]!.holes).toHaveLength(0);
    expect(sqArt.bounds.width).toBeCloseTo(10, 1);
    expect(sqArt.bounds.height).toBeCloseTo(10, 1);

    // 2. Hollow ring (outer dark square 4..28, inner transparent hole 11..21)
    const ringBuf = createRgba(32, 32, [0, 0, 0, 0]);
    for (let y = 4; y < 28; y++) {
      for (let x = 4; x < 28; x++) {
        const inHole = x >= 11 && x < 21 && y >= 11 && y < 21;
        if (!inHole) {
          setPixel(ringBuf, 32, x, y, [20, 20, 20, 255]);
        }
      }
    }
    const ringSvg = traceRgbaToSvg(ringBuf, 32, 32, {
      threshold: 128,
      invert: false,
    });
    const ringArt = parseSvgToArtwork(ringSvg, 10, 'preview');
    expect(ringArt.polygons).toHaveLength(1);
    expect(ringArt.polygons[0]!.holes).toHaveLength(1);
    expect(signedArea2D(ringArt.polygons[0]!.outer)).toBeGreaterThan(0);
    expect(signedArea2D(ringArt.polygons[0]!.holes[0]!)).toBeLessThan(0);
    expect(ringArt.bounds.width).toBeCloseTo(10, 1);
  });

  it('disambiguates saddle pixels into non-crossing loops and supports zero smoothing/tolerance', () => {
    // Diagonal 2x2 islands in a 6x6 image trigger marching-squares saddle cases 5 and 10.
    const buf = createRgba(6, 6, [255, 255, 255, 255]);
    for (const [x, y] of [[1, 1], [2, 1], [1, 2], [2, 2], [3, 3], [4, 3], [3, 4], [4, 4]] as const) {
      setPixel(buf, 6, x, y, [0, 0, 0, 255]);
    }
    const svg = traceRgbaToSvg(buf, 6, 6, {
      threshold: 128,
      invert: false,
      simplifyTolerance: 0,
      smoothingPasses: 0,
    });
    const art = parseSvgToArtwork(svg, 10, 'preview');
    expect(art.polygons).toHaveLength(2);
  });
});
