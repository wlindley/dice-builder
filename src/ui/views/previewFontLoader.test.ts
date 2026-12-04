import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createSingleDieProject,
  updateDie,
  updateFaceOverride,
  type DiceProject,
} from '../../project';
import { FontCache } from '../../worker';
import {
  createPreviewBundledFontLoader,
  loadPreviewFontsForDie,
} from './previewFontLoader';

function loadRealFontBytes(fileName = 'OpenSans-Bold.ttf'): ArrayBuffer {
  const buf = readFileSync(new URL(`../../../public/fonts/${fileName}`, import.meta.url));
  return new Uint8Array(buf).buffer;
}

function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function withEmbeddedFont(project: DiceProject, assetId: string, bytes: ArrayBuffer): DiceProject {
  return {
    ...project,
    assets: {
      ...project.assets,
      fonts: {
        ...project.assets.fonts,
        [assetId]: {
          familyName: 'EmbeddedTest',
          format: 'ttf',
          base64: bytesToBase64(bytes),
          sha256: 'abc123',
        },
      },
    },
  };
}

describe('previewFontLoader', () => {
  it('creates a base-url-aware bundled font loader', async () => {
    const requestedUrls: string[] = [];
    const bytes = loadRealFontBytes();
    const loader = createPreviewBundledFontLoader('/dice-builder', async (url) => {
      requestedUrls.push(url);
      return bytes;
    });

    const loaded = await loader('OpenSans-Bold.ttf');
    expect(requestedUrls).toEqual(['/dice-builder/fonts/OpenSans-Bold.ttf']);
    expect(loaded.byteLength).toBe(bytes.byteLength);
  });

  it('caches bundled fonts across calls for the same die', async () => {
    const project = createSingleDieProject('d6-cube');
    const dieId = project.dice[0]!.id;
    const cache = new FontCache();
    let fetchCount = 0;
    const loader = async (fileName: string): Promise<ArrayBuffer> => {
      fetchCount += 1;
      return loadRealFontBytes(fileName);
    };

    const resolve1 = await loadPreviewFontsForDie(project, dieId, {
      fontCache: cache,
      loadBundledFont: loader,
    });
    const resolve2 = await loadPreviewFontsForDie(project, dieId, {
      fontCache: cache,
      loadBundledFont: loader,
    });

    expect(fetchCount).toBe(1);
    expect(resolve1(project.defaults.fontRef)).toBe(resolve2(project.defaults.fontRef));
  });

  it('loads and caches base64-embedded fonts alongside bundled fonts', async () => {
    const bytes = loadRealFontBytes();
    let project = withEmbeddedFont(createSingleDieProject('d6-cube'), 'custom-1', bytes);
    const dieId = project.dice[0]!.id;
    project = updateDie(project, dieId, {
      styleOverrides: { fontRef: { kind: 'embedded', assetId: 'custom-1' } },
    });
    project = updateFaceOverride(project, dieId, 0, {
      fontRef: { kind: 'bundled', id: 'open-sans-bold' },
    });

    const cache = new FontCache();
    const resolve = await loadPreviewFontsForDie(project, dieId, {
      fontCache: cache,
      loadBundledFont: async (fileName) => loadRealFontBytes(fileName),
    });

    const embeddedFont = resolve({ kind: 'embedded', assetId: 'custom-1' });
    const bundledFont = resolve({ kind: 'bundled', id: 'open-sans-bold' });
    expect(embeddedFont.buildTextArtwork({
      text: '6',
      targetHeightMm: 6,
      letterSpacingEm: 0,
      twoDigitScale: 0.85,
      indicator: project.defaults.indicator69,
      showIndicator: true,
      quality: 'preview',
    }).polygons.length).toBeGreaterThan(0);
    expect(bundledFont).toBeDefined();
  });
});
