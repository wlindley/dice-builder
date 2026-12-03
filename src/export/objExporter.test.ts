import { describe, expect, it } from 'vitest';
import type { IndexedMesh } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import { ObjExporter } from './objExporter';

function makeTetrahedronMesh(): IndexedMesh {
  const positions = new Float32Array([
     1,  1,  1,
    -1, -1,  1,
    -1,  1, -1,
     1, -1, -1,
  ]);
  const indices = new Uint32Array([
    0, 1, 2,
    0, 3, 1,
    0, 2, 3,
    1, 3, 2,
  ]);
  return {
    positions,
    indices,
    triangleCount: 4,
    volumeMm3: 8 / 3,
    bounds: new BoundingBox3D(new Vec3(-1, -1, -1), new Vec3(1, 1, 1)),
  };
}

describe('ObjExporter', () => {
  const exporter = new ObjExporter();

  it('exposes OBJ metadata', () => {
    expect(exporter.formatId).toBe('obj');
    expect(exporter.extension).toBe('.obj');
    expect(exporter.mimeType).toBe('model/obj');
  });

  it('writes o, v, vn, and f lines with 5-decimal coordinates and valid 1-based indices', () => {
    const mesh = makeTetrahedronMesh();
    const bytes = exporter.export(mesh, { objectName: 'Obsidian D4!' });
    const text = new TextDecoder().decode(bytes);
    const lines = text.trim().split('\n');

    const oLines = lines.filter((l) => l.startsWith('o '));
    const vLines = lines.filter((l) => l.startsWith('v '));
    const vnLines = lines.filter((l) => l.startsWith('vn '));
    const fLines = lines.filter((l) => l.startsWith('f '));

    expect(oLines).toEqual(['o obsidian-d4']);
    expect(vLines).toHaveLength(4);
    expect(vnLines).toHaveLength(4);
    expect(fLines).toHaveLength(4);

    for (const vLine of vLines) {
      expect(vLine).toMatch(/^v -?\d+\.\d{5} -?\d+\.\d{5} -?\d+\.\d{5}$/);
    }
    for (const vnLine of vnLines) {
      expect(vnLine).toMatch(/^vn -?\d+\.\d{5} -?\d+\.\d{5} -?\d+\.\d{5}$/);
      const [, xStr, yStr, zStr] = vnLine.split(' ');
      const normal = new Vec3(Number(xStr), Number(yStr), Number(zStr));
      expect(normal.length).toBeCloseTo(1, 4);
    }
    fLines.forEach((fLine, idx) => {
      const match = /^f (\d+)\/\/(\d+) (\d+)\/\/(\d+) (\d+)\/\/(\d+)$/.exec(fLine);
      expect(match).not.toBeNull();
      const vIndices = [Number(match![1]), Number(match![3]), Number(match![5])];
      const nIndices = [Number(match![2]), Number(match![4]), Number(match![6])];
      for (const vIdx of vIndices) {
        expect(vIdx).toBeGreaterThanOrEqual(1);
        expect(vIdx).toBeLessThanOrEqual(vLines.length);
      }
      expect(nIndices).toEqual([idx + 1, idx + 1, idx + 1]);
    });
  });

  it('avoids negative zero formatting and falls back to default object name when blank', () => {
    const mesh: IndexedMesh = {
      positions: new Float32Array([-1e-8, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(1, 1, 0)),
    };
    const text = new TextDecoder().decode(exporter.export(mesh, { objectName: '   ' }));
    expect(text).toContain('o dice\n');
    expect(text).toContain('v 0.00000 0.00000 0.00000\n');
    expect(text).not.toContain('-0.00000');
  });

  it('throws on empty mesh or truncated buffers', () => {
    const emptyMesh: IndexedMesh = {
      positions: new Float32Array(0),
      indices: new Uint32Array(0),
      triangleCount: 0,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(0, 0, 0)),
    };
    expect(() => exporter.export(emptyMesh, { objectName: 'empty' })).toThrow(/empty/i);

    const zeroPosMesh: IndexedMesh = {
      positions: new Float32Array(0),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(0, 0, 0)),
    };
    expect(() => exporter.export(zeroPosMesh, { objectName: 'empty-pos' })).toThrow(/multiple of 3/i);

    const badPosMesh: IndexedMesh = {
      positions: new Float32Array([0, 0]),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(0, 0, 0)),
    };
    expect(() => exporter.export(badPosMesh, { objectName: 'bad' })).toThrow(/multiple of 3/i);

    const shortIndicesMesh: IndexedMesh = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1]),
      triangleCount: 1,
      volumeMm3: 0,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(1, 1, 0)),
    };
    expect(() => exporter.export(shortIndicesMesh, { objectName: 'short' })).toThrow(/shorter/i);
  });
});
