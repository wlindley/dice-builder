import type { FontResolver } from '../geometry';
import { resolveDieConfig, type DiceProject, type EmbeddedFontAsset, type FontRef } from '../project';
import { findBundledFont, ParsedFont } from '../vector';
import { normalizeBaseUrl, type BundledFontLoader } from './protocol';

interface CachedFontEntry {
  readonly font: ParsedFont;
  readonly signature?: string;
}

function fontCacheKey(ref: FontRef): string {
  return ref.kind === 'bundled' ? `bundled:${ref.id}` : `embedded:${ref.assetId}`;
}

function embeddedSignature(asset: EmbeddedFontAsset): string {
  return `${asset.sha256}:${asset.base64.length}:${asset.base64}`;
}

function collectDieFontRefs(project: DiceProject, dieId: string): readonly FontRef[] {
  const resolvedDie = resolveDieConfig(project, dieId);
  const die = project.dice.find((entry) => entry.id === dieId);
  if (!die) {
    throw new Error(`Unknown die id: "${dieId}"`);
  }

  const byKey = new Map<string, FontRef>();
  byKey.set(fontCacheKey(resolvedDie.fontRef), resolvedDie.fontRef);
  for (const override of Object.values(die.faces)) {
    if (override.fontRef) {
      byKey.set(fontCacheKey(override.fontRef), override.fontRef);
    }
  }
  return Array.from(byKey.values());
}

/** Decodes a standard base64 string (with optional whitespace) into a standalone ArrayBuffer. */
export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const normalized = base64.replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/** Fetches raw font bytes from a deployment-base-aware URL using an injectable fetch function. */
export async function fetchArrayBuffer(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch font (${response.status} ${response.statusText}) at "${url}"`);
  }
  return response.arrayBuffer();
}

/** Creates a BundledFontLoader fetching `${baseUrl}fonts/${fileName}`. */
export function createFetchFontLoader(
  baseUrl: string,
  fetchBuffer: (url: string) => Promise<ArrayBuffer> = fetchArrayBuffer,
): BundledFontLoader {
  const base = normalizeBaseUrl(baseUrl);
  return (fileName: string) => fetchBuffer(`${base}fonts/${fileName}`);
}

/** Caches ParsedFont instances by `bundled:<id>` or `embedded:<assetId>` key. */
export class FontCache {
  private readonly fonts = new Map<string, CachedFontEntry>();
  private readonly inflightBundled = new Map<string, Promise<ParsedFont>>();

  public get size(): number {
    return this.fonts.size;
  }

  public has(key: string): boolean {
    return this.fonts.has(key);
  }

  public clear(): void {
    this.fonts.clear();
    this.inflightBundled.clear();
  }

  /** Preloads and caches every bundled/embedded font required by a die, returning a sync FontResolver. */
  public async ensureFontsForDie(
    project: DiceProject,
    dieId: string,
    loadBundledFont: BundledFontLoader,
  ): Promise<FontResolver> {
    const refs = collectDieFontRefs(project, dieId);
    const resolvedForDie = new Map<string, ParsedFont>();

    await Promise.all(
      refs.map(async (ref) => {
        const font = await this.resolveFontRef(ref, project, loadBundledFont);
        resolvedForDie.set(fontCacheKey(ref), font);
      }),
    );

    return (ref: FontRef): ParsedFont => {
      const key = fontCacheKey(ref);
      const found = resolvedForDie.get(key) ?? this.fonts.get(key)?.font;
      if (!found) {
        throw new Error(`Font "${key}" was not preloaded for die "${dieId}"`);
      }
      return found;
    };
  }

  private async resolveFontRef(
    ref: FontRef,
    project: DiceProject,
    loadBundledFont: BundledFontLoader,
  ): Promise<ParsedFont> {
    if (ref.kind === 'embedded') {
      return this.loadEmbeddedFont(ref.assetId, project);
    }
    return this.loadBundledFontCached(ref.id, loadBundledFont);
  }

  private loadEmbeddedFont(assetId: string, project: DiceProject): ParsedFont {
    const asset = project.assets.fonts[assetId];
    if (!asset) {
      throw new Error(`Missing embedded font asset "${assetId}" in project assets`);
    }
    const key = `embedded:${assetId}`;
    const signature = embeddedSignature(asset);
    const cached = this.fonts.get(key);
    if (cached && cached.signature === signature) {
      return cached.font;
    }
    const font = ParsedFont.fromArrayBuffer(base64ToArrayBuffer(asset.base64));
    this.fonts.set(key, { font, signature });
    return font;
  }

  private loadBundledFontCached(id: string, loadBundledFont: BundledFontLoader): Promise<ParsedFont> {
    const key = `bundled:${id}`;
    const cached = this.fonts.get(key);
    if (cached) {
      return Promise.resolve(cached.font);
    }
    const inflight = this.inflightBundled.get(key);
    if (inflight) {
      return inflight;
    }

    const meta = findBundledFont(id);
    // Deduplicate concurrent fetches for the same bundled font id.
    const promise = loadBundledFont(meta.fileName)
      .then((buffer) => {
        const font = ParsedFont.fromArrayBuffer(buffer);
        this.fonts.set(key, { font });
        this.inflightBundled.delete(key);
        return font;
      })
      .catch((err: unknown) => {
        this.inflightBundled.delete(key);
        throw err;
      });
    this.inflightBundled.set(key, promise);
    return promise;
  }
}
