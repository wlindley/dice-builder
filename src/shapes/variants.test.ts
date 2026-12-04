import { describe, expect, it } from 'vitest';
import { Vec3, signedArea2D } from '../math';
import { D3CrystalShape, D4CrystalShape } from './crystalPrism';
import { D2CoinShape } from './d2Coin';
import { D4ShardShape } from './d4Shard';
import { D12RhombicShape } from './d12Rhombic';
import type { PolyhedronSpec } from './types';

function assertConvexInvariants(
  spec: PolyhedronSpec,
  expectedFaces: number,
  expectedHalfSpaces: number,
  expectedVertices: number,
): void {
  expect(spec.faces).toHaveLength(expectedFaces);
  expect(spec.halfSpaces).toHaveLength(expectedHalfSpaces);
  expect(spec.vertices).toHaveLength(expectedVertices);

  for (const v of spec.vertices) {
    expect(v.outwardNormal.length).toBeCloseTo(1, 7);
    for (const plane of spec.halfSpaces) {
      expect(plane.signedDistanceTo(v.position)).toBeLessThanOrEqual(1e-7);
    }
  }
  for (let i = 0; i < spec.faces.length; i++) {
    const face = spec.faces[i]!;
    expect(face.faceIndex).toBe(i);
    expect(signedArea2D(face.boundary2D)).toBeGreaterThan(0);
    expect(face.frame.normal.length).toBeCloseTo(1, 7);
    expect(face.inscribedRadiusMm).toBeGreaterThan(0);
    for (const pt of face.boundary2D) {
      const world = face.frame.toWorld(pt);
      const maxDist = Math.max(...spec.halfSpaces.map((p) => p.signedDistanceTo(world)));
      expect(Math.abs(maxDist)).toBeLessThan(1e-7);
    }
  }
}

describe('D4CrystalShape and D3CrystalShape', () => {
  const d4 = new D4CrystalShape();
  const d3 = new D3CrystalShape();

  it('exposes metadata and parameter specs for d4-crystal and d3-crystal', () => {
    expect(d4).toMatchObject({ id: 'd4-crystal', displayName: 'd4 (Crystal)', faceCount: 4, defaultSizeMm: 14, hasSixAndNine: false });
    expect(d3).toMatchObject({ id: 'd3-crystal', displayName: 'd3 (Crystal)', faceCount: 3, defaultSizeMm: 14, hasSixAndNine: false });
    expect(d4.parameterSpecs.map((p) => p.key)).toEqual(['bodyLengthRatio', 'tipHeightRatio']);
    expect(d3.parameterSpecs).toEqual(d4.parameterSpecs);
  });

  it('builds exact crystal prism geometry and responds to body/tip sliders', () => {
    const spec4 = d4.build(14);
    assertConvexInvariants(spec4, 4, 12, 10);
    expect(spec4.bounds3D.size.x).toBeCloseTo(14, 6);
    expect(spec4.bounds3D.size.y).toBeCloseTo(14, 6);
    expect(spec4.bounds3D.size.z).toBeCloseTo((1.25 + 2 * 0.45) * 14, 6);
    expect(spec4.finEdges).toHaveLength(4);
    expect(spec4.faces.map((f) => f.slots[0]!.defaultValue).sort()).toEqual(['1', '2', '3', '4']);
    for (const face of spec4.faces) {
      const opp = spec4.faces.find((o) => o.frame.normal.equals(face.frame.normal.negate(), 1e-6))!;
      expect(Number(face.slots[0]!.defaultValue) + Number(opp.slots[0]!.defaultValue)).toBe(5);
    }

    const sharp4 = d4.build(14, { bodyLengthRatio: 1.8, tipHeightRatio: 0.85 });
    expect(sharp4.bounds3D.size.z).toBeCloseTo((1.8 + 2 * 0.85) * 14, 6);
    expect(sharp4.vertices.filter((v) => v.isAcuteTip)).toHaveLength(2);
    expect(sharp4.vertices.filter((v) => v.group === 'pole')).toHaveLength(2);
    expect(sharp4.vertices.filter((v) => v.group === 'shoulder')).toHaveLength(8);

    const spec3 = d3.build(14, { bodyLengthRatio: 1.5, tipHeightRatio: 0.8 });
    assertConvexInvariants(spec3, 3, 9, 8);
    expect(spec3.vertices.filter((v) => v.group === 'pole')).toHaveLength(2);
    expect(spec3.vertices.filter((v) => v.group === 'shoulder')).toHaveLength(6);
    expect(spec3.bounds3D.size.z).toBeCloseTo((1.5 + 2 * 0.8) * 14, 6);
    expect(spec3.finEdges).toHaveLength(3);
    expect(spec3.vertices.filter((v) => v.isAcuteTip)).toHaveLength(2);
    expect(spec3.faces.map((f) => f.slots[0]!.defaultValue)).toEqual(['1', '2', '3']);
  });

  it('rejects invalid crystal parameters, sizeMm, and presets', () => {
    expect(() => d4.build(14, { bodyLengthRatio: 0.5 })).toThrow(/bodyLengthRatio/i);
    expect(() => d4.build(14, { tipHeightRatio: 1.1 })).toThrow(/tipHeightRatio/i);
    expect(() => d3.build(0)).toThrow(/sizeMm/i);
    expect(() => d3.build(14, undefined, 'bad')).toThrow(/preset/i);
  });
});

