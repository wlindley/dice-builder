import { describe, expect, it } from 'vitest';
import { Vec3 } from '../../math';
import {
  D4TetraShape,
  D6CubeShape,
  D10TrapShape,
  type PointCutConfig,
  type PolyhedronSpec,
} from '../../shapes';
import { buildCavityVertexColors, classifyTriangleSurface } from './cavityShading';

describe('classifyTriangleSurface', () => {
  it('classifies outer cube face triangles as outer', () => {
    const spec = new D6CubeShape().build(16);
    expect(classifyTriangleSurface(new Vec3(0, 0, 8), new Vec3(0, 0, 1), spec)).toBe('outer');
    expect(classifyTriangleSurface(new Vec3(0, 0, 7.98), new Vec3(0, 0, 1), spec)).toBe('outer');
  });

  it('classifies recessed parallel engraving bottom as engraving-floor', () => {
    const spec = new D6CubeShape().build(16);
    expect(classifyTriangleSurface(new Vec3(0, 0, 7.2), new Vec3(0, 0, 1), spec)).toBe(
      'engraving-floor',
    );
    expect(classifyTriangleSurface(new Vec3(0, 0, 7.96), new Vec3(0, 0, -1), spec)).toBe(
      'engraving-floor',
    );
  });

  it('classifies vertical and drafted cavity sidewalls as engraving-wall', () => {
    const spec = new D6CubeShape().build(16);
    expect(classifyTriangleSurface(new Vec3(0.5, 0, 7.6), new Vec3(1, 0, 0), spec)).toBe(
      'engraving-wall',
    );
    // 60 deg from face normal => dot = 0.5 <= 0.72
    const draftedNormal = new Vec3(Math.sqrt(3) / 2, 0, 0.5).normalized();
    expect(classifyTriangleSurface(new Vec3(0.5, 0, 7.6), draftedNormal, spec)).toBe(
      'engraving-wall',
    );
  });

  it('classifies flat point-cut facets as outer when pointCut is active', () => {
    const spec = new D4TetraShape().build(20);
    const tip = spec.vertices[0]!;
    const cutDepthMm = 1.5;
    const cutCentroid = tip.position.sub(tip.outwardNormal.scale(cutDepthMm));
    const pointCut: PointCutConfig = { kind: 'flat', cutDepthMm, scope: 'all' };

    expect(classifyTriangleSurface(cutCentroid, tip.outwardNormal, spec, pointCut)).toBe('outer');
    expect(
      classifyTriangleSurface(cutCentroid, tip.outwardNormal, spec, { kind: 'none' }),
    ).not.toBe('outer');
  });

  it('respects acute-tips-only scope and maxApexAngleDeg filtering', () => {
    const spec = new D10TrapShape().build(16);
    const acute = spec.vertices.find((v) => v.isAcuteTip)!;
    const nonAcute = spec.vertices.find((v) => !v.isAcuteTip)!;
    const cutDepthMm = 1.2;

    const acutePoint = acute.position.sub(acute.outwardNormal.scale(cutDepthMm));
    const nonAcutePoint = nonAcute.position.sub(nonAcute.outwardNormal.scale(cutDepthMm));

    const acuteOnly: PointCutConfig = { kind: 'flat', cutDepthMm, scope: 'acute-tips-only' };
    expect(classifyTriangleSurface(acutePoint, acute.outwardNormal, spec, acuteOnly)).toBe('outer');
    expect(
      classifyTriangleSurface(nonAcutePoint, nonAcute.outwardNormal, spec, acuteOnly),
    ).not.toBe('outer');

    const tightAngle: PointCutConfig = {
      kind: 'flat',
      cutDepthMm,
      scope: 'all',
      maxApexAngleDeg: acute.minEdgeAngleDeg - 1,
    };
    expect(classifyTriangleSurface(acutePoint, acute.outwardNormal, spec, tightAngle)).not.toBe(
      'outer',
    );
  });

  it('handles degenerate empty halfSpaces and zero normals gracefully', () => {
    const base = new D6CubeShape().build(16);
    const emptySpec: PolyhedronSpec = { ...base, halfSpaces: [], vertices: [] };
    expect(classifyTriangleSurface(new Vec3(0, 0, 0), new Vec3(0, 0, 0), emptySpec)).toBe('outer');
    expect(classifyTriangleSurface(new Vec3(0, 0, 7.2), new Vec3(0, 0, 0), base)).toBe(
      'engraving-wall',
    );
  });
});

describe('buildCavityVertexColors', () => {
  it('assigns same-hue light resin colors with subtle AO depth ordering', () => {
    const spec = new D6CubeShape().build(16);
    // 3 non-indexed triangles: outer (+Z=8), wall (+Z=7.6, normal +X), floor (+Z=7.2, normal +Z)
    const positions = new Float32Array([
      -1, -1, 8, 1, -1, 8, 0, 1, 8,
      0.5, -1, 7.2, 0.5, 1, 7.2, 0.5, 0, 8.4,
      -1, -1, 7.2, 1, -1, 7.2, 0, 1, 7.2,
    ]);
    const normals = new Float32Array([
      0, 0, 1, 0, 0, 1, 0, 0, 1,
      1, 0, 0, 1, 0, 0, 1, 0, 0,
      0, 0, 1, 0, 0, 1, 0, 0, 1,
    ]);

    const colors = buildCavityVertexColors(positions, normals, spec);
    expect(colors.length).toBe(positions.length);

    // Triangle 0: outer warm light resin
    expect(colors[0]).toBeCloseTo(0.84, 5);
    expect(colors[1]).toBeCloseTo(0.81, 5);
    expect(colors[2]).toBeCloseTo(0.76, 5);
    expect(colors[6]).toBeCloseTo(0.84, 5);

    // Triangle 1: engraving-wall darkened AO tint so direct light never outshines outer face
    expect(colors[9]).toBeCloseTo(0.70, 5);
    expect(colors[10]).toBeCloseTo(0.67, 5);
    expect(colors[11]).toBeCloseTo(0.62, 5);

    // Triangle 2: engraving-floor light warm-stone AO shadow
    expect(colors[18]).toBeCloseTo(0.64, 5);
    expect(colors[19]).toBeCloseTo(0.61, 5);
    expect(colors[20]).toBeCloseTo(0.56, 5);

    // Verify light same-hue AO luminance ordering: outer > wall > floor > 0.55
    const luma = (idx: number) =>
      0.2126 * colors[idx]! + 0.7152 * colors[idx + 1]! + 0.0722 * colors[idx + 2]!;
    expect(luma(0)).toBeGreaterThan(luma(9));
    expect(luma(9)).toBeGreaterThan(luma(18));
    expect(luma(18)).toBeGreaterThan(0.55);
  });

  it('returns empty Float32Array for empty buffers and validates buffer lengths', () => {
    const spec = new D6CubeShape().build(16);
    expect(buildCavityVertexColors(new Float32Array(0), new Float32Array(0), spec)).toEqual(
      new Float32Array(0),
    );
    expect(() =>
      buildCavityVertexColors(new Float32Array(9), new Float32Array(6), spec),
    ).toThrow();
    expect(() =>
      buildCavityVertexColors(new Float32Array(6), new Float32Array(6), spec),
    ).toThrow();
  });
});
