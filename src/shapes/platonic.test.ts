import { describe, expect, it } from 'vitest';
import { signedArea2D } from '../math';
import { D6CubeShape, D8OctaShape, D12DodecaShape, D20IcosaShape } from './platonic';
import type { PolyhedronSpec } from './types';

function assertConvexPolyhedronInvariants(
  spec: PolyhedronSpec,
  expectedFaces: number,
  expectedVertices: number,
  expectedSizeMm: number,
  allowedGroups: readonly string[] = ['corner'],
): void {
  expect(spec.faces).toHaveLength(expectedFaces);
  expect(spec.halfSpaces).toHaveLength(expectedFaces);
  expect(spec.vertices).toHaveLength(expectedVertices);
  expect(spec.allowPointCut).toBe(true);

  for (const v of spec.vertices) {
    expect(allowedGroups).toContain(v.group);
    expect(v.outwardNormal.length).toBeCloseTo(1, 7);
    for (const plane of spec.halfSpaces) {
      expect(plane.signedDistanceTo(v.position)).toBeLessThanOrEqual(1e-7);
    }
  }

  for (const face of spec.faces) {
    expect(signedArea2D(face.boundary2D)).toBeGreaterThan(0);
    expect(face.frame.normal.length).toBeCloseTo(1, 7);
    expect(face.inscribedRadiusMm).toBeGreaterThan(0);
    const plane = spec.halfSpaces[face.faceIndex]!;
    for (const pt of face.boundary2D) {
      const world = face.frame.toWorld(pt);
      expect(Math.abs(plane.signedDistanceTo(world))).toBeLessThan(1e-7);
    }

    // Every face has an exact parallel opposite face separated by expectedSizeMm.
    const oppIndex = spec.faces.findIndex((other) =>
      other.frame.normal.equals(face.frame.normal.negate(), 1e-6),
    );
    expect(oppIndex).toBeGreaterThanOrEqual(0);
    const oppPlane = spec.halfSpaces[oppIndex]!;
    expect(plane.distance + oppPlane.distance).toBeCloseTo(expectedSizeMm, 4);
  }
}

function assertOppositeFaceSums(spec: PolyhedronSpec, expectedSum: number): void {
  const seen = new Set<string>();
  for (const face of spec.faces) {
    const val = face.slots[0]!.defaultValue;
    seen.add(val);
    const opp = spec.faces.find((other) =>
      other.frame.normal.equals(face.frame.normal.negate(), 1e-6),
    )!;
    expect(Number(val) + Number(opp.slots[0]!.defaultValue)).toBe(expectedSum);
  }
  expect(seen.size).toBe(spec.faces.length);
}

function sharesEdge(a: PolyhedronSpec['faces'][number], b: PolyhedronSpec['faces'][number]): boolean {
  const worldA = a.boundary2D.map((p) => a.frame.toWorld(p));
  const worldB = b.boundary2D.map((p) => b.frame.toWorld(p));
  let shared = 0;
  for (const va of worldA) {
    if (worldB.some((vb) => va.distanceTo(vb) < 1e-5)) {
      shared++;
    }
  }
  return shared === 2;
}

