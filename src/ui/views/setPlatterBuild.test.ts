import { describe, expect, it } from 'vitest';
import type { DieBuildOptions, DieBuildResult } from '../../geometry';
import { BoundingBox3D, Vec3 } from '../../math';
import { createSingleDieProject, type DiceProject } from '../../project';
import { D6CubeShape } from '../../shapes';
import type { GeometryClient } from '../../worker';
import { runSequentialPlatterBuild } from './setPlatterBuild';
import type { PlatterDieEntry } from './setPlatterRuntime';

function makeFakeResult(dieId: string, volumeMm3: number): DieBuildResult {
  const spec = new D6CubeShape().build(16);
  return {
    dieId,
    spec,
    mesh: {
      positions: new Float32Array([-1, -1, 0, 1, -1, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3,
      bounds: new BoundingBox3D(new Vec3(-1, -1, 0), new Vec3(1, 1, 1)),
    },
    validation: { isManifold: true, statusCode: 0, triangleCount: 1, volumeMm3, errors: [] },
  };
}

describe('runSequentialPlatterBuild', () => {
  it('builds both master and blank meshes for each die when previewMode is xray', async () => {
    const base = createSingleDieProject('d6-cube');
    const project: DiceProject = {
      ...base,
      defaults: {
        ...base.defaults,
        finSupports: { ...base.defaults.finSupports, enabled: true },
      },
    };
    const calls: Array<{ dieId: string; options: DieBuildOptions }> = [];
    const client: GeometryClient = {
      async buildDie(_p, dieId, options) {
        calls.push({ dieId, options });
        return makeFakeResult(dieId, options.mode === 'blank' ? 500 : 800);
      },
      dispose() {},
    };
    const synced: PlatterDieEntry[][] = [];
    let completedTotal = 0;

    await runSequentialPlatterBuild({
      project,
      geometryClient: client,
      runtime: {
        syncPlatter(ordered) {
          synced.push([...ordered]);
        },
      },
      previewMode: 'xray',
      showPrintPose: true,
      shouldReframe: true,
      getActiveDieId: () => project.dice[0]!.id,
      isCancelled: () => false,
      onStep: () => {},
      onComplete: (n) => { completedTotal = n; },
      onError: (msg) => { throw new Error(msg); },
    });

    expect(completedTotal).toBe(1);
    expect(calls.map((c) => c.options)).toEqual([
      { quality: 'preview', mode: 'master', orientation: 'print', includeFinSupports: true },
      { quality: 'preview', mode: 'blank', orientation: 'print', includeFinSupports: false },
    ]);
    const entry = synced[0]?.[0];
    expect(entry?.isXray).toBe(true);
    expect(entry?.result.mesh.volumeMm3).toBe(800);
    expect(entry?.blankResult?.mesh.volumeMm3).toBe(500);
    expect(entry?.useCavityShading).toBe(false);
    expect(entry?.showPrintPose).toBe(true);
  });

  it('builds only master or blank mesh in non-xray modes with cavity shading in canonical master', async () => {
    const project = createSingleDieProject('d6-cube');
    const calls: DieBuildOptions[] = [];
    const client: GeometryClient = {
      async buildDie(_p, dieId, options) {
        calls.push(options);
        return makeFakeResult(dieId, 800);
      },
      dispose() {},
    };
    const synced: PlatterDieEntry[][] = [];

    await runSequentialPlatterBuild({
      project,
      geometryClient: client,
      runtime: { syncPlatter(ordered) { synced.push([...ordered]); } },
      previewMode: 'master',
      showPrintPose: false,
      shouldReframe: false,
      getActiveDieId: () => project.dice[0]!.id,
      isCancelled: () => false,
      onStep: () => {},
      onComplete: () => {},
      onError: (msg) => { throw new Error(msg); },
    });

    expect(calls).toEqual([
      { quality: 'preview', mode: 'master', orientation: 'canonical', includeFinSupports: false },
    ]);
    expect(synced[0]?.[0]?.isXray).toBe(false);
    expect(synced[0]?.[0]?.blankResult).toBeNull();
    expect(synced[0]?.[0]?.useCavityShading).toBe(true);
  });
});
