import { describe, expect, it } from 'vitest';
import type { DieBuildOptions, DieBuildResult } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import { type DiceProject, createSingleDieProject, updateProjectDefaults } from '../project';
import type { GeometryClient } from '../worker';
import { runPreviewBuildJob } from './useWorkspaceEffects';

function makeFakeResult(dieId: string, volumeMm3: number): DieBuildResult {
  return {
    dieId,
    mesh: {
      positions: new Float32Array(0),
      indices: new Uint32Array(0),
      triangleCount: 0,
      volumeMm3,
      bounds: new BoundingBox3D(new Vec3(0, 0, 0), new Vec3(1, 1, 1)),
    },
    spec: {} as DieBuildResult['spec'],
    validation: { isManifold: true, statusCode: 0, triangleCount: 0, volumeMm3, errors: [] },
  };
}

interface RecordedCall {
  readonly dieId: string;
  readonly options: DieBuildOptions;
}

function createFakeGeometryClient(log: RecordedCall[]): GeometryClient {
  return {
    async buildDie(_project: DiceProject, dieId: string, options: DieBuildOptions) {
      log.push({ dieId, options });
      return makeFakeResult(dieId, options.mode === 'blank' ? 500 : 1000);
    },
    dispose() {},
  };
}

describe('runPreviewBuildJob', () => {
  it('builds single master result with null blank in master mode', async () => {
    const project = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      finSupports: { enabled: true },
    });
    const calls: RecordedCall[] = [];
    const output = await runPreviewBuildJob(createFakeGeometryClient(calls), {
      project,
      dieId: 'd6-cube',
      previewMode: 'master',
      showPrintPose: false,
    });

    expect(calls).toEqual([
      {
        dieId: 'd6-cube',
        options: { quality: 'preview', mode: 'master', orientation: 'canonical', includeFinSupports: true },
      },
    ]);
    expect(output.master.mesh.volumeMm3).toBe(1000);
    expect(output.blank).toBeNull();
  });

  it('builds single blank result as master slot with null blank in blank mode', async () => {
    const project = createSingleDieProject('d6-cube');
    const calls: RecordedCall[] = [];
    const output = await runPreviewBuildJob(createFakeGeometryClient(calls), {
      project,
      dieId: 'd6-cube',
      previewMode: 'blank',
      showPrintPose: true,
    });

    expect(calls).toEqual([
      {
        dieId: 'd6-cube',
        options: { quality: 'preview', mode: 'blank', orientation: 'print', includeFinSupports: false },
      },
    ]);
    expect(output.master.mesh.volumeMm3).toBe(500);
    expect(output.blank).toBeNull();
  });

  it('builds master (with fin supports) and blank (without fin supports) sequentially in xray mode', async () => {
    const project = updateProjectDefaults(createSingleDieProject('d20-icosa'), {
      finSupports: { enabled: true },
    });
    const calls: RecordedCall[] = [];
    const output = await runPreviewBuildJob(createFakeGeometryClient(calls), {
      project,
      dieId: 'd20-icosa',
      previewMode: 'xray',
      showPrintPose: true,
    });

    expect(calls).toEqual([
      {
        dieId: 'd20-icosa',
        options: { quality: 'preview', mode: 'master', orientation: 'print', includeFinSupports: true },
      },
      {
        dieId: 'd20-icosa',
        options: { quality: 'preview', mode: 'blank', orientation: 'print', includeFinSupports: false },
      },
    ]);
    expect(output.master.mesh.volumeMm3).toBe(1000);
    expect(output.blank?.mesh.volumeMm3).toBe(500);
  });
});
