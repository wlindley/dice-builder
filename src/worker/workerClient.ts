import type { DieBuildOptions, DieBuildResult } from '../geometry';
import { BoundingBox3D, Vec3 } from '../math';
import { resolveDieConfig, type DiceProject } from '../project';
import { defaultShapeRegistry, type PolyhedronSpec, type ShapeRegistry } from '../shapes';
import { readDefaultBaseUrl } from './directClient';
import {
  RequestCancelledError,
  normalizeBaseUrl,
  type BuildDieRequest,
  type BuildDieSuccessResponse,
  type GeometryClient,
  type WorkerResponse,
} from './protocol';

export { DirectGeometryClient, type DirectClientOptions } from './directClient';

/** Minimal Web Worker structural contract allowing deterministic boundary testing. */
export interface WorkerLike {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: BuildDieRequest): void;
  terminate(): void;
}

export interface WorkerClientOptions {
  readonly baseUrl?: string;
  readonly registry?: ShapeRegistry;
  readonly createWorker?: () => WorkerLike;
}

interface PendingBuild {
  readonly project: DiceProject;
  readonly dieId: string;
  readonly resolve: (result: DieBuildResult) => void;
  readonly reject: (reason: Error) => void;
}

function buildSpecLocally(project: DiceProject, dieId: string, registry: ShapeRegistry): PolyhedronSpec {
  const resolved = resolveDieConfig(project, dieId, registry);
  return registry
    .byId(resolved.shapeId)
    .build(resolved.effectiveSizeMm, resolved.shapeParams, resolved.layoutPresetId);
}

function reconstructBuildResult(
  response: BuildDieSuccessResponse,
  project: DiceProject,
  registry: ShapeRegistry,
): DieBuildResult {
  const spec = buildSpecLocally(project, response.dieId, registry);
  const bounds = new BoundingBox3D(
    new Vec3(response.boundsMin[0], response.boundsMin[1], response.boundsMin[2]),
    new Vec3(response.boundsMax[0], response.boundsMax[1], response.boundsMax[2]),
  );
  return {
    dieId: response.dieId,
    mesh: {
      positions: response.positions,
      indices: response.indices,
      triangleCount: response.triangleCount,
      volumeMm3: response.volumeMm3,
      bounds,
    },
    spec,
    validation: response.validation,
  };
}

function defaultWorkerFactory(): WorkerLike {
  return new Worker(new URL('./geometryWorker.ts', import.meta.url), { type: 'module' });
}

/** GeometryClient executing mesh builds off the main thread via a dedicated Web Worker. */
export class WorkerGeometryClient implements GeometryClient {
  private readonly baseUrl: string;
  private readonly registry: ShapeRegistry;
  private readonly worker: WorkerLike;
  private readonly pending = new Map<number, PendingBuild>();
  private readonly latestPreviewByDie = new Map<string, number>();
  private nextRequestId = 1;
  private disposed = false;

  public constructor(options: WorkerClientOptions = {}) {
    this.baseUrl = options.baseUrl !== undefined ? normalizeBaseUrl(options.baseUrl) : readDefaultBaseUrl();
    this.registry = options.registry ?? defaultShapeRegistry;
    this.worker = (options.createWorker ?? defaultWorkerFactory)();
    this.worker.onmessage = (event) => this.handleMessage(event.data);
    this.worker.onerror = (event) => this.rejectAllPending(new Error(event.message || 'Geometry worker failed'));
  }

  public buildDie(project: DiceProject, dieId: string, options: DieBuildOptions): Promise<DieBuildResult> {
    if (this.disposed) {
      return Promise.reject(new Error('WorkerGeometryClient has been disposed'));
    }
    const requestId = this.nextRequestId++;
    if (options.quality === 'preview') {
      this.cancelPreviousPreview(dieId);
      this.latestPreviewByDie.set(dieId, requestId);
    }
    return new Promise<DieBuildResult>((resolve, reject) => {
      this.pending.set(requestId, { project, dieId, resolve, reject });
      this.worker.postMessage({ kind: 'build-die', requestId, project, dieId, options, baseUrl: this.baseUrl });
    });
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.rejectAllPending(new Error('WorkerGeometryClient disposed'));
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.terminate();
  }

  private cancelPreviousPreview(dieId: string): void {
    const prevId = this.latestPreviewByDie.get(dieId);
    if (prevId === undefined) {
      return;
    }
    const prev = this.pending.get(prevId);
    if (prev) {
      this.pending.delete(prevId);
      prev.reject(new RequestCancelledError(dieId, prevId));
    }
  }

  private handleMessage(response: WorkerResponse): void {
    const entry = this.pending.get(response.requestId);
    if (!entry) {
      return;
    }
    this.pending.delete(response.requestId);
    if (this.latestPreviewByDie.get(entry.dieId) === response.requestId) {
      this.latestPreviewByDie.delete(entry.dieId);
    }
    if (response.kind === 'build-die-error') {
      entry.reject(new Error(response.message));
      return;
    }
    try {
      entry.resolve(reconstructBuildResult(response, entry.project, this.registry));
    } catch (err: unknown) {
      entry.reject(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private rejectAllPending(error: Error): void {
    for (const entry of this.pending.values()) {
      entry.reject(error);
    }
    this.pending.clear();
    this.latestPreviewByDie.clear();
  }
}
