import { buildDieMesh, loadManifold, type DieBuildOptions, type DieBuildResult } from '../geometry';
import type { DiceProject } from '../project';
import { defaultShapeRegistry, type ShapeRegistry } from '../shapes';
import { FontCache, createFetchFontLoader } from './fontCache';
import {
  RequestCancelledError,
  normalizeBaseUrl,
  type BundledFontLoader,
  type GeometryClient,
} from './protocol';

export interface DirectClientOptions {
  readonly baseUrl?: string;
  readonly loadBundledFont?: BundledFontLoader;
  readonly registry?: ShapeRegistry;
}

export function readDefaultBaseUrl(): string {
  const meta = import.meta as { readonly env?: { readonly BASE_URL?: string } };
  return normalizeBaseUrl(meta.env?.BASE_URL ?? '/');
}

/** In-process GeometryClient for Vitest integration tests and environments without Web Workers. */
export class DirectGeometryClient implements GeometryClient {
  private readonly fontCache = new FontCache();
  private readonly loadBundledFont: BundledFontLoader;
  private readonly registry: ShapeRegistry;
  private readonly latestPreviewByDie = new Map<string, number>();
  private nextRequestId = 1;
  private disposed = false;

  public constructor(options: DirectClientOptions = {}) {
    const baseUrl = options.baseUrl !== undefined ? normalizeBaseUrl(options.baseUrl) : readDefaultBaseUrl();
    this.loadBundledFont = options.loadBundledFont ?? createFetchFontLoader(baseUrl);
    this.registry = options.registry ?? defaultShapeRegistry;
  }

  public async buildDie(project: DiceProject, dieId: string, options: DieBuildOptions): Promise<DieBuildResult> {
    if (this.disposed) {
      throw new Error('DirectGeometryClient has been disposed');
    }
    const requestId = this.nextRequestId++;
    const isPreview = options.quality === 'preview';
    if (isPreview) {
      this.latestPreviewByDie.set(dieId, requestId);
    }
    const [wasm, resolveFont] = await Promise.all([
      loadManifold(),
      this.fontCache.ensureFontsForDie(project, dieId, this.loadBundledFont),
    ]);
    if (this.disposed) {
      throw new Error('DirectGeometryClient disposed');
    }
    if (isPreview && this.latestPreviewByDie.get(dieId) !== requestId) {
      throw new RequestCancelledError(dieId, requestId);
    }
    return buildDieMesh(wasm, project, dieId, resolveFont, options, this.registry);
  }

  public dispose(): void {
    this.disposed = true;
    this.fontCache.clear();
    this.latestPreviewByDie.clear();
  }
}
