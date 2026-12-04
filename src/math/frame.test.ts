import { describe, expect, it } from 'vitest';
import { FaceFrame, Plane, Quaternion } from './frame';
import { Vec2, Vec3 } from './vec';

function applyMat4(m: readonly number[], v: Vec3, w = 1): Vec3 {
  const x = m[0]! * v.x + m[4]! * v.y + m[8]! * v.z + m[12]! * w;
  const y = m[1]! * v.x + m[5]! * v.y + m[9]! * v.z + m[13]! * w;
  const z = m[2]! * v.x + m[6]! * v.y + m[10]! * v.z + m[14]! * w;
  return new Vec3(x, y, z);
}

describe('Plane', () => {
  it('normalizes the normal in constructor and throws on zero normal', () => {
    const plane = new Plane(new Vec3(0, 0, 5), 3);
    expect(plane.normal.equals(new Vec3(0, 0, 1))).toBe(true);
    expect(plane.distance).toBe(3);

    expect(() => new Plane(new Vec3(0, 0, 0), 1)).toThrow(/zero-length/i);
  });

  it('constructs from point and normal and computes signedDistanceTo', () => {
    const plane = Plane.fromPointAndNormal(new Vec3(1, 2, 5), new Vec3(0, 0, 2));
    expect(plane.normal.equals(new Vec3(0, 0, 1))).toBe(true);
    expect(plane.distance).toBe(5);

    expect(plane.signedDistanceTo(new Vec3(10, -4, 5))).toBeCloseTo(0, 12);
    expect(plane.signedDistanceTo(new Vec3(0, 0, 3))).toBeCloseTo(-2, 12);
    expect(plane.signedDistanceTo(new Vec3(0, 0, 8))).toBeCloseTo(3, 12);
  });
});

describe('FaceFrame', () => {
  it('builds a right-handed orthonormal frame aligned with hintUp', () => {
    const origin = new Vec3(1, 2, 3);
    const frame = FaceFrame.fromNormalAndHintUp(
      origin,
      new Vec3(0, 0, 4),
      new Vec3(0, 1, 1),
    );

    expect(frame.origin.equals(origin)).toBe(true);
    expect(frame.normal.equals(new Vec3(0, 0, 1))).toBe(true);
    expect(frame.uAxis.equals(new Vec3(1, 0, 0))).toBe(true);
    expect(frame.vAxis.equals(new Vec3(0, 1, 0))).toBe(true);
    expect(frame.uAxis.cross(frame.vAxis).equals(frame.normal)).toBe(true);
  });

  it('falls back deterministically when hintUp is collinear with normal or zero', () => {
    const zFrame = FaceFrame.fromNormalAndHintUp(new Vec3(0, 0, 0), new Vec3(0, 0, 1), new Vec3(0, 0, 1));
    expect(zFrame.uAxis.cross(zFrame.vAxis).equals(zFrame.normal)).toBe(true);
    expect(zFrame.uAxis.length).toBeCloseTo(1, 12);
    expect(zFrame.vAxis.length).toBeCloseTo(1, 12);

    const yFrame = FaceFrame.fromNormalAndHintUp(new Vec3(0, 0, 0), new Vec3(0, 1, 0), new Vec3(0, -1, 0));
    expect(yFrame.uAxis.cross(yFrame.vAxis).equals(yFrame.normal)).toBe(true);
    expect(yFrame.uAxis.dot(yFrame.vAxis)).toBeCloseTo(0, 12);

    const zeroHintFrame = FaceFrame.fromNormalAndHintUp(new Vec3(0, 0, 0), new Vec3(1, 1, 1), new Vec3(0, 0, 0));
    expect(zeroHintFrame.uAxis.cross(zeroHintFrame.vAxis).equals(zeroHintFrame.normal)).toBe(true);

    expect(() =>
      FaceFrame.fromNormalAndHintUp(new Vec3(0, 0, 0), new Vec3(0, 0, 0), new Vec3(0, 1, 0)),
    ).toThrow(/zero-length/i);
  });

  it('maps between local 2D and world 3D coordinates including depthOffset', () => {
    const frame = FaceFrame.fromNormalAndHintUp(
      new Vec3(2, -1, 5),
      new Vec3(1, 1, 0),
      new Vec3(0, 0, 1),
    );
    const local = new Vec2(3.5, -2.25);
    const onPlane = frame.toWorld(local);
    const offset = frame.toWorld(local, -0.75);

    expect(offset.sub(onPlane).equals(frame.normal.scale(-0.75), 1e-12)).toBe(true);
    expect(frame.toLocal(onPlane).equals(local, 1e-12)).toBe(true);
    expect(frame.toLocal(offset).equals(local, 1e-12)).toBe(true);
  });

  it('produces a 16-element column-major Mat4 matching toWorld', () => {
    const frame = FaceFrame.fromNormalAndHintUp(
      new Vec3(4, 5, -2),
      new Vec3(1, 2, 3),
      new Vec3(0, 1, 0),
    );
    const mat = frame.toMat4ColumnMajor();
    expect(mat).toHaveLength(16);
    expect([mat[3], mat[7], mat[11], mat[15]]).toEqual([0, 0, 0, 1]);

    const local = new Vec2(-1.2, 2.4);
    const depth = 0.8;
    const transformed = applyMat4(mat, new Vec3(local.x, local.y, depth));
    expect(transformed.equals(frame.toWorld(local, depth), 1e-12)).toBe(true);
  });
});

