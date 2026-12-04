import { describe, expect, it } from 'vitest';
import { computeBuildPlateOffsets } from '../../export';
import { BoundingBox3D, Vec3 } from '../../math';
import {
  computePlatterPositions,
  mapBuildPlateOffsetToYUp,
  type PlatterLayoutItem,
  rotateBoundsPrintToYUp,
} from './platterLayout';

function symmetricBox(width: number, height: number, depth: number): BoundingBox3D {
  return new BoundingBox3D(
    new Vec3(-width * 0.5, -height * 0.5, -depth * 0.5),
    new Vec3(width * 0.5, height * 0.5, depth * 0.5),
  );
}

function worldBox(bounds: BoundingBox3D, offset: Vec3): BoundingBox3D {
  return new BoundingBox3D(bounds.min.add(offset), bounds.max.add(offset));
}

function assertNonOverlappingXZ(boxes: readonly BoundingBox3D[], minGap: number): void {
  const eps = 1e-6;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const separatedX = a.max.x + minGap - eps <= b.min.x || b.max.x + minGap - eps <= a.min.x;
      const separatedZ = a.max.z + minGap - eps <= b.min.z || b.max.z + minGap - eps <= a.min.z;
      expect(separatedX || separatedZ).toBe(true);
    }
  }
}

describe('computePlatterPositions', () => {
  it('returns an empty map for empty input', () => {
    expect(computePlatterPositions([]).size).toBe(0);
  });

  it('centers a single die on XZ and rests its bottom at y = 0', () => {
    const box = symmetricBox(16, 16, 16);
    const positions = computePlatterPositions([{ id: 'd6', bounds: box }]);
    const pos = positions.get('d6')!;

    expect(pos.x).toBeCloseTo(0, 6);
    expect(pos.y).toBeCloseTo(8, 6);
    expect(pos.z).toBeCloseTo(0, 6);
    expect(worldBox(box, pos).min.y).toBeCloseTo(0, 6);
  });

  it('handles asymmetric local bounds and zero min.y without -0', () => {
    const asymmetric = new BoundingBox3D(new Vec3(2, 0, -4), new Vec3(14, 12, 8));
    const positions = computePlatterPositions([{ id: 'shard', bounds: asymmetric }]);
    const pos = positions.get('shard')!;
    const placed = worldBox(asymmetric, pos);

    expect(Object.is(pos.y, -0)).toBe(false);
    expect(placed.min.y).toBeCloseTo(0, 6);
    expect(placed.center.x).toBeCloseTo(0, 6);
    expect(placed.center.z).toBeCloseTo(0, 6);
  });

  it('arranges a 7-die set into two centered rows with non-overlapping XZ bounds', () => {
    const sizes: readonly [string, number, number, number][] = [
      ['d4', 18, 15, 16],
      ['d6', 16, 16, 16],
      ['d8', 17, 17, 17],
      ['d10', 18, 16, 18],
      ['d100', 18, 16, 18],
      ['d12', 20, 20, 20],
      ['d20', 22, 22, 22],
    ];
    const items: PlatterLayoutItem[] = sizes.map(([id, w, h, d]) => ({
      id,
      bounds: symmetricBox(w, h, d),
    }));

    const positions = computePlatterPositions(items);
    expect(positions.size).toBe(7);

    const placed = items.map((item) => worldBox(item.bounds, positions.get(item.id)!));
    for (const box of placed) {
      expect(box.min.y).toBeCloseTo(0, 6);
    }
    assertNonOverlappingXZ(placed, 8);

    // Row 0 (5 dice) and Row 1 (2 dice) are each centered around x = 0.
    const row0MinX = Math.min(...placed.slice(0, 5).map((b) => b.min.x));
    const row0MaxX = Math.max(...placed.slice(0, 5).map((b) => b.max.x));
    expect(row0MinX + row0MaxX).toBeCloseTo(0, 6);

    const row1MinX = Math.min(...placed.slice(5, 7).map((b) => b.min.x));
    const row1MaxX = Math.max(...placed.slice(5, 7).map((b) => b.max.x));
    expect(row1MinX + row1MaxX).toBeCloseTo(0, 6);

    // Overall Z span is centered around z = 0, with row 1 strictly behind row 0 by gapMm = 8.
    const row0MaxZ = Math.max(...placed.slice(0, 5).map((b) => b.max.z));
    const row1MinZ = Math.min(...placed.slice(5, 7).map((b) => b.min.z));
    expect(row1MinZ - row0MaxZ).toBeCloseTo(8, 6);
    const allMinZ = Math.min(...placed.map((b) => b.min.z));
    const allMaxZ = Math.max(...placed.map((b) => b.max.z));
    expect(allMinZ + allMaxZ).toBeCloseTo(0, 6);
  });

  it('respects custom gapMm = 0 and maxPerRow = 3', () => {
    const items: PlatterLayoutItem[] = ['a', 'b', 'c', 'd'].map((id) => ({
      id,
      bounds: symmetricBox(10, 10, 10),
    }));
    const positions = computePlatterPositions(items, 0, 3);
    const placed = items.map((item) => worldBox(item.bounds, positions.get(item.id)!));

    expect(placed[0]!.center.x).toBeCloseTo(-10, 6);
    expect(placed[1]!.center.x).toBeCloseTo(0, 6);
    expect(placed[2]!.center.x).toBeCloseTo(10, 6);
    expect(placed[3]!.center.x).toBeCloseTo(0, 6);
    expect(placed[3]!.center.z - placed[0]!.center.z).toBeCloseTo(10, 6);
  });

  it('validates duplicate ids, negative/non-finite gapMm, and invalid maxPerRow', () => {
    const box = symmetricBox(10, 10, 10);
    expect(() => computePlatterPositions([{ id: 'a', bounds: box }, { id: 'a', bounds: box }])).toThrow();
    expect(() => computePlatterPositions([{ id: 'a', bounds: box }], -1)).toThrow();
    expect(() => computePlatterPositions([{ id: 'a', bounds: box }], Number.NaN)).toThrow();
    expect(() => computePlatterPositions([{ id: 'a', bounds: box }], 8, 0)).toThrow();
    expect(() => computePlatterPositions([{ id: 'a', bounds: box }], 8, 2.5)).toThrow();
  });
});

