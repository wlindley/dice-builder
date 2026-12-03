import { describe, expect, it } from 'vitest';
import { Vec2, Vec3 } from './vec';

describe('Vec2', () => {
  it('stores x and y and computes length and lengthSquared', () => {
    const v = new Vec2(3, 4);
    expect(v.x).toBe(3);
    expect(v.y).toBe(4);
    expect(v.lengthSquared).toBe(25);
    expect(v.length).toBe(5);
  });

  it('supports add, sub, scale, and distanceTo without mutating inputs', () => {
    const a = new Vec2(1, 2);
    const b = new Vec2(4, 6);

    expect(a.add(b).equals(new Vec2(5, 8))).toBe(true);
    expect(b.sub(a).equals(new Vec2(3, 4))).toBe(true);
    expect(a.scale(-2).equals(new Vec2(-2, -4))).toBe(true);
    expect(a.distanceTo(b)).toBe(5);
    expect(a.x).toBe(1);
    expect(a.y).toBe(2);
  });

  it('computes dot and 2D cross products', () => {
    const a = new Vec2(2, 3);
    const b = new Vec2(-4, 5);

    expect(a.dot(b)).toBe(7);
    expect(a.cross(b)).toBe(22);
    expect(b.cross(a)).toBe(-22);
  });

  it('normalizes non-zero vectors and throws on zero-length vector', () => {
    const unit = new Vec2(3, 4).normalized();
    expect(unit.length).toBeCloseTo(1, 12);
    expect(unit.equals(new Vec2(0.6, 0.8))).toBe(true);

    expect(() => new Vec2(0, 0).normalized()).toThrow(/zero-length/i);
  });

  it('rotates counter-clockwise by radians', () => {
    const v = new Vec2(1, 0);
    expect(v.rotate(Math.PI / 2).equals(new Vec2(0, 1), 1e-12)).toBe(true);
    expect(v.rotate(-Math.PI / 2).equals(new Vec2(0, -1), 1e-12)).toBe(true);
  });

  it('checks equality within epsilon', () => {
    const a = new Vec2(1, 2);
    expect(a.equals(new Vec2(1 + 5e-10, 2 - 5e-10))).toBe(true);
    expect(a.equals(new Vec2(1 + 1e-4, 2))).toBe(false);
    expect(a.equals(new Vec2(1 + 1e-4, 2), 1e-3)).toBe(true);
    expect(a.equals(new Vec2(1, 2.5), 1e-3)).toBe(false);
  });
});

describe('Vec3', () => {
  it('stores x, y, z and computes length and lengthSquared', () => {
    const v = new Vec3(2, 3, 6);
    expect(v.x).toBe(2);
    expect(v.y).toBe(3);
    expect(v.z).toBe(6);
    expect(v.lengthSquared).toBe(49);
    expect(v.length).toBe(7);
  });

  it('supports add, sub, scale, negate, and distanceTo', () => {
    const a = new Vec3(1, 2, 3);
    const b = new Vec3(3, 5, 9);

    expect(a.add(b).equals(new Vec3(4, 7, 12))).toBe(true);
    expect(b.sub(a).equals(new Vec3(2, 3, 6))).toBe(true);
    expect(a.scale(3).equals(new Vec3(3, 6, 9))).toBe(true);
    expect(a.negate().equals(new Vec3(-1, -2, -3))).toBe(true);
    expect(a.distanceTo(b)).toBe(7);
  });

  it('computes dot and right-handed cross products', () => {
    const x = new Vec3(1, 0, 0);
    const y = new Vec3(0, 1, 0);
    const z = new Vec3(0, 0, 1);

    expect(x.cross(y).equals(z)).toBe(true);
    expect(y.cross(x).equals(z.negate())).toBe(true);
    expect(new Vec3(1, 2, 3).dot(new Vec3(4, -5, 6))).toBe(12);
  });

  it('normalizes non-zero vectors and throws on zero-length vector', () => {
    const unit = new Vec3(0, 3, 4).normalized();
    expect(unit.length).toBeCloseTo(1, 12);
    expect(unit.equals(new Vec3(0, 0.6, 0.8))).toBe(true);

    expect(() => new Vec3(0, 0, 0).normalized()).toThrow(/zero-length/i);
  });

  it('checks equality within epsilon across all three axes', () => {
    const a = new Vec3(1, 2, 3);
    expect(a.equals(new Vec3(1 + 5e-10, 2, 3 - 5e-10))).toBe(true);
    expect(a.equals(new Vec3(1.1, 2, 3))).toBe(false);
    expect(a.equals(new Vec3(1, 2.1, 3))).toBe(false);
    expect(a.equals(new Vec3(1, 2, 3.1))).toBe(false);
    expect(a.equals(new Vec3(1, 2, 3.01), 0.05)).toBe(true);
  });
});
