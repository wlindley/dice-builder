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
      project,
      activeDieId: 'd6-cube',
      format: 'stl',
      scope: 'active-die',
      orientation: 'print',
      quality: 'export',
      geometryClient: client,
    });

    expect(out.fileName).toBe('d6-cube.stl');
    expect(out.mimeType).toBe('model/stl');
    expect(out.bytes.byteLength).toBeGreaterThan(84);
    expect(client.calls).toEqual([
      { dieId: 'd6-cube', options: { quality: 'export', orientation: 'print' } },
    ]);
  });

  it('exports a full set as a ZIP archive and disambiguates duplicate die labels', async () => {
    const base = createStandardSetProject('My Dice Set');
    const project = addDieToProject(
      base,
      createDieConfig('d6-cube', undefined, 'd6-cube-2'),
    );
    const client = new FakeGeometryClient();
    const steps: number[] = [];
    const out = await exportProjectMesh({
      project,
      activeDieId: 'd20-icosa',
      format: 'obj',
      scope: 'full-set',
      orientation: 'canonical',
      quality: 'preview',
      geometryClient: client,
      onProgress: (completed) => steps.push(completed),
    });

    expect(out.fileName).toBe('my-dice-set.zip');
    expect(out.mimeType).toBe('application/zip');
    expect(out.bytes.byteLength).toBeGreaterThan(100);
    expect(steps).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(client.calls).toHaveLength(8);
  });

  it('rejects non-manifold meshes with validation errors', async () => {
    const project = createSingleDieProject('d6-cube');
    const client = new FakeGeometryClient('d6-cube');
    await expect(
      exportProjectMesh({
        project,
        activeDieId: 'd6-cube',
        format: 'stl',
        scope: 'active-die',
        orientation: 'canonical',
        quality: 'export',
        geometryClient: client,
      }),
    ).rejects.toThrow(/non-manifold/i);
  });

  it('rejects missing active die id', async () => {
    const project = createSingleDieProject('d6-cube');
    const client = new FakeGeometryClient();
    await expect(
      exportProjectMesh({
        project,
        activeDieId: 'missing-die',
        format: 'stl',
        scope: 'active-die',
        orientation: 'canonical',
        quality: 'export',
        geometryClient: client,
      }),
    ).rejects.toThrow(/not found/i);
  });
});
