import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSingleDieProject, updateFaceOverride } from '../project';
import {
  DirectGeometryClient,
  FontCache,
  RequestCancelledError,
  WorkerGeometryClient,
  handleBuildDieRequest,
  type BuildDieRequest,
  type WorkerLike,
  type WorkerResponse,
} from './index';

function loadRealFontBytes(fileName = 'OpenSans-Bold.ttf'): ArrayBuffer {
  const buf = readFileSync(new URL(`../../public/fonts/${fileName}`, import.meta.url));
  return new Uint8Array(buf).buffer;
}

class FakeWorker implements WorkerLike {
  public onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  public onerror: ((event: ErrorEvent) => void) | null = null;
  public readonly posted: BuildDieRequest[] = [];
  public terminated = false;

  public postMessage(message: BuildDieRequest): void {
    this.posted.push(message);
  }

  public terminate(): void {
    this.terminated = true;
  }

  public emitResponse(response: WorkerResponse): void {
    this.onmessage?.({ data: response } as MessageEvent<WorkerResponse>);
  }

  public emitError(message: string): void {
    this.onerror?.({ message } as ErrorEvent);
  }
}

describe('DirectGeometryClient', () => {
  it('builds a valid manifold die end-to-end and caches bundled fonts', async () => {
    const loads: string[] = [];
    const client = new DirectGeometryClient({
      loadBundledFont: async (fileName) => {
        loads.push(fileName);
        return loadRealFontBytes(fileName);
      },
    });
    const project = createSingleDieProject('d6-cube');

    const resultA = await client.buildDie(project, 'd6-cube', { quality: 'preview' });
    const resultB = await client.buildDie(project, 'd6-cube', { quality: 'preview' });

    expect(loads).toEqual(['OpenSans-Bold.ttf']);
    expect(resultA.dieId).toBe('d6-cube');
    expect(resultA.validation.isManifold).toBe(true);
    expect(resultA.mesh.volumeMm3).toBeLessThan(4096);
    expect(resultA.mesh.volumeMm3).toBeGreaterThan(3900);
    expect(resultA.spec.faces[0]!.frame.toWorld(resultA.spec.faces[0]!.boundary2D[0]!).z).toBeCloseTo(8, 3);
    expect(resultB.validation.isManifold).toBe(true);

    client.dispose();
    await expect(client.buildDie(project, 'd6-cube', { quality: 'preview' })).rejects.toThrow(/disposed/i);
  });

  it('cancels stale overlapping preview requests for the same die without cancelling exports', async () => {
    const client = new DirectGeometryClient({
      loadBundledFont: async (fileName) => loadRealFontBytes(fileName),
    });
    const project = createSingleDieProject('d6-cube');

    const p1 = client.buildDie(project, 'd6-cube', { quality: 'preview' });
    const p2 = client.buildDie(project, 'd6-cube', { quality: 'preview' });
    const exportPromise = client.buildDie(project, 'd6-cube', { quality: 'export' });

    await expect(p1).rejects.toBeInstanceOf(RequestCancelledError);
    const [r2, exp] = await Promise.all([p2, exportPromise]);
    expect(r2.validation.isManifold).toBe(true);
    expect(exp.validation.isManifold).toBe(true);
  });
});

describe('WorkerGeometryClient & worker request handler', () => {
  it('handles worker requests with baseUrl normalization and errors', async () => {
    const fontCache = new FontCache();
    const project = createSingleDieProject('d6-cube');
    const fetchedUrls: string[] = [];

    const response = await handleBuildDieRequest(
      { kind: 'build-die', requestId: 7, project, dieId: 'd6-cube', options: { quality: 'preview' }, baseUrl: '/dice-builder' },
      fontCache,
      async (url) => {
        fetchedUrls.push(url);
        return loadRealFontBytes('OpenSans-Bold.ttf');
      },
    );

    expect(fetchedUrls).toEqual(['/dice-builder/fonts/OpenSans-Bold.ttf']);
    expect(response.kind).toBe('build-die-result');
    if (response.kind === 'build-die-result') {
      expect(response.requestId).toBe(7);
      expect(response.validation.isManifold).toBe(true);
      expect(response.triangleCount).toBeGreaterThan(0);
    }

    const errRes = await handleBuildDieRequest(
      { kind: 'build-die', requestId: 8, project, dieId: 'missing-die', options: { quality: 'preview' }, baseUrl: '/' },
      fontCache,
      async () => loadRealFontBytes(),
    );
    expect(errRes.kind).toBe('build-die-error');
  });

  it('reconstructs DieBuildResult with rich spec, cancels stale previews, and disposes cleanly', async () => {
    const worker = new FakeWorker();
    const client = new WorkerGeometryClient({ baseUrl: '/dice-builder', createWorker: () => worker });
    const project = updateFaceOverride(createSingleDieProject('d6-cube'), 'd6-cube', 0, {
      content: { kind: 'blank' },
    });

    const p1 = client.buildDie(project, 'd6-cube', { quality: 'preview' });
    const p2 = client.buildDie(project, 'd6-cube', { quality: 'preview' });
    await expect(p1).rejects.toBeInstanceOf(RequestCancelledError);

    expect(worker.posted).toHaveLength(2);
    expect(worker.posted[1]!.baseUrl).toBe('/dice-builder/');

    worker.emitResponse({
      kind: 'build-die-result',
      requestId: worker.posted[1]!.requestId,
      dieId: 'd6-cube',
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint32Array([0, 1, 2]),
      triangleCount: 1,
      volumeMm3: 4096,
      boundsMin: [-8, -8, -8],
      boundsMax: [8, 8, 8],
      validation: { isManifold: true, statusCode: 0, triangleCount: 1, volumeMm3: 4096, errors: [] },
    });

    const result = await p2;
    expect(result.mesh.bounds.size.x).toBe(16);
    expect(result.mesh.bounds.center.y).toBe(0);
    expect(result.spec.faces).toHaveLength(6);
    expect(result.spec.faces[0]!.frame.toWorld(result.spec.faces[0]!.boundary2D[0]!).z).toBeCloseTo(8, 3);

    const pErr = client.buildDie(project, 'd6-cube', { quality: 'export' });
    worker.emitResponse({
      kind: 'build-die-error',
      requestId: worker.posted[2]!.requestId,
      dieId: 'd6-cube',
      message: 'WASM failed',
    });
    await expect(pErr).rejects.toThrow('WASM failed');

    const pWorkerCrash = client.buildDie(project, 'd6-cube', { quality: 'export' });
    worker.emitError('Worker crashed');
    await expect(pWorkerCrash).rejects.toThrow('Worker crashed');

    const pDispose = client.buildDie(project, 'd6-cube', { quality: 'export' });
    client.dispose();
    expect(worker.terminated).toBe(true);
    await expect(pDispose).rejects.toThrow(/disposed/i);
  });
});
