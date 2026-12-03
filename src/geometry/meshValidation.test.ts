import { describe, expect, it } from 'vitest';
import { BoundingBox3D, Vec3 } from '../math';
import { loadManifold } from './manifoldLoader';
import { extractIndexedMesh, validateManifold } from './meshValidation';

describe('extractIndexedMesh and validateManifold', () => {
  it('extracts positions, indices, volume, and bounds including manifolds with extra properties', async () => {
    const wasm = await loadManifold();
    const rawCube = wasm.Manifold.cube([4, 4, 4], true);
    const withNormals = rawCube.calculateNormals(0);
    try {
      const mesh = extractIndexedMesh(withNormals);
      expect(mesh.triangleCount).toBe(12);
      expect(mesh.positions.length).toBe(withNormals.getMesh().numVert * 3);
      expect(mesh.indices.length).toBe(36);
      expect(mesh.volumeMm3).toBeCloseTo(64, 4);
      expect(mesh.bounds.min.equals(new Vec3(-2, -2, -2), 1e-5)).toBe(true);
      expect(mesh.bounds.max.equals(new Vec3(2, 2, 2), 1e-5)).toBe(true);
      expect(validateManifold(withNormals, mesh).isManifold).toBe(true);
    } finally {
      rawCube.delete();
      withNormals.delete();
    }
  });

  it('detects empty manifolds, invalid positions, out-of-bounds indices, and degenerate triangles', async () => {
    const wasm = await loadManifold();
    const cube = wasm.Manifold.cube([4, 4, 4], true);
    const displaced = cube.translate([20, 0, 0]);
    const empty = cube.intersect(displaced);
    const bounds = new BoundingBox3D(new Vec3(-2, -2, -2), new Vec3(2, 2, 2));

    try {
      const emptyMesh = extractIndexedMesh(empty);
      const emptyReport = validateManifold(empty, emptyMesh);
      expect(emptyReport.isManifold).toBe(false);
      expect(emptyReport.errors.some((e) => /empty/i.test(e))).toBe(true);
      expect(emptyReport.errors.some((e) => /zero triangles/i.test(e))).toBe(true);

      const nanReport = validateManifold(cube, {
        positions: new Float32Array([Number.NaN, 0, 0, 1, 0, 0, 0, 1, 0]),
        indices: new Uint32Array([0, 1, 2]),
        triangleCount: 1,
        volumeMm3: 64,
        bounds,
      });
      expect(nanReport.isManifold).toBe(false);
      expect(nanReport.errors.some((e) => /non-finite/i.test(e))).toBe(true);

      const degenReport = validateManifold(cube, {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 2, 0, 0]),
        indices: new Uint32Array([0, 1, 2]),
        triangleCount: 1,
        volumeMm3: 64,
        bounds,
      });
      expect(degenReport.isManifold).toBe(false);
      expect(degenReport.errors.some((e) => /degenerate/i.test(e))).toBe(true);

      const dupIdxReport = validateManifold(cube, {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        indices: new Uint32Array([0, 0, 2]),
        triangleCount: 1,
        volumeMm3: 64,
        bounds,
      });
      expect(dupIdxReport.isManifold).toBe(false);

      const oobReport = validateManifold(cube, {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
        indices: new Uint32Array([0, 1, 9]),
        triangleCount: 1,
        volumeMm3: 0,
        bounds,
      });
      expect(oobReport.isManifold).toBe(false);
      expect(oobReport.errors.some((e) => /volume/i.test(e))).toBe(true);
      expect(oobReport.errors.some((e) => /out-of-bounds|degenerate/i.test(e))).toBe(true);
    } finally {
      cube.delete();
      displaced.delete();
      empty.delete();
    }
  });
});
