import { describe, expect, it } from 'vitest';
import type { IndexedMesh, MeshValidationReport } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import {
  arrangeBuildPlateMesh,
  BinaryStlExporter,
  computeBuildPlateOffsets,
  ObjExporter,
} from './index';
import type { NamedMeshEntry } from './index';

function makeBoxMesh(min: Vec3, max: Vec3): IndexedMesh {
  const positions = new Float32Array([
    min.x, min.y, min.z, max.x, min.y, min.z, max.x, max.y, min.z, min.x, max.y, min.z,
    min.x, min.y, max.z, max.x, min.y, max.z, max.x, max.y, max.z, min.x, max.y, max.z,
  ]);
  const indices = new Uint32Array([
    0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4,
    3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
  ]);
  const size = max.sub(min);
  return {
    positions,
    indices,
    triangleCount: 12,
    volumeMm3: size.x * size.y * size.z,
    bounds: new BoundingBox3D(min, max),
  };
}

function sliceBounds(positions: Float32Array, startVert: number, vertCount: number): BoundingBox3D {
  const pts: Vec3[] = [];
  for (let v = 0; v < vertCount; v++) {
    const base = (startVert + v) * 3;
    pts.push(new Vec3(positions[base]!, positions[base + 1]!, positions[base + 2]!));
  }
  return BoundingBox3D.fromPoints(pts);
}

const VALID_REPORT: MeshValidationReport = {
  isManifold: true, statusCode: 0, triangleCount: 12, volumeMm3: 1, errors: [],
};
const INVALID_REPORT: MeshValidationReport = {
  isManifold: false, statusCode: 2, triangleCount: 12, volumeMm3: 0,
  errors: ['Manifold status error: NotManifold'],
};

