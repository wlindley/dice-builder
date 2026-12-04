import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { DieBuildOptions, DieBuildResult } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import {
  addDieToProject,
  createDieConfig,
  createSingleDieProject,
  createStandardSetProject,
  type DiceProject,
} from '../project';
import { defaultShapeRegistry } from '../shapes';
import type { GeometryClient } from '../worker';
import { exportProjectMesh } from './exportRunner';

class FakeGeometryClient implements GeometryClient {
  public readonly calls: Array<{ dieId: string; options: DieBuildOptions }> = [];
  private readonly nonManifoldDieId: string | null;

  public constructor(nonManifoldDieId: string | null = null) {
    this.nonManifoldDieId = nonManifoldDieId;
  }

  public async buildDie(
    _project: DiceProject,
    dieId: string,
    options: DieBuildOptions,
  ): Promise<DieBuildResult> {
    this.calls.push({ dieId, options });
    const shapeId = dieId.startsWith('d6') ? 'd6-cube' : 'd20-icosa';
    const spec = defaultShapeRegistry.byId(shapeId).build(16);
    const isManifold = dieId !== this.nonManifoldDieId;
    return {
      dieId,
      spec,
      mesh: {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
        indices: new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]),
        triangleCount: 4,
        volumeMm3: 1 / 6,
        bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(1, 1, 1)),
      },
      validation: {
        isManifold,
        statusCode: isManifold ? 0 : 1,
        triangleCount: 4,
        volumeMm3: 1 / 6,
        errors: isManifold ? [] : ['Self-intersection detected'],
      },
    };
  }

  public dispose(): void {}
}

describe('exportProjectMesh', () => {
  it('exports a single active die as binary STL with clean filename', async () => {
    const project = createSingleDieProject('d6-cube', 'Test Cube');
    const client = new FakeGeometryClient();
    const out = await exportProjectMesh({
      project, activeDieId: 'd6-cube', format: 'stl', scope: 'active',
      mode: 'master', orientation: 'print', quality: 'export', includeFinSupports: false,
      geometryClient: client,
    });
    expect(out.fileName).toBe('d6-cube.stl');
    expect(out.mimeType).toBe('model/stl');
    expect(out.bytes.byteLength).toBeGreaterThan(84);
    expect(client.calls).toEqual([
      { dieId: 'd6-cube', options: { quality: 'export', mode: 'master', orientation: 'print', includeFinSupports: false } },
    ]);
  });

  it('exports an active blank die with _blank suffix and blank build mode', async () => {
    const project = createSingleDieProject('d6-cube', 'Test Cube');
    const client = new FakeGeometryClient();
    const out = await exportProjectMesh({
      project, activeDieId: 'd6-cube', format: 'stl', scope: 'active',
      mode: 'blank', orientation: 'canonical', quality: 'export', includeFinSupports: false,
      geometryClient: client,
    });
    expect(out.fileName).toBe('d6-cube_blank.stl');
    expect(client.calls[0]?.options).toEqual({
      quality: 'export', mode: 'blank', orientation: 'canonical', includeFinSupports: false,
    });
  });

  it('forces print orientation and adds _supported suffix when includeFinSupports is true', async () => {
    const project = createSingleDieProject('d20-icosa');
    const client = new FakeGeometryClient();
    const out = await exportProjectMesh({
      project, activeDieId: 'd20-icosa', format: 'stl', scope: 'active',
      mode: 'master', orientation: 'canonical', quality: 'export', includeFinSupports: true,
      geometryClient: client,
    });
    expect(out.fileName).toBe('d20-icosahedron_supported.stl');
    expect(client.calls[0]?.options).toEqual({
      quality: 'export', mode: 'master', orientation: 'print', includeFinSupports: true,
    });
  });

  it('exports both master and blank entries per die in set-zip mode and disambiguates duplicates', async () => {
    const base = createStandardSetProject('My Dice Set');
    const project = addDieToProject(base, createDieConfig('d6-cube', undefined, 'd6-cube-2'));
    const client = new FakeGeometryClient();
    const steps: number[] = [];
    const out = await exportProjectMesh({
      project, activeDieId: 'd20-icosa', format: 'stl', scope: 'set-zip',
      mode: 'both', orientation: 'print', quality: 'preview', includeFinSupports: false,
      geometryClient: client, onProgress: (completed) => steps.push(completed),
    });

    expect(out.fileName).toBe('my-dice-set.zip');
    expect(out.mimeType).toBe('application/zip');
    expect(steps).toHaveLength(16);
    expect(client.calls).toHaveLength(16);
    const files = Object.keys(unzipSync(out.bytes));
    expect(files).toContain('my-dice-set_d6-cube.stl');
    expect(files).toContain('my-dice-set_d6-cube_blank.stl');
    expect(files).toContain('my-dice-set_d6-cube-2.stl');
    expect(files).toContain('my-dice-set_d6-cube_blank-2.stl');
  });

  it('exports a combined build-plate STL merging every die with requested plateGapMm', async () => {
    const project = createStandardSetProject('Resin Set');
    const client = new FakeGeometryClient();
    const out = await exportProjectMesh({
      project, activeDieId: 'd20-icosa', format: 'stl', scope: 'build-plate',
      mode: 'master', orientation: 'print', quality: 'export', includeFinSupports: false,
      plateGapMm: 6, geometryClient: client,
    });

    expect(out.fileName).toBe('resin-set_plate.stl');
    expect(out.mimeType).toBe('model/stl');
    // 7 dice * 4 triangles = 28 triangles -> 84-byte STL header + 28 * 50 bytes = 1484 bytes.
    expect(out.bytes.byteLength).toBe(84 + 7 * 4 * 50);
  });

  it('rejects mode "both" for single active die export', async () => {
    const project = createSingleDieProject('d6-cube');
    await expect(
      exportProjectMesh({
        project, activeDieId: 'd6-cube', format: 'stl', scope: 'active',
        mode: 'both', orientation: 'print', quality: 'export', includeFinSupports: false,
        geometryClient: new FakeGeometryClient(),
      }),
    ).rejects.toThrow(/both/i);
  });

  it('rejects non-manifold meshes with validation errors', async () => {
    const project = createSingleDieProject('d6-cube');
    await expect(
      exportProjectMesh({
        project, activeDieId: 'd6-cube', format: 'stl', scope: 'active',
        mode: 'master', orientation: 'canonical', quality: 'export', includeFinSupports: false,
        geometryClient: new FakeGeometryClient('d6-cube'),
      }),
    ).rejects.toThrow(/non-manifold/i);
  });

  it('rejects missing active die id', async () => {
    const project = createSingleDieProject('d6-cube');
    await expect(
      exportProjectMesh({
        project, activeDieId: 'missing-die', format: 'stl', scope: 'active',
        mode: 'master', orientation: 'canonical', quality: 'export', includeFinSupports: false,
        geometryClient: new FakeGeometryClient(),
      }),
    ).rejects.toThrow(/not found/i);
  });
});
