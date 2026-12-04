import { describe, expect, it } from 'vitest';
import { BoundingBox3D, Vec3 } from '../../math';
import { D6CubeShape, D20IcosaShape, type PolyhedronSpec } from '../../shapes';
import {
  computeBoundingRadius,
  computeFaceNormalPose,
  matchPointToFaceIndex,
} from './cameraMath';

describe('computeBoundingRadius', () => {
  it('computes exact circumradius for a 16 mm D6 cube', () => {
    const spec = new D6CubeShape().build(16);
    expect(computeBoundingRadius(spec)).toBeCloseTo(8 * Math.sqrt(3), 6);
  });

  it('computes positive bounding radius for a D20 icosahedron', () => {
    const spec = new D20IcosaShape().build(20);
    const radius = computeBoundingRadius(spec);
    expect(radius).toBeGreaterThan(10);
    for (const vertex of spec.vertices) {
      expect(vertex.position.distanceTo(spec.bounds3D.center)).toBeLessThanOrEqual(
        radius + 1e-9,
      );
    }
  });

  it('falls back to bounds half-diagonal when vertices list is empty', () => {
    const spec: PolyhedronSpec = {
      shapeId: 'empty',
      halfSpaces: [],
      vertices: [],
      faces: [],
      bounds3D: new BoundingBox3D(new Vec3(-3, -4, 0), new Vec3(3, 4, 0)),
      printOrientation: new D6CubeShape().build(10).printOrientation,
      finEdges: [],
      allowPointCut: true,
    };
    expect(computeBoundingRadius(spec)).toBeCloseTo(5, 6);
  });
});

describe('computeFaceNormalPose', () => {
  it('places camera along face normal with right-handed vAxis up vector', () => {
    const spec = new D20IcosaShape().build(20);
    const radius = computeBoundingRadius(spec);
    const face = spec.faces[5]!;
    const pose = computeFaceNormalPose(face, radius);

    expect(pose.target.equals(face.frame.origin, 1e-9)).toBe(true);
    expect(pose.up.equals(face.frame.vAxis, 1e-9)).toBe(true);
    expect(pose.orthoHalfExtent).toBeCloseTo(radius * 1.45, 9);

    const offset = pose.position.sub(pose.target);
    expect(offset.length).toBeCloseTo(radius * 3.2, 6);
    expect(offset.normalized().equals(face.frame.normal, 1e-9)).toBe(true);

    // View direction (-normal) x up (vAxis) equals face uAxis (right on screen).
    const viewDir = pose.target.sub(pose.position).normalized();
    expect(viewDir.cross(pose.up).equals(face.frame.uAxis, 1e-9)).toBe(true);
  });

  it('respects a custom distanceFactor', () => {
    const spec = new D6CubeShape().build(16);
    const face = spec.faces[0]!;
    const pose = computeFaceNormalPose(face, 10, 4.5);
    expect(pose.position.distanceTo(pose.target)).toBeCloseTo(45, 9);
  });

  it('rejects non-positive dieRadiusMm or distanceFactor', () => {
    const face = new D6CubeShape().build(16).faces[0]!;
    expect(() => computeFaceNormalPose(face, 0)).toThrow();
    expect(() => computeFaceNormalPose(face, -5)).toThrow();
    expect(() => computeFaceNormalPose(face, 10, 0)).toThrow();
  });
});

describe('matchPointToFaceIndex', () => {
  it('matches every face of D6CubeShape when probed with face origin and normal', () => {
    const spec = new D6CubeShape().build(16);
    for (const face of spec.faces) {
      const probe = face.frame.origin.add(face.frame.normal.scale(0.02));
      expect(matchPointToFaceIndex(spec, probe, face.frame.normal)).toBe(face.faceIndex);
      expect(matchPointToFaceIndex(spec, face.frame.origin)).toBe(face.faceIndex);
    }
  });

  it('matches every face of D20IcosaShape including recessed engraving depths', () => {
    const spec = new D20IcosaShape().build(20);
    for (const face of spec.faces) {
      const recessed = face.frame.origin.add(face.frame.normal.scale(-0.5));
      expect(matchPointToFaceIndex(spec, recessed, face.frame.normal)).toBe(face.faceIndex);
      expect(matchPointToFaceIndex(spec, face.frame.origin)).toBe(face.faceIndex);
    }
  });

  it('falls back to nearest face normal dot product when no face exceeds 0.3', () => {
    const baseSpec = new D6CubeShape().build(16);
    const twoFaces: PolyhedronSpec = {
      ...baseSpec,
      faces: [baseSpec.faces[0]!, baseSpec.faces[5]!],
    };
    // Opposite faces (+Z and -Z) both have dot = 0 with a +X probe normal;
    // slightly tilt toward +Z (dot = 0.1 <= 0.3) so fallback picks face 0 (+Z).
    const tiltedNormal = new Vec3(1, 0, 0.1).normalized();
    const matched = matchPointToFaceIndex(twoFaces, new Vec3(0, 0, 0), tiltedNormal);
    expect(matched).toBe(twoFaces.faces[0]!.faceIndex);
  });

  it('handles zero-length worldNormal gracefully and throws on empty faces', () => {
    const spec = new D6CubeShape().build(16);
    const face = spec.faces[2]!;
    expect(matchPointToFaceIndex(spec, face.frame.origin, new Vec3(0, 0, 0))).toBe(
      face.faceIndex,
    );

    const emptySpec: PolyhedronSpec = { ...spec, faces: [] };
    expect(() => matchPointToFaceIndex(emptySpec, new Vec3(0, 0, 0))).toThrow();
  });
});