describe('D4ShardShape', () => {
  const shard = new D4ShardShape();

  it('builds asymmetric 4-sided shard with sharp bottom tip and equator width = sizeMm', () => {
    expect(shard).toMatchObject({ id: 'd4-shard', displayName: 'd4 (Shard / Teardrop)', faceCount: 4, defaultSizeMm: 16, hasSixAndNine: false });
    expect(shard.parameterSpecs.map((p) => p.key)).toEqual(['topTipRatio', 'bottomTipRatio']);

    const spec = shard.build(16);
    assertConvexInvariants(spec, 4, 8, 6);
    expect(spec.bounds3D.size.x).toBeCloseTo(16, 6);
    expect(spec.bounds3D.size.y).toBeCloseTo(16, 6);
    expect(spec.bounds3D.size.z).toBeCloseTo((0.7 + 1.5) * 16, 6);
    expect(spec.vertices[0]!.isAcuteTip).toBe(true);
    expect(spec.vertices[0]!.group).toBe('bottom-tip');
    expect(spec.vertices[1]!.group).toBe('top-tip');
    expect(spec.vertices.slice(2).every((v) => v.group === 'shoulder')).toBe(true);
    expect(spec.printOrientation.rotateVec3(spec.vertices[0]!.outwardNormal).equals(new Vec3(0, 0, -1), 1e-6)).toBe(true);
    expect(spec.finEdges).toHaveLength(4);
    expect(spec.faces.map((f) => f.slots[0]!.defaultValue).sort()).toEqual(['1', '2', '3', '4']);

    const tall = shard.build(16, { topTipRatio: 1.1, bottomTipRatio: 2.2 });
    expect(tall.bounds3D.size.z).toBeCloseTo((1.1 + 2.2) * 16, 6);
    expect(tall.vertices.filter((v) => v.isAcuteTip)).toHaveLength(2);
  });

  it('rejects out-of-range shard params, sizeMm, and presets', () => {
    expect(() => shard.build(16, { topTipRatio: 0.2 })).toThrow(/topTipRatio/i);
    expect(() => shard.build(16, { bottomTipRatio: 2.6 })).toThrow(/bottomTipRatio/i);
    expect(() => shard.build(-5)).toThrow(/sizeMm/i);
    expect(() => shard.build(16, undefined, 'bad')).toThrow(/preset/i);
  });
});

describe('D12RhombicShape', () => {
  const rhombic = new D12RhombicShape();

  it('builds exact rhombic dodecahedron with opposite face distance = sizeMm and opposite sum = 13', () => {
    expect(rhombic).toMatchObject({ id: 'd12-rhombic', displayName: 'd12 (Rhombic)', faceCount: 12, defaultSizeMm: 18, hasSixAndNine: true });
    expect(rhombic.parameterSpecs).toHaveLength(0);

    const spec = rhombic.build(18);
    assertConvexInvariants(spec, 12, 12, 14);
    const seen = new Set<number>();
    for (const face of spec.faces) {
      expect(face.boundary2D).toHaveLength(4);
      const val = Number(face.slots[0]!.defaultValue);
      seen.add(val);
      const plane = spec.halfSpaces[face.faceIndex]!;
      const oppIdx = spec.faces.findIndex((o) => o.frame.normal.equals(face.frame.normal.negate(), 1e-6));
      expect(oppIdx).toBeGreaterThanOrEqual(0);
      expect(plane.distance + spec.halfSpaces[oppIdx]!.distance).toBeCloseTo(18, 5);
      expect(val + Number(spec.faces[oppIdx]!.slots[0]!.defaultValue)).toBe(13);
    }
    expect(seen.size).toBe(12);
    expect(spec.vertices.filter((v) => v.group === '3-way-corner')).toHaveLength(8);
    const points = spec.vertices.filter((v) => v.group === '4-way-point');
    expect(points).toHaveLength(6);
    expect(points.every((v) => v.isAcuteTip && v.minEdgeAngleDeg <= 90)).toBe(true);
    expect(() => rhombic.build(0)).toThrow(/sizeMm/i);
    expect(() => rhombic.build(18, undefined, 'bad')).toThrow(/preset/i);
  });
});

describe('D2CoinShape', () => {
  const coin = new D2CoinShape();

  it('builds disc with parametric thickness, segments (6..64), rim group, and allowPointCut: false', () => {
    expect(coin).toMatchObject({ id: 'd2-coin', displayName: 'd2 (Coin)', faceCount: 2, defaultSizeMm: 24, hasSixAndNine: false });
    expect(coin.parameterSpecs.map((p) => p.key)).toEqual(['thicknessRatio', 'segments']);

    const spec = coin.build(24);
    assertConvexInvariants(spec, 2, 34, 64);
    expect(spec.allowPointCut).toBe(false);
    expect(spec.vertices.every((v) => v.group === 'rim')).toBe(true);
    expect(spec.bounds3D.size.z).toBeCloseTo(0.15 * 24, 6);
    expect(spec.faces.map((f) => f.slots[0]!.defaultValue)).toEqual(['1', '2']);

    assertConvexInvariants(coin.build(24, { segments: 6 }), 2, 8, 12);
    assertConvexInvariants(coin.build(24, { segments: 64 }), 2, 66, 128);
    expect(coin.build(24, { thicknessRatio: 0.3 }).bounds3D.size.z).toBeCloseTo(0.3 * 24, 6);
    expect(() => coin.build(24, { thicknessRatio: 0.05 })).toThrow(/thicknessRatio/i);
    expect(() => coin.build(24, { segments: 5 })).toThrow(/segments/i);
    expect(() => coin.build(24, { segments: 65 })).toThrow(/segments/i);
    expect(() => coin.build(0)).toThrow(/sizeMm/i);
    expect(() => coin.build(24, undefined, 'bad')).toThrow(/preset/i);
  });
});
