import { buildDieMesh, loadManifold } from '../geometry';
import { defaultShapeRegistry, type ShapeRegistry } from '../shapes';
import { FontCache, createFetchFontLoader, fetchArrayBuffer } from './fontCache';
import type {
  BuildDieErrorResponse,
  BuildDieRequest,
  BuildDieSuccessResponse,
  WorkerResponse,
} from './protocol';

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<BuildDieRequest>) => void) | null;
  postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
}

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function buildErrorResponse(request: BuildDieRequest, message: string): BuildDieErrorResponse {
  return {
    kind: 'build-die-error',
    requestId: request.requestId,
    dieId: request.dieId,
    message,
  };
}

function toSuccessResponse(
  request: BuildDieRequest,
  result: ReturnType<typeof buildDieMesh>,
): BuildDieSuccessResponse {
  const { min, max } = result.mesh.bounds;
  return {
    kind: 'build-die-result',
    requestId: request.requestId,
    dieId: request.dieId,
    positions: result.mesh.positions,
    indices: result.mesh.indices,
    triangleCount: result.mesh.triangleCount,
    volumeMm3: result.mesh.volumeMm3,
    boundsMin: [min.x, min.y, min.z],
    boundsMax: [max.x, max.y, max.z],
    validation: result.validation,
  };
}

function collectTransferables(response: WorkerResponse): Transferable[] {
  if (response.kind !== 'build-die-result') {
    return [];
  }
  const transfer: Transferable[] = [];
  if (response.positions.buffer instanceof ArrayBuffer) {
    transfer.push(response.positions.buffer);
  }
  if (response.indices.buffer instanceof ArrayBuffer) {
    transfer.push(response.indices.buffer);
  }
  return transfer;
}

/** Executes a single BuildDieRequest using lazy WASM initialization and cached fonts. */
export async function handleBuildDieRequest(
  request: BuildDieRequest,
  fontCache: FontCache,
  fetchBuffer: (url: string) => Promise<ArrayBuffer> = fetchArrayBuffer,
  registry: ShapeRegistry = defaultShapeRegistry,
): Promise<WorkerResponse> {
  try {
    const loader = createFetchFontLoader(request.baseUrl, fetchBuffer);
    const [wasm, resolveFont] = await Promise.all([
      loadManifold(),
      fontCache.ensureFontsForDie(request.project, request.dieId, loader),
    ]);
    const built = buildDieMesh(wasm, request.project, request.dieId, resolveFont, request.options, registry);
    return toSuccessResponse(request, built);
  } catch (err: unknown) {
    return buildErrorResponse(request, toErrorMessage(err));
  }
}

/** Creates a stateful worker message handler that skips superseded preview builds. */
export function createWorkerRequestHandler(
  fontCache: FontCache = new FontCache(),
  fetchBuffer: (url: string) => Promise<ArrayBuffer> = fetchArrayBuffer,
  registry: ShapeRegistry = defaultShapeRegistry,
): (request: BuildDieRequest) => Promise<WorkerResponse> {
  const latestPreviewByDie = new Map<string, number>();

  return async (request: BuildDieRequest): Promise<WorkerResponse> => {
    const isPreview = request.options.quality === 'preview';
    if (isPreview) {
      latestPreviewByDie.set(request.dieId, request.requestId);
    }
    try {
      const loader = createFetchFontLoader(request.baseUrl, fetchBuffer);
      const [wasm, resolveFont] = await Promise.all([
        loadManifold(),
        fontCache.ensureFontsForDie(request.project, request.dieId, loader),
      ]);
      if (isPreview && latestPreviewByDie.get(request.dieId) !== request.requestId) {
        return buildErrorResponse(request, `Cancelled stale preview request #${request.requestId}`);
      }
      const built = buildDieMesh(wasm, request.project, request.dieId, resolveFont, request.options, registry);
      return toSuccessResponse(request, built);
    } catch (err: unknown) {
      return buildErrorResponse(request, toErrorMessage(err));
    }
  };
}

const isWorkerRuntime =
  'WorkerGlobalScope' in globalThis &&
  typeof (globalThis as { postMessage?: unknown }).postMessage === 'function';

if (isWorkerRuntime) {
  const workerSelf = globalThis as unknown as WorkerScopeLike;
  const handleRequest = createWorkerRequestHandler();

  workerSelf.onmessage = (event: MessageEvent<BuildDieRequest>): void => {
    const request = event.data;
    if (request.kind !== 'build-die') {
      return;
    }
    void handleRequest(request).then((response) => {
      workerSelf.postMessage(response, collectTransferables(response));
    });
  };
}
