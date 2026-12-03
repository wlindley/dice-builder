import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSingleDieProject } from '../project';
import {
  FontCache,
  WorkerGeometryClient,
  createWorkerRequestHandler,
  type BuildDieRequest,
  type WorkerLike,
  type WorkerResponse,
} from './index';

function loadRealFontBytes(fileName = 'OpenSans-Bold.ttf'): ArrayBuffer {
  const buf = readFileSync(new URL(`../../public/fonts/${fileName}`, import.meta.url));
  return new Uint8Array(buf).buffer;
}

class StubWorker implements WorkerLike {
  public onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  public onerror: ((event: ErrorEvent) => void) | null = null;
  public readonly posted: BuildDieRequest[] = [];
  public terminateCalls = 0;

  public postMessage(message: BuildDieRequest): void {
    this.posted.push(message);
  }

  public terminate(): void {
    this.terminateCalls++;
  }

  public emit(response: WorkerResponse): void {
    this.onmessage?.({ data: response } as MessageEvent<WorkerResponse>);
  }
}

describe('geometryWorker stateful handler & client edge cases', () => {
  it('skips building superseded preview requests inside createWorkerRequestHandler', async () => {
    const project = createSingleDieProject('d6-cube');
    let releaseFirst!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let fetchCount = 0;

    const handler = createWorkerRequestHandler(new FontCache(), async () => {
      fetchCount++;
      if (fetchCount === 1) {
        await gate;
      }
      return loadRealFontBytes();
    });

    const p1 = handler({
      kind: 'build-die',
      requestId: 1,
      project,
      dieId: 'd6-cube',
      options: { quality: 'preview' },
      baseUrl: '/',
    });
    const p2 = handler({
      kind: 'build-die',
      requestId: 2,
      project,
      dieId: 'd6-cube',
      options: { quality: 'preview' },
      baseUrl: '/',
    });
    releaseFirst();

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.kind).toBe('build-die-error');
    expect(r2.kind).toBe('build-die-result');
  });

  it('ignores stale/unknown worker responses and makes dispose idempotent', async () => {
    const worker = new StubWorker();
    const client = new WorkerGeometryClient({ createWorker: () => worker });
    const project = createSingleDieProject('d6-cube');

    const p1 = client.buildDie(project, 'd6-cube', { quality: 'preview' });
    const p2 = client.buildDie(project, 'd6-cube', { quality: 'preview' });
    await expect(p1).rejects.toThrow(/Cancelled stale preview/i);

    // Late response for cancelled request #1 is ignored safely.
    worker.emit({
      kind: 'build-die-error',
      requestId: worker.posted[0]!.requestId,
      dieId: 'd6-cube',
      message: 'late error',
    });

    worker.emit({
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
    const res = await p2;
    expect(res.dieId).toBe('d6-cube');

    client.dispose();
    client.dispose();
    expect(worker.terminateCalls).toBe(1);
  });
});
