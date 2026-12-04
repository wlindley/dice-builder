import type { FontResolver } from '../../geometry';
import type { DiceProject } from '../../project';
import {
  type BundledFontLoader,
  createFetchFontLoader,
  fetchArrayBuffer,
  FontCache,
} from '../../worker';

export interface PreviewFontLoaderOptions {
  readonly fontCache?: FontCache;
  readonly loadBundledFont?: BundledFontLoader;
  readonly baseUrl?: string;
}

/** Shared browser font cache reused across FaceContactSheet renders. */
export const sharedPreviewFontCache = new FontCache();

/** Creates a base-URL-aware browser font loader backed by fetchArrayBuffer. */
export function createPreviewBundledFontLoader(
  baseUrl: string = import.meta.env.BASE_URL ?? '/',
  fetchBuffer: (url: string) => Promise<ArrayBuffer> = fetchArrayBuffer,
): BundledFontLoader {
  return createFetchFontLoader(baseUrl, fetchBuffer);
}

/**
 * Preloads and caches every bundled and base64-embedded font used by `dieId`,
 * returning a synchronous FontResolver for 2D glyph contour extraction.
 */
export function loadPreviewFontsForDie(
  project: DiceProject,
  dieId: string,
  options: PreviewFontLoaderOptions = {},
): Promise<FontResolver> {
  const cache = options.fontCache ?? sharedPreviewFontCache;
  const loader = options.loadBundledFont ?? createPreviewBundledFontLoader(options.baseUrl);
  return cache.ensureFontsForDie(project, dieId, loader);
}