describe('rotateBoundsPrintToYUp', () => {
  it('rotates Z-up print bounds by -90 deg around X so min.z = 0 maps to min.y = 0', () => {
    // Z-up mesh resting at z = 0..24 with asymmetric Y = -6..10
    const zUp = new BoundingBox3D(new Vec3(-8, -6, 0), new Vec3(8, 10, 24));
    const yUp = rotateBoundsPrintToYUp(zUp);

    expect(yUp.min.x).toBe(-8);
    expect(yUp.max.x).toBe(8);
    expect(yUp.min.y).toBe(0);
    expect(yUp.max.y).toBe(24);
    expect(yUp.min.z).toBe(-10);
    expect(yUp.max.z).toBe(6);

    const pos = computePlatterPositions([{ id: 'd20', bounds: yUp }]).get('d20')!;
    expect(pos.y).toBe(0);
    expect(worldBox(yUp, pos).min.y).toBe(0);
    expect(worldBox(yUp, pos).center.z).toBeCloseTo(0, 6);
  });

  it('maps computeBuildPlateOffsets (ox, oy, oz) to Three.js (ox, oz, -oy) with y = 0 and 4mm gaps', () => {
    const zUpItems = [
      { id: 'd4', bounds: new BoundingBox3D(new Vec3(-9, -7, 0), new Vec3(9, 8, 19)) },
      { id: 'd6', bounds: new BoundingBox3D(new Vec3(-8, -8, 0), new Vec3(8, 8, 22)) },
      { id: 'd8', bounds: new BoundingBox3D(new Vec3(-8.5, -8.5, 0), new Vec3(8.5, 8.5, 20)) },
      { id: 'd10', bounds: new BoundingBox3D(new Vec3(-9, -9, 0), new Vec3(9, 9, 20)) },
      { id: 'd100', bounds: new BoundingBox3D(new Vec3(-9, -9, 0), new Vec3(9, 9, 20)) },
      { id: 'd12', bounds: new BoundingBox3D(new Vec3(-10, -10, 0), new Vec3(10, 10, 24)) },
      { id: 'd20', bounds: new BoundingBox3D(new Vec3(-11, -11, 0), new Vec3(11, 11, 26)) },
    ];
    const plateOffsets = computeBuildPlateOffsets(zUpItems);
    const placedYUp = zUpItems.map((item) => {
      const o = plateOffsets.get(item.id)!;
      const threePos = mapBuildPlateOffsetToYUp(o);
      expect(threePos).toEqual(new Vec3(o.x, o.z, -o.y));
      return worldBox(rotateBoundsPrintToYUp(item.bounds), threePos);
    });
    for (const box of placedYUp) expect(box.min.y).toBeCloseTo(0, 6);
    assertNonOverlappingXZ(placedYUp, 4);
  });
});
