const DEFAULT_EPSILON = 1e-9;

/** Immutable 2D vector value object. */
export class Vec2 {
  public readonly x: number;
  public readonly y: number;

  public constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  public get lengthSquared(): number {
    return this.x * this.x + this.y * this.y;
  }

  public get length(): number {
    return Math.hypot(this.x, this.y);
  }

  public add(o: Vec2): Vec2 {
    return new Vec2(this.x + o.x, this.y + o.y);
  }

  public sub(o: Vec2): Vec2 {
    return new Vec2(this.x - o.x, this.y - o.y);
  }

  public scale(s: number): Vec2 {
    return new Vec2(this.x * s, this.y * s);
  }

  public dot(o: Vec2): number {
    return this.x * o.x + this.y * o.y;
  }

  public cross(o: Vec2): number {
    return this.x * o.y - this.y * o.x;
  }

  public normalized(): Vec2 {
    const len = this.length;
    if (len === 0) {
      throw new Error('Cannot normalize a zero-length Vec2');
    }
    return new Vec2(this.x / len, this.y / len);
  }

  public rotate(radians: number): Vec2 {
    const c = Math.cos(radians);
    const s = Math.sin(radians);
    return new Vec2(this.x * c - this.y * s, this.x * s + this.y * c);
  }

  public distanceTo(o: Vec2): number {
    return Math.hypot(this.x - o.x, this.y - o.y);
  }

  public equals(o: Vec2, eps = DEFAULT_EPSILON): boolean {
    return Math.abs(this.x - o.x) <= eps && Math.abs(this.y - o.y) <= eps;
  }
}

/** Immutable 3D vector value object. */
export class Vec3 {
  public readonly x: number;
  public readonly y: number;
  public readonly z: number;

  public constructor(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  public get lengthSquared(): number {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  public get length(): number {
    return Math.hypot(this.x, this.y, this.z);
  }

  public add(o: Vec3): Vec3 {
    return new Vec3(this.x + o.x, this.y + o.y, this.z + o.z);
  }

  public sub(o: Vec3): Vec3 {
    return new Vec3(this.x - o.x, this.y - o.y, this.z - o.z);
  }

  public scale(s: number): Vec3 {
    return new Vec3(this.x * s, this.y * s, this.z * s);
  }

  public negate(): Vec3 {
    return new Vec3(-this.x, -this.y, -this.z);
  }

  public dot(o: Vec3): number {
    return this.x * o.x + this.y * o.y + this.z * o.z;
  }

  public cross(o: Vec3): Vec3 {
    return new Vec3(
      this.y * o.z - this.z * o.y,
      this.z * o.x - this.x * o.z,
      this.x * o.y - this.y * o.x,
    );
  }

  public normalized(): Vec3 {
    const len = this.length;
    if (len === 0) {
      throw new Error('Cannot normalize a zero-length Vec3');
    }
    return new Vec3(this.x / len, this.y / len, this.z / len);
  }

  public distanceTo(o: Vec3): number {
    return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z);
  }

  public equals(o: Vec3, eps = DEFAULT_EPSILON): boolean {
    return (
      Math.abs(this.x - o.x) <= eps &&
      Math.abs(this.y - o.y) <= eps &&
      Math.abs(this.z - o.z) <= eps
    );
  }
}