describe('computeBuildPlateOffsets & arrangeBuildPlateMesh', () => {
  it('centers a single off-origin die in XY, rests flat at z = 0, and exposes exact offsets', () => {
    const mesh = makeBoxMesh(new Vec3(10, 20, -5), new Vec3(14, 26, 3));
    const entry: NamedMeshEntry = { fileName: 'd6', objectName: 'd6', mesh, validation: VALID_REPORT };

    const offsets = computeBuildPlateOffsets([{ id: 'd6', bounds: mesh.bounds }]);
    expect(offsets.get('d6')).toEqual(new Vec3(-12, -23, 5));
    expect(computeBuildPlateOffsets([])).toEqual(new Map());

    const plate = arrangeBuildPlateMesh([entry]);
    expect(plate.triangleCount).toBe(12);
    expect(plate.volumeMm3).toBe(mesh.volumeMm3);
    expect(plate.bounds.min).toEqual(new Vec3(-2, -3, 0));
    expect(plate.bounds.max).toEqual(new Vec3(2, 3, 8));
  });

  it('packs 7 dice across 2 centered rows on XY with exact gapMm spacing, z = 0, and identical platter offsets', () => {
    const specs: ReadonlyArray<readonly [number, number, number, number]> = [
      [10, 10, 10, -2], [16, 16, 16, -8], [14, 14, 14, 3], [12, 18, 12, -1],
      [14, 14, 15, 0], [18, 16, 18, -4], [20, 20, 20, -10],
    ];
    const entries: NamedMeshEntry[] = specs.map(([wx, wy, hz, z0], idx) => ({
      fileName: `die_${idx}`,
      objectName: `die_${idx}`,
      mesh: makeBoxMesh(new Vec3(idx * 5, -idx * 3, z0), new Vec3(idx * 5 + wx, -idx * 3 + wy, z0 + hz)),
      validation: VALID_REPORT,
    }));

    const offsets = computeBuildPlateOffsets(entries.map((e, i) => ({ id: `id_${i}`, bounds: e.mesh.bounds })));
    const plate = arrangeBuildPlateMesh(entries);
    expect(plate.triangleCount).toBe(7 * 12);
    expect(plate.volumeMm3).toBeCloseTo(entries.reduce((sum, e) => sum + e.mesh.volumeMm3, 0), 6);
    expect(plate.bounds.min.z).toBe(0);
    expect(plate.bounds.max.z).toBe(20);
    expect(plate.bounds.center.x).toBeCloseTo(0, 5);
    expect(plate.bounds.center.y).toBeCloseTo(0, 5);

    const boxes = entries.map((_, i) => sliceBounds(plate.positions, i * 8, 8));
    for (let i = 0; i < boxes.length; i++) {
      expect(boxes[i]!.min.z).toBe(0);
      expect(boxes[i]!.min).toEqual(entries[i]!.mesh.bounds.min.add(offsets.get(`id_${i}`)!));
    }
    for (let i = 0; i < 4; i++) expect(boxes[i + 1]!.min.x - boxes[i]!.max.x).toBeCloseTo(4, 5);
    expect(boxes[6]!.min.x - boxes[5]!.max.x).toBeCloseTo(4, 5);
    const row0MaxY = Math.max(...boxes.slice(0, 5).map((b) => b.max.y));
    const row1MinY = Math.min(...boxes.slice(5, 7).map((b) => b.min.y));
    expect(row1MinY - row0MaxY).toBeCloseTo(4, 5);

    for (let a = 0; a < boxes.length; a++) {
      for (let b = a + 1; b < boxes.length; b++) {
        const sepX = boxes[a]!.max.x <= boxes[b]!.min.x || boxes[b]!.max.x <= boxes[a]!.min.x;
        const sepY = boxes[a]!.max.y <= boxes[b]!.min.y || boxes[b]!.max.y <= boxes[a]!.min.y;
        expect(sepX || sepY).toBe(true);
      }
    }
  });

  it('supports gapMm = 0 and custom maxPerRow with BinaryStlExporter and ObjExporter round-trip', () => {
    const entries: NamedMeshEntry[] = [0, 1, 2, 3].map((i) => ({
      fileName: `cube_${i}`,
      objectName: `cube_${i}`,
      mesh: makeBoxMesh(new Vec3(-1, -1, -1), new Vec3(1, 1, 1)),
    }));
    const plate = arrangeBuildPlateMesh(entries, { gapMm: 0, maxPerRow: 2 });
    expect(plate.bounds.min).toEqual(new Vec3(-2, -2, 0));
    expect(plate.bounds.max).toEqual(new Vec3(2, 2, 2));

    const stlBytes = new BinaryStlExporter().export(plate, { objectName: 'plate' });
    expect(stlBytes.byteLength).toBe(84 + 50 * plate.triangleCount);
    const view = new DataView(stlBytes.buffer, stlBytes.byteOffset, stlBytes.byteLength);
    expect(view.getUint32(80, true)).toBe(plate.triangleCount);

    const objText = new TextDecoder().decode(new ObjExporter().export(plate, { objectName: 'Build Plate' }));
    const lines = objText.trim().split('\n');
    expect(lines[0]).toBe('o build-plate');
    expect(lines.filter((l) => l.startsWith('v '))).toHaveLength(4 * 8);
    expect(lines.filter((l) => l.startsWith('vn '))).toHaveLength(plate.triangleCount);
    expect(lines.filter((l) => l.startsWith('f '))).toHaveLength(plate.triangleCount);
  });

  it('rejects empty entries, duplicate ids, non-manifold entries, negative gapMm, and maxPerRow < 1', () => {
    const validMesh = makeBoxMesh(new Vec3(0, 0, 0), new Vec3(2, 2, 2));
    expect(() => arrangeBuildPlateMesh([])).toThrow(/empty/i);
    expect(() =>
      computeBuildPlateOffsets([{ id: 'dup', bounds: validMesh.bounds }, { id: 'dup', bounds: validMesh.bounds }]),
    ).toThrow(/duplicate/i);
    expect(() =>
      arrangeBuildPlateMesh([{ fileName: 'bad_d20', objectName: 'bad', mesh: validMesh, validation: INVALID_REPORT }]),
    ).toThrow(/non-manifold.*bad_d20.*NotManifold/i);
    expect(() => arrangeBuildPlateMesh([{ fileName: 'd6', objectName: 'd6', mesh: validMesh }], { gapMm: -0.5 })).toThrow(/gapMm/i);
    expect(() => arrangeBuildPlateMesh([{ fileName: 'd6', objectName: 'd6', mesh: validMesh }], { gapMm: Number.NaN })).toThrow(/gapMm/i);
    expect(() => arrangeBuildPlateMesh([{ fileName: 'd6', objectName: 'd6', mesh: validMesh }], { maxPerRow: 0 })).toThrow(/maxPerRow/i);
    expect(() => arrangeBuildPlateMesh([{ fileName: 'd6', objectName: 'd6', mesh: validMesh }], { maxPerRow: 1.5 })).toThrow(/maxPerRow/i);

    const oobMesh: IndexedMesh = { ...validMesh, indices: new Uint32Array([0, 1, 99, ...validMesh.indices.slice(3)]) };
    expect(() => arrangeBuildPlateMesh([{ fileName: 'oob_d6', objectName: 'oob', mesh: oobMesh }])).toThrow(/out of bounds.*oob_d6/i);
  });
});
