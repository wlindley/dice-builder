import { describe, expect, it } from 'vitest';
import { signedArea2D } from '../math';
import { parseSvgPathD } from './svgPathParser';
import { parseSvgToArtwork } from './svgArtwork';

describe('parseSvgPathD', () => {
  it('parses M, L, H, V, Z and relative lowercase equivalents', () => {
    const cmds = parseSvgPathD('M 10 20 l 10 0 v 10 h -10 z');
    expect(cmds).toEqual([
      { type: 'M', x: 10, y: 20 },
      { type: 'L', x: 20, y: 20 },
      { type: 'L', x: 20, y: 30 },
      { type: 'L', x: 10, y: 30 },
      { type: 'Z' },
    ]);
  });

  it('treats subsequent coordinate pairs after M/m as implicit L/l', () => {
    const cmds = parseSvgPathD('M0 0 10 0 10 10Z m2 2 4 0 0 4z');
    expect(cmds[0]).toEqual({ type: 'M', x: 0, y: 0 });
    expect(cmds[1]).toEqual({ type: 'L', x: 10, y: 0 });
    expect(cmds[2]).toEqual({ type: 'L', x: 10, y: 10 });
    expect(cmds[4]).toEqual({ type: 'M', x: 2, y: 2 });
    expect(cmds[5]).toEqual({ type: 'L', x: 6, y: 2 });
    expect(cmds[6]).toEqual({ type: 'L', x: 6, y: 6 });
  });

  it('parses C, S, Q, T smooth curve reflections and compact number syntax', () => {
    const cubic = parseSvgPathD('M0,0 C10-5 20-5 30,0 S50,5 60,0 Z');
    expect(cubic[1]).toEqual({ type: 'C', x1: 10, y1: -5, x2: 20, y2: -5, x: 30, y: 0 });
    expect(cubic[2]).toEqual({ type: 'C', x1: 40, y1: 5, x2: 50, y2: 5, x: 60, y: 0 });

    const quad = parseSvgPathD('M0 0 Q.5.5 1 0 T2 0 Z');
    expect(quad[1]).toEqual({ type: 'Q', x1: 0.5, y1: 0.5, x: 1, y: 0 });
    expect(quad[2]).toEqual({ type: 'Q', x1: 1.5, y1: -0.5, x: 2, y: 0 });
  });

  it('parses A/a elliptical arcs including concatenated flags without spaces', () => {
    const cmds = parseSvgPathD('M 10 0 A 10 10 0 0120 10 a 10 10 0 01-10 10 Z');
    const cubics = cmds.filter((c) => c.type === 'C');
    expect(cubics.length).toBeGreaterThanOrEqual(2);
    const lastCubic = cubics[cubics.length - 1]!;
    if (lastCubic.type === 'C') {
      expect(lastCubic.x).toBeCloseTo(10, 5);
      expect(lastCubic.y).toBeCloseTo(20, 5);
    }
  });
});