describe('Quaternion', () => {
  it('provides identity quaternion that leaves vectors unchanged', () => {
    const q = Quaternion.identity();
    expect(q).toEqual(new Quaternion(0, 0, 0, 1));
    const v = new Vec3(3, -4, 5);
    expect(q.rotateVec3(v).equals(v)).toBe(true);
    expect(q.toMat4ColumnMajor()).toEqual([
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      0, 0, 0, 1,
    ]);
  });

  it('creates rotation from axis-angle and rejects zero axis', () => {
    const q = Quaternion.fromAxisAngle(new Vec3(0, 0, 3), Math.PI / 2);
    expect(q.rotateVec3(new Vec3(1, 0, 0)).equals(new Vec3(0, 1, 0), 1e-12)).toBe(true);
    expect(q.rotateVec3(new Vec3(0, 1, 0)).equals(new Vec3(-1, 0, 0), 1e-12)).toBe(true);

    expect(() => Quaternion.fromAxisAngle(new Vec3(0, 0, 0), 1)).toThrow(/zero-length/i);
  });

  it('creates shortest-arc rotation fromUnitVectors for general, parallel, and anti-parallel cases', () => {
    const qGeneral = Quaternion.fromUnitVectors(new Vec3(2, 0, 0), new Vec3(0, 3, 0));
    expect(qGeneral.rotateVec3(new Vec3(1, 0, 0)).equals(new Vec3(0, 1, 0), 1e-12)).toBe(true);

    const qParallel = Quaternion.fromUnitVectors(new Vec3(0, 1, 0), new Vec3(0, 5, 0));
    expect(qParallel.rotateVec3(new Vec3(1, 2, 3)).equals(new Vec3(1, 2, 3), 1e-12)).toBe(true);

    const qAntiX = Quaternion.fromUnitVectors(new Vec3(1, 0, 0), new Vec3(-1, 0, 0));
    expect(qAntiX.rotateVec3(new Vec3(1, 0, 0)).equals(new Vec3(-1, 0, 0), 1e-12)).toBe(true);

    const qAntiY = Quaternion.fromUnitVectors(new Vec3(0, 1, 0), new Vec3(0, -1, 0));
    expect(qAntiY.rotateVec3(new Vec3(0, 1, 0)).equals(new Vec3(0, -1, 0), 1e-12)).toBe(true);

    expect(() => Quaternion.fromUnitVectors(new Vec3(0, 0, 0), new Vec3(1, 0, 0))).toThrow(
      /zero-length/i,
    );
  });

  it('multiplies quaternions in standard composition order and matches Mat4 rotation', () => {
    const rotZ = Quaternion.fromAxisAngle(new Vec3(0, 0, 1), Math.PI / 2);
    const rotX = Quaternion.fromAxisAngle(new Vec3(1, 0, 0), Math.PI / 2);
    const combined = rotX.multiply(rotZ);

    const v = new Vec3(1, 2, 3);
    const expected = rotX.rotateVec3(rotZ.rotateVec3(v));
    expect(combined.rotateVec3(v).equals(expected, 1e-12)).toBe(true);

    const mat = combined.toMat4ColumnMajor();
    expect(mat).toHaveLength(16);
    expect(applyMat4(mat, v).equals(expected, 1e-12)).toBe(true);
  });

  it('computes inverse for unit and non-unit quaternions and rejects zero quaternion', () => {
    const q = Quaternion.fromAxisAngle(new Vec3(1, -2, 3), 1.1);
    const inv = q.inverse();
    expect(inv).toEqual(new Quaternion(-q.x, -q.y, -q.z, q.w));
    const prod = q.multiply(inv);
    expect([prod.x, prod.y, prod.z, prod.w]).toEqual([
      expect.closeTo(0, 12), expect.closeTo(0, 12), expect.closeTo(0, 12), expect.closeTo(1, 12),
    ]);
    const v = new Vec3(4, -5, 6);
    expect(inv.rotateVec3(q.rotateVec3(v)).equals(v, 1e-12)).toBe(true);

    const nonUnit = new Quaternion(1, 2, 3, 4);
    const nonUnitProd = nonUnit.multiply(nonUnit.inverse());
    expect([nonUnitProd.x, nonUnitProd.y, nonUnitProd.z, nonUnitProd.w]).toEqual([
      expect.closeTo(0, 12), expect.closeTo(0, 12), expect.closeTo(0, 12), expect.closeTo(1, 12),
    ]);
    expect(() => new Quaternion(0, 0, 0, 0).inverse()).toThrow(/zero-length/i);
  });
});
