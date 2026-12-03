import { describe, expect, it } from 'vitest';
import type { IndexedMesh } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import { BinaryStlExporter } from './stlExporter';

function makeCubeMesh(): IndexedMesh {
  const positions = new Float32Array([
    -1, -1, -1,
     1, -1, -1,
     1,  1, -1,
    -1,  1, -1,
    -1, -1,  1,
     1, -1,  1,
     1,  1,  1,
    -1,  1,  1,
  ]);
  const indices = new Uint32Array([
    0, 3, 2, 0, 2, 1,
    4, 5, 6, 4, 6, 7,
    0, 1, 5, 0, 5, 4,
    3, 7, 6, 3, 6, 2,
    0, 4, 7, 0, 7, 3,
    1, 2, 6, 1, 6, 5,
  ]);
  return {
    positions,
    indices,
    triangleCount: 12,
    volumeMm3: 8,
    bounds: new BoundingBox3D(new Vec3(-1, -1, -1), new Vec3(1, 1, 1)),
  };
}

function readVec3(view: DataView, offset: number): Vec3 {
  return new Vec3(
    view.getFloat32(offset, true),
    view.getFloat32(offset + 4, true),
    view.getFloat32(offset + 8, true),
  );
}

describe('BinaryStlExporter', () => {
  const exporter = new BinaryStlExporter();

  it('exposes STL metadata', () => {
    expect(exporter.formatId).toBe('stl');
    expect(exporter.extension).toBe('.stl');
    expect(exporter.mimeType).toBe('model/stl');
  });

  it('writes exact IEEE-754 little-endian Binary STL with header, outward normals, and vertices', () => {
    const mesh = makeCubeMesh();
    const bytes = exporter.export(mesh, { objectName: 'd6_cube' });
    expect(bytes.byteLength).toBe(84 + 50 * 12);

    const headerBytes = bytes.slice(0, 80);
    const expectedText = 'Dice Builder Binary STL (mm)';
    const decoded = new TextDecoder().decode(headerBytes.slice(0, expectedText.length));
    expect(decoded).toBe(expectedText);
    for (let i = expectedText.length; i < 80; i++) {
      expect(headerBytes[i]).toBe(0);
    }

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(80, true)).toBe(12);

    for (let t = 0; t < 12; t++) {
      const base = 84 + t * 50;
      const normal = readVec3(view, base);
      const v0 = readVec3(view, base + 12);
      const v1 = readVec3(view, base + 24);
      const v2 = readVec3(view, base + 36);
      const attrCount = view.getUint16(base + 48, true);

      expect(normal.length).toBeCloseTo(1, 5);
      const centroid = v0.add(v1).add(v2).scale(1 / 3);
      expect(normal.dot(centroid)).toBeGreaterThan(0);

      for (const corner of [v0, v1, v2]) {
        expect(Math.abs(corner.x)).toBe(1);
        expect(Math.abs(corner.y)).toBe(1);
        expect(Math.abs(corner.z)).toBe(1);
      }
      expect(attrCount).toBe(0);
    }
  });

  it('writes zero normal for a degenerate zero-area triangle without throwing', () => {
    const degenerateMesh: IndexedMesh = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(2, 0, 0)),
    };
    const bytes = exporter.export(degenerateMesh, { objectName: 'sliver' });
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const normal = readVec3(view, 84);
    expect(normal.equals(new Vec3(0, 0, 0))).toBe(true);
  });

  it('throws on an empty mesh or invalid index data', () => {
    const emptyMesh: IndexedMesh = {
      positions: new Float32Array(0),
      indices: new Uint32Array(0),
      triangleCount: 0,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(0, 0, 0)),
    };
    expect(() => exporter.export(emptyMesh, { objectName: 'empty' })).toThrow(/empty/i);

    const outOfBoundsMesh: IndexedMesh = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 5]),
      triangleCount: 1,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(1, 1, 0)),
    };
    expect(() => exporter.export(outOfBoundsMesh, { objectName: 'oob' })).toThrow(/bounds/i);
  });
});