describe('parseSvgToArtwork', () => {
  it('throws clear errors for empty, malformed, non-positive targetSizeMm, or zero fillable paths', () => {
    expect(() => parseSvgToArtwork('', 10, 'preview')).toThrow(/empty/i);
    expect(() => parseSvgToArtwork('<div>nope</div>', 10, 'preview')).toThrow(/<svg>/i);
    expect(() => parseSvgToArtwork('<svg viewBox="0 0 10 10"><path d="M0 0 L10 0"/></svg>', 10, 'preview')).toThrow(
      /zero closed/i,
    );
    expect(() =>
      parseSvgToArtwork('<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="none"/></svg>', 10, 'preview'),
    ).toThrow(/zero closed/i);
    expect(() =>
      parseSvgToArtwork('<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', 0, 'preview'),
    ).toThrow(/positive/i);
  });

  it('parses basic shapes (rect, circle, ellipse, polygon, polyline) and scales uniformly to targetSizeMm', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50">
        <rect x="0" y="0" width="20" height="10" />
        <circle cx="40" cy="25" r="10" />
        <ellipse cx="70" cy="25" rx="15" ry="8" />
        <polygon points="85,0 100,0 100,20" />
        <polyline points="0,30 10,30 10,50 0,50" />
      </svg>
    `;
    const art = parseSvgToArtwork(svg, 12, 'preview');
    expect(art.polygons).toHaveLength(5);
    expect(Math.max(art.bounds.width, art.bounds.height)).toBeCloseTo(12, 4);
    expect(art.bounds.center.x).toBeCloseTo(0, 6);
    expect(art.bounds.center.y).toBeCloseTo(0, 6);
    for (const poly of art.polygons) {
      expect(signedArea2D(poly.outer)).toBeGreaterThan(0);
    }
  });

  it('applies nested <g transform> and element transform attributes accurately', () => {
    const svg = `
      <svg viewBox="0 0 100 100">
        <g transform="translate(20, 10) scale(2, 1)">
          <rect x="0" y="0" width="10" height="10" transform="rotate(90 5 5)" />
        </g>
        <g transform="translate(10, 0)">
          <polygon points="0,0 10,0 10,10 0,10" transform="matrix(1 0 0 1 5 5)" />
        </g>
      </svg>
    `;
    const art = parseSvgToArtwork(svg, 10, 'preview');
    expect(art.polygons).toHaveLength(2);
    expect(Math.max(art.bounds.width, art.bounds.height)).toBeCloseTo(10, 4);
  });

  it('flips SVG Y-down to math Y-up and pairs nested holes as CW cutouts', () => {
    const svg = `
      <svg viewBox="0 0 20 20">
        <path d="M0 0 H20 V20 H0 Z M5 5 H15 V15 H5 Z" />
        <rect x="0" y="0" width="4" height="4" />
      </svg>
    `;
    const singleHollow = `
      <svg viewBox="0 0 20 20">
        <path d="M0 0 H20 V20 H0 Z M5 5 H15 V15 H5 Z" />
      </svg>
    `;
    const art = parseSvgToArtwork(singleHollow, 10, 'preview');
    expect(art.polygons).toHaveLength(1);
    expect(art.polygons[0]!.holes).toHaveLength(1);
    expect(signedArea2D(art.polygons[0]!.outer)).toBeGreaterThan(0);
    expect(signedArea2D(art.polygons[0]!.holes[0]!)).toBeLessThan(0);
    expect(art.bounds.width).toBeCloseTo(10, 5);
    expect(art.bounds.height).toBeCloseTo(10, 5);

    const asym = parseSvgToArtwork(
      '<svg viewBox="0 0 10 20"><polygon points="0,0 10,0 5,20"/></svg>',
      10,
      'preview',
    );
    // In SVG Y-down, base y=0 is top and tip y=20 is bottom -> in math Y-up, top is wide (+5), bottom is tip (-5).
    const topPts = asym.polygons[0]!.outer.filter((p) => p.y > 0);
    const botPts = asym.polygons[0]!.outer.filter((p) => p.y < 0);
    expect(topPts.length).toBe(2);
    expect(botPts.length).toBe(1);
    expect(parseSvgToArtwork(svg, 10, 'preview').polygons.length).toBeGreaterThanOrEqual(1);
  });

  it('produces higher curve resolution in export quality than preview quality', () => {
    const svg = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>';
    const preview = parseSvgToArtwork(svg, 10, 'preview');
    const exp = parseSvgToArtwork(svg, 10, 'export');
    expect(exp.polygons[0]!.outer.length).toBeGreaterThan(preview.polygons[0]!.outer.length);
  });

  it('supports rounded rect rx/ry, ignores <defs> and display:none, and validates XML/viewBox', () => {
    const svg = `
      <?xml version="1.0"?>
      <!-- comment -->
      <svg viewBox="0 0 40 40">
        <defs><rect width="40" height="40"/></defs>
        <rect x="0" y="0" width="20" height="20" display="none"/>
        <rect x="5" y="5" width="30" height="20" rx="4" ry="4" transform="skewX(5)"/>
      </svg>
    `;
    const art = parseSvgToArtwork(svg, 12, 'preview');
    expect(art.polygons).toHaveLength(1);
    expect(art.polygons[0]!.outer.length).toBeGreaterThan(8);
    expect(() => parseSvgToArtwork('<svg viewBox="0 0 -10 10"><rect width="5" height="5"/></svg>', 10, 'preview')).toThrow(/viewBox/i);
    expect(() => parseSvgToArtwork('<svg><g><rect width="5" height="5"/></svg>', 10, 'preview')).toThrow(/Malformed/i);
    expect(() => parseSvgToArtwork('<svg><rect width="5" height="5"/></svg', 10, 'preview')).toThrow(/unclosed/i);
  });
});
