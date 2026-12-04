import { describe, expect, it } from 'vitest';
import { Vec3, signedArea2D } from '../math';
import { D10TrapShape, D100TrapShape } from './d10Trap';
import type { PolyhedronSpec } from './types';

function assertKiteGeometryInvariants(spec: PolyhedronSpec, sizeMm: number): void {
  expect(spec.faces).toHaveLength(10);
  expect(spec.halfSpaces).toHaveLength(10);
  expect(spec.vertices).toHaveLength(12);

  // Two poles are acute tips; 10 equatorial vertices are not.
  const acuteTips = spec.vertices.filter((v) => v.isAcuteTip);
  expect(acuteTips).toHaveLength(2);
  for (const tip of acuteTips) {
    expect(Math.abs(tip.position.x)).toBeLessThan(1e-9);
    expect(Math.abs(tip.position.y)).toBeLessThan(1e-9);
  }

  for (const v of spec.vertices) {
    for (const plane of spec.halfSpaces) {
      expect(plane.signedDistanceTo(v.position)).toBeLessThanOrEqual(1e-9);
    }
  }

  for (const face of spec.faces) {
    expect(face.boundary2D).toHaveLength(4);
    expect(signedArea2D(face.boundary2D)).toBeGreaterThan(0);
    const plane = spec.halfSpaces[face.faceIndex]!;
    for (const pt of face.boundary2D) {
      expect(Math.abs(plane.signedDistanceTo(face.frame.toWorld(pt)))).toBeLessThan(1e-9);
    }
    const opp = spec.faces.find((other) =>
      other.frame.normal.equals(face.frame.normal.negate(), 1e-6),
    )!;
    expect(plane.distance + spec.halfSpaces[opp.faceIndex]!.distance).toBeCloseTo(sizeMm, 4);
  }
}

describe('D10TrapShape and D100TrapShape', () => {
  const d10 = new D10TrapShape();
  const d100 = new D100TrapShape();

  it('exposes expected metadata and stretch parameter spec', () => {
    expect(d10.id).toBe('d10-trap');
    expect(d10.faceCount).toBe(10);
    expect(d10.defaultSizeMm).toBe(16);
    expect(d10.hasSixAndNine).toBe(true);
    expect(d10.parameterSpecs).toHaveLength(1);
    expect(d10.parameterSpecs[0]).toMatchObject({
      key: 'stretch',
      min: 0.75,
      max: 1.35,
      step: 0.05,
      defaultValue: 1.0,
    });

    expect(d100.id).toBe('d100-trap');
    expect(d100.faceCount).toBe(10);
    expect(d100.defaultSizeMm).toBe(16);
    expect(d100.hasSixAndNine).toBe(false);
    expect(d100.parameterSpecs).toEqual(d10.parameterSpecs);
  });

  it('maintains strict kite planarity (< 1e-9), exact sizeMm, and pole tips across stretch values', () => {
    for (const stretch of [0.75, 1.0, 1.35]) {
      const spec = d10.build(16, { stretch });
      assertKiteGeometryInvariants(spec, 16);

      // Lower pole already points along -Z so printOrientation is identity.
      const lowerPole = spec.vertices.find((v) => v.isAcuteTip && v.position.z < 0)!;
      expect(
        spec.printOrientation.rotateVec3(lowerPole.outwardNormal).equals(new Vec3(0, 0, -1), 1e-6),
      ).toBe(true);
      expect(spec.finEdges).toHaveLength(5);
    }
  });

  it('places odd 1..9 on upper half and even 0..8 on lower half with opposite sums = 9', () => {
    const spec = d10.build(16);
    const seen = new Set<number>();

    for (const face of spec.faces) {
      const value = Number(face.slots[0]!.defaultValue);
      seen.add(value);
      if (face.frame.normal.z > 0) {
        expect(value % 2).toBe(1);
      } else {
        expect(value % 2).toBe(0);
      }
      const opp = spec.faces.find((other) =>
        other.frame.normal.equals(face.frame.normal.negate(), 1e-6),
      )!;
      expect(value + Number(opp.slots[0]!.defaultValue)).toBe(9);
    }
    expect(seen.size).toBe(10);
  });

  it('builds D100TrapShape with 00..90 labels summing to 90 across opposite faces', () => {
    const spec = d100.build(16, { stretch: 1.2 });
    const labels = new Set<string>();
    for (const face of spec.faces) {
      const label = face.slots[0]!.defaultValue;
      labels.add(label);
      const opp = spec.faces.find((other) =>
        other.frame.normal.equals(face.frame.normal.negate(), 1e-6),
      )!;
      expect(Number(label) + Number(opp.slots[0]!.defaultValue)).toBe(90);
    }
    expect([...labels].sort()).toEqual([
      '00',
      '10',
      '20',
      '30',
      '40',
      '50',
      '60',
      '70',
      '80',
      '90',
    ]);
  });

  it('exposes standard, vertical, and vertical-inverted presets on D100TrapShape with 0°, 90°, and -90° rotations', () => {
    expect(d100.layoutPresets.map((p) => p.id)).toEqual([
      'standard',
      'vertical',
      'vertical-inverted',
    ]);
    expect(d10.layoutPresets.map((p) => p.id)).toEqual(['standard']);

    const standardSpec = d100.build(16, undefined, 'standard');
    expect(standardSpec.faces.every((f) => f.slots[0]!.rotationDeg === 0)).toBe(true);

    const verticalSpec = d100.build(16, { stretch: 1.15 }, 'vertical');
    assertKiteGeometryInvariants(verticalSpec, 16);
    expect(verticalSpec.faces.every((f) => f.slots[0]!.rotationDeg === 90)).toBe(true);

    const invertedSpec = d100.build(16, { stretch: 1.15 }, 'vertical-inverted');
    assertKiteGeometryInvariants(invertedSpec, 16);
    expect(invertedSpec.faces.every((f) => f.slots[0]!.rotationDeg === -90)).toBe(true);
    expect(invertedSpec.vertices.slice(0, 2).every((v) => v.group === 'pole')).toBe(true);
    expect(invertedSpec.vertices.slice(2).every((v) => v.group === 'equator')).toBe(true);
  });

  it('rejects out-of-range stretch, invalid sizeMm, and unknown preset', () => {
    expect(() => d10.build(16, { stretch: 0.5 })).toThrow(/stretch/i);
    expect(() => d10.build(16, { stretch: 1.5 })).toThrow(/stretch/i);
    expect(() => d10.build(0)).toThrow(/sizeMm/i);
    expect(() => d10.build(16, undefined, 'vertical')).toThrow(/preset/i);
    expect(() => d100.build(16, undefined, 'invalid')).toThrow(/preset/i);
  });
});