describe('Platonic die shapes', () => {
  it('D6CubeShape builds balanced 6-sided cube', () => {
    const shape = new D6CubeShape();
    expect(shape.id).toBe('d6-cube');
    expect(shape.faceCount).toBe(6);
    expect(shape.defaultSizeMm).toBe(16);
    expect(shape.hasSixAndNine).toBe(false);

    const spec = shape.build(16);
    assertConvexPolyhedronInvariants(spec, 6, 8, 16);
    assertOppositeFaceSums(spec, 7);
    for (const v of spec.vertices) {
      expect(v.isAcuteTip).toBe(false);
      expect(v.minEdgeAngleDeg).toBeCloseTo(90, 5);
    }
    expect(() => shape.build(0)).toThrow(/sizeMm/i);
    expect(() => shape.build(16, undefined, 'bad')).toThrow(/preset/i);
  });

  it('D8OctaShape builds balanced 8-sided octahedron with parametric pole stretch', () => {
    const shape = new D8OctaShape();
    expect(shape.id).toBe('d8-octa');
    expect(shape.faceCount).toBe(8);
    expect(shape.defaultSizeMm).toBe(16);
    expect(shape.hasSixAndNine).toBe(false);
    expect(shape.parameterSpecs.map((p) => p.key)).toEqual(['stretch']);

    const regular = shape.build(16);
    assertConvexPolyhedronInvariants(regular, 8, 6, 16, ['pole', 'equator']);
    assertOppositeFaceSums(regular, 9);
    expect(regular.vertices.filter((v) => v.group === 'pole')).toHaveLength(2);
    expect(regular.vertices.filter((v) => v.group === 'equator')).toHaveLength(4);
    for (const v of regular.vertices) {
      expect(v.isAcuteTip).toBe(false);
    }

    const elongated = shape.build(16, { stretch: 1.4 });
    assertConvexPolyhedronInvariants(elongated, 8, 6, 16, ['pole', 'equator']);
    assertOppositeFaceSums(elongated, 9);
    expect(elongated.bounds3D.size.z).toBeGreaterThan(regular.bounds3D.size.z);
    expect(elongated.bounds3D.size.x).toBeLessThan(regular.bounds3D.size.x);

    const squat = shape.build(16, { stretch: 0.75 });
    assertConvexPolyhedronInvariants(squat, 8, 6, 16, ['pole', 'equator']);
    expect(squat.bounds3D.size.z).toBeLessThan(regular.bounds3D.size.z);
    expect(squat.bounds3D.size.x).toBeGreaterThan(regular.bounds3D.size.x);

    expect(() => shape.build(-2)).toThrow(/sizeMm/i);
    expect(() => shape.build(16, { stretch: 0.4 })).toThrow(/stretch/i);
    expect(() => shape.build(16, { stretch: 2.0 })).toThrow(/stretch/i);
    expect(() => shape.build(16, undefined, 'bad')).toThrow(/preset/i);
  });

  it('D12DodecaShape builds balanced 12-sided dodecahedron', () => {
    const shape = new D12DodecaShape();
    expect(shape.id).toBe('d12-dodeca');
    expect(shape.faceCount).toBe(12);
    expect(shape.defaultSizeMm).toBe(18);
    expect(shape.hasSixAndNine).toBe(true);

    const spec = shape.build(18);
    assertConvexPolyhedronInvariants(spec, 12, 20, 18);
    assertOppositeFaceSums(spec, 13);
    for (const v of spec.vertices) {
      expect(v.isAcuteTip).toBe(false);
      expect(v.minEdgeAngleDeg).toBeCloseTo(108, 5);
    }
    expect(() => shape.build(Number.NaN)).toThrow(/sizeMm/i);
    expect(() => shape.build(18, undefined, 'bad')).toThrow(/preset/i);
  });

  it('D20IcosaShape builds standard balanced d20 with 20 adjacent to 2, 8, 14', () => {
    const shape = new D20IcosaShape();
    expect(shape.id).toBe('d20-icosa');
    expect(shape.faceCount).toBe(20);
    expect(shape.defaultSizeMm).toBe(20);
    expect(shape.hasSixAndNine).toBe(true);
    expect(shape.layoutPresets.map((p) => p.id)).toEqual(['standard', 'spindown']);

    const spec = shape.build(20);
    assertConvexPolyhedronInvariants(spec, 20, 12, 20);
    assertOppositeFaceSums(spec, 21);
    for (const v of spec.vertices) {
      expect(v.isAcuteTip).toBe(false);
      expect(v.minEdgeAngleDeg).toBeCloseTo(60, 5);
    }

    const face20 = spec.faces.find((f) => f.slots[0]!.defaultValue === '20')!;
    const neighborValues = spec.faces
      .filter((f) => sharesEdge(face20, f))
      .map((f) => Number(f.slots[0]!.defaultValue))
      .sort((a, b) => a - b);
    expect(neighborValues).toEqual([2, 8, 14]);
  });

  it('D20IcosaShape spindown preset places consecutive numbers 20..1 on edge-adjacent faces', () => {
    const shape = new D20IcosaShape();
    const spec = shape.build(20, undefined, 'spindown');
    assertConvexPolyhedronInvariants(spec, 20, 12, 20);

    const byValue = new Map(
      spec.faces.map((f) => [Number(f.slots[0]!.defaultValue), f]),
    );
    expect(byValue.size).toBe(20);
    for (let n = 20; n >= 2; n--) {
      expect(sharesEdge(byValue.get(n)!, byValue.get(n - 1)!)).toBe(true);
    }
    expect(() => shape.build(20, undefined, 'unknown')).toThrow(/preset/i);
  });
});
