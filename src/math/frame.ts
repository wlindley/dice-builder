import { Vec2, Vec3 } from './vec';

const COLLINEAR_EPSILON = 1e-6;
const UNIT_DOT_THRESHOLD = 1 - 1e-12;

/** Immutable half-space plane defined by `normal.dot(p) <= distance`. */
export class Plane {
  public readonly normal: Vec3;
  public readonly distance: number;

  public constructor(normal: Vec3, distance: number) {
    this.normal = normal.normalized();
    this.distance = distance;
  }

  public static fromPointAndNormal(point: Vec3, normal: Vec3): Plane {
    const unitNormal = normal.normalized();
    return new Plane(unitNormal, unitNormal.dot(point));
  }

  public signedDistanceTo(point: Vec3): number {
    return this.normal.dot(point) - this.distance;
  }
}

function selectHintUp(normal: Vec3, hintUp: Vec3): Vec3 {
  const projected = hintUp.sub(normal.scale(hintUp.dot(normal)));
  if (projected.length > COLLINEAR_EPSILON) {
    return projected;
  }
  // Fall back to a deterministic world axis when hintUp is collinear with normal or zero.
  return Math.abs(normal.y) < 0.9 ? new Vec3(0, 1, 0) : new Vec3(1, 0, 0);
}

/** Right-handed orthonormal 2D-in-3D frame where `uAxis.cross(vAxis) == normal`. */
export class FaceFrame {
  public readonly origin: Vec3;
  public readonly normal: Vec3;
  public readonly uAxis: Vec3;
  public readonly vAxis: Vec3;

  public constructor(origin: Vec3, normal: Vec3, uAxis: Vec3, vAxis: Vec3) {
    this.origin = origin;
    this.normal = normal;
    this.uAxis = uAxis;
    this.vAxis = vAxis;
  }

  public static fromNormalAndHintUp(origin: Vec3, normal: Vec3, hintUp: Vec3): FaceFrame {
    const n = normal.normalized();
    const effectiveUp = selectHintUp(n, hintUp);
    const u = effectiveUp.cross(n).normalized();
    // Re-orthogonalize v via n x u so u, v, n form an exact right-handed basis.
    const v = n.cross(u).normalized();
    return new FaceFrame(origin, n, u, v);
  }

  public toWorld(local: Vec2, depthOffset = 0): Vec3 {
    return this.origin
      .add(this.uAxis.scale(local.x))
      .add(this.vAxis.scale(local.y))
      .add(this.normal.scale(depthOffset));
  }

  public toLocal(world: Vec3): Vec2 {
    const delta = world.sub(this.origin);
    return new Vec2(delta.dot(this.uAxis), delta.dot(this.vAxis));
  }

  public toMat4ColumnMajor(): readonly number[] {
    const u = this.uAxis;
    const v = this.vAxis;
    const n = this.normal;
    const o = this.origin;
    return [
      u.x, u.y, u.z, 0,
      v.x, v.y, v.z, 0,
      n.x, n.y, n.z, 0,
      o.x, o.y, o.z, 1,
    ];
  }
}

function orthogonalUnitAxis(unitVec: Vec3): Vec3 {
  const candidate = new Vec3(1, 0, 0).cross(unitVec);
  if (candidate.lengthSquared > 1e-12) {
    return candidate.normalized();
  }
  return new Vec3(0, 1, 0).cross(unitVec).normalized();
}

/** Immutable unit quaternion representing a 3D rotation. */
export class Quaternion {
  public readonly x: number;
  public readonly y: number;
  public readonly z: number;
  public readonly w: number;

  public constructor(x: number, y: number, z: number, w: number) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }

  public static identity(): Quaternion {
    return new Quaternion(0, 0, 0, 1);
  }

  public static fromAxisAngle(axis: Vec3, radians: number): Quaternion {
    const u = axis.normalized();
    const half = radians * 0.5;
    const s = Math.sin(half);
    return new Quaternion(u.x * s, u.y * s, u.z * s, Math.cos(half));
  }

  public static fromUnitVectors(from: Vec3, to: Vec3): Quaternion {
    const a = from.normalized();
    const b = to.normalized();
    const dot = a.dot(b);
    if (dot >= UNIT_DOT_THRESHOLD) {
      return Quaternion.identity();
    }
    if (dot <= -UNIT_DOT_THRESHOLD) {
      const ortho = orthogonalUnitAxis(a);
      return new Quaternion(ortho.x, ortho.y, ortho.z, 0);
    }
    // Half-angle identity: normalize([a x b, 1 + a . b]) avoids trig calls.
    const cross = a.cross(b);
    return Quaternion.normalizedFrom(cross.x, cross.y, cross.z, 1 + dot);
  }

  public rotateVec3(v: Vec3): Vec3 {
    const qVec = new Vec3(this.x, this.y, this.z);
    const t = qVec.cross(v).scale(2);
    return v.add(t.scale(this.w)).add(qVec.cross(t));
  }

  public inverse(): Quaternion {
    const lenSq = this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
    if (lenSq <= 0) {
      throw new Error('Cannot invert a zero-length quaternion');
    }
    if (Math.abs(lenSq - 1) <= 1e-12) {
      return new Quaternion(-this.x, -this.y, -this.z, this.w);
    }
    return Quaternion.normalizedFrom(-this.x, -this.y, -this.z, this.w);
  }

  public multiply(o: Quaternion): Quaternion {
    return Quaternion.normalizedFrom(
      this.w * o.x + this.x * o.w + this.y * o.z - this.z * o.y,
      this.w * o.y - this.x * o.z + this.y * o.w + this.z * o.x,
      this.w * o.z + this.x * o.y - this.y * o.x + this.z * o.w,
      this.w * o.w - this.x * o.x - this.y * o.y - this.z * o.z,
    );
  }

  public toMat4ColumnMajor(): readonly number[] {
    const xx = this.x * this.x, yy = this.y * this.y, zz = this.z * this.z;
    const xy = this.x * this.y, xz = this.x * this.z, yz = this.y * this.z;
    const wx = this.w * this.x, wy = this.w * this.y, wz = this.w * this.z;
    return [
      1 - 2 * (yy + zz), 2 * (xy + wz), 2 * (xz - wy), 0,
      2 * (xy - wz), 1 - 2 * (xx + zz), 2 * (yz + wx), 0,
      2 * (xz + wy), 2 * (yz - wx), 1 - 2 * (xx + yy), 0,
      0, 0, 0, 1,
    ];
  }

  private static normalizedFrom(x: number, y: number, z: number, w: number): Quaternion {
    const len = Math.hypot(x, y, z, w);
    return new Quaternion(x / len, y / len, z / len, w / len);
  }
}
