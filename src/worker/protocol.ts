import type { DieBuildOptions, DieBuildResult, MeshValidationReport } from '../geometry';
import type { DiceProject } from '../project';

/** Request message posted from the main thread to the geometry Web Worker. */
export interface BuildDieRequest {
  readonly kind: 'build-die';
  readonly requestId: number;
  readonly project: DiceProject;
  readonly dieId: string;
  readonly options: DieBuildOptions;
  readonly baseUrl: string;
}

/** Successful mesh build payload returned from the Web Worker with transferable buffers. */
export interface BuildDieSuccessResponse {
  readonly kind: 'build-die-result';
  readonly requestId: number;
  readonly dieId: string;
  readonly positions: Float32Array;
  readonly indices: Uint32Array;
  readonly triangleCount: number;
  readonly volumeMm3: number;
  readonly boundsMin: readonly [number, number, number];
  readonly boundsMax: readonly [number, number, number];
  readonly validation: MeshValidationReport;
}

/** Error payload returned when a worker die build fails. */
export interface BuildDieErrorResponse {
  readonly kind: 'build-die-error';
  readonly requestId: number;
  readonly dieId: string;
  readonly message: string;
}

/** Union of all response messages emitted by the geometry Web Worker. */
export type WorkerResponse = BuildDieSuccessResponse | BuildDieErrorResponse;

/** Asynchronous font-loading dependency returning raw font bytes for a bundled filename. */
export type BundledFontLoader = (fileName: string) => Promise<ArrayBuffer>;

/** Asynchronous geometry build service abstraction (worker-backed or direct in-process). */
export interface GeometryClient {
  buildDie(project: DiceProject, dieId: string, options: DieBuildOptions): Promise<DieBuildResult>;
  dispose(): void;
}

/** Error raised when an in-flight preview request is superseded by a newer preview request. */
export class RequestCancelledError extends Error {
  public readonly dieId: string;
  public readonly requestId: number;

  public constructor(dieId: string, requestId: number) {
    super(`Cancelled stale preview request #${requestId} for die "${dieId}"`);
    this.name = 'RequestCancelledError';
    this.dieId = dieId;
    this.requestId = requestId;
  }
}

/** Normalizes a deployment base URL (e.g. '/' or '/dice-builder') to end with '/'. */
export function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  if (trimmed === '') {
    return '/';
  }
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}
