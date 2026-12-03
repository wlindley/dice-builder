import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createSingleDieProject,
  updateDie,
  updateFaceOverride,
  type DiceProject,
} from '../project';
import { FontCache, base64ToArrayBuffer, normalizeBaseUrl } from './index';

function loadRealFontBytes(fileName = 'OpenSans-Bold.ttf'): ArrayBuffer {
  const buf = readFileSync(new URL(`../../public/fonts/${fileName}`, import.meta.url));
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

function withEmbeddedFont(project: DiceProject, assetId: string, bytes: ArrayBuffer, sha256: string): DiceProject {
  return {
    ...project,
    assets: {
      ...project.assets,
      fonts: {
        ...project.assets.fonts,
        [assetId]: {
          familyName: 'Custom',
          format: 'ttf',
          base64: bytesToBase64(bytes),
          sha256,
        },
      },
    },
  };
}

describe('normalizeBaseUrl', () => {
  it('normalizes empty, root, and subpath URLs with a trailing slash', () => {
    expect(normalizeBaseUrl('')).toBe('/');
    expect(normalizeBaseUrl('  ')).toBe('/');
    expect(normalizeBaseUrl('/')).toBe('/');
    expect(normalizeBaseUrl('/dice-builder')).toBe('/dice-builder/');
    expect(normalizeBaseUrl('/dice-builder/')).toBe('/dice-builder/');
    expect(normalizeBaseUrl('https://example.github.io/dice-builder')).toBe(
      'https://example.github.io/dice-builder/',
    );
  });
});

describe('base64ToArrayBuffer', () => {
  it('round-trips binary payloads and strips whitespace', () => {
    const original = new Uint8Array([0, 1, 127, 128, 255, 42]);
    const encoded = bytesToBase64(original.buffer);
    const spaced = `${encoded.slice(0, 4)}\n  ${encoded.slice(4)}`;
    const decoded = new Uint8Array(base64ToArrayBuffer(spaced));
    expect(Array.from(decoded)).toEqual(Array.from(original));
  });

  it('handles empty base64 strings', () => {
    expect(base64ToArrayBuffer('').byteLength).toBe(0);
  });
});

describe('FontCache', () => {
  it('caches and deduplicates bundled font fetches across calls and concurrency', async () => {
    const cache = new FontCache();
    const project = createSingleDieProject('d6-cube');
    const fetchedFiles: string[] = [];

    const loader = async (fileName: string): Promise<ArrayBuffer> => {
      fetchedFiles.push(fileName);
      return loadRealFontBytes(fileName);
    };

    const [resolverA, resolverB] = await Promise.all([
      cache.ensureFontsForDie(project, 'd6-cube', loader),
      cache.ensureFontsForDie(project, 'd6-cube', loader),
    ]);
    const resolverC = await cache.ensureFontsForDie(project, 'd6-cube', loader);

    expect(fetchedFiles).toEqual(['OpenSans-Bold.ttf']);
    expect(cache.has('bundled:open-sans-bold')).toBe(true);
    expect(cache.size).toBe(1);
    expect(resolverA({ kind: 'bundled', id: 'open-sans-bold' })).toBe(
      resolverB({ kind: 'bundled', id: 'open-sans-bold' }),
    );
    expect(resolverC({ kind: 'bundled', id: 'open-sans-bold' }).familyName).toBe('Open Sans');
  });

  it('loads both die default and per-face override fonts and supports embedded assets', async () => {
    const cache = new FontCache();
    const boldBytes = loadRealFontBytes('OpenSans-Bold.ttf');
    let project = withEmbeddedFont(createSingleDieProject('d6-cube'), 'custom-1', boldBytes, 'sha-1');
    project = updateDie(project, 'd6-cube', { styleOverrides: { fontRef: { kind: 'bundled', id: 'open-sans-regular' } } });
    project = updateFaceOverride(project, 'd6-cube', 0, {
      fontRef: { kind: 'embedded', assetId: 'custom-1' },
    });

    const fetched: string[] = [];
    const resolver = await cache.ensureFontsForDie(project, 'd6-cube', async (fileName) => {
      fetched.push(fileName);
      return loadRealFontBytes(fileName);
    });

    expect(fetched).toEqual(['OpenSans-Regular.ttf']);
    expect(cache.has('bundled:open-sans-regular')).toBe(true);
    expect(cache.has('embedded:custom-1')).toBe(true);
    expect(resolver({ kind: 'bundled', id: 'open-sans-regular' }).familyName).toBe('Open Sans');
    expect(resolver({ kind: 'embedded', assetId: 'custom-1' }).familyName).toBe('Open Sans');
  });

  it('throws on missing embedded asset or unpreloaded font lookup and clears cache', async () => {
    const cache = new FontCache();
    const broken = updateDie(createSingleDieProject('d6-cube'), 'd6-cube', {
      styleOverrides: { fontRef: { kind: 'embedded', assetId: 'missing-id' } },
    });

    await expect(
      cache.ensureFontsForDie(broken, 'd6-cube', async () => new ArrayBuffer(0)),
    ).rejects.toThrow(/missing-id/i);

    const valid = createSingleDieProject('d6-cube');
    const resolver = await cache.ensureFontsForDie(valid, 'd6-cube', async (fileName) =>
      loadRealFontBytes(fileName),
    );
    expect(() => resolver({ kind: 'bundled', id: 'open-sans-regular' })).toThrow(/not preloaded/i);

    cache.clear();
    expect(cache.size).toBe(0);
    expect(cache.has('bundled:open-sans-bold')).toBe(false);
  });

  it('refreshes embedded font cache when payload changes and recovers from failed fetches', async () => {
    const cache = new FontCache();
    const boldBytes = loadRealFontBytes('OpenSans-Bold.ttf');
    const regBytes = loadRealFontBytes('OpenSans-Regular.ttf');
    const p1 = withEmbeddedFont(
      updateDie(createSingleDieProject('d6-cube'), 'd6-cube', {
        styleOverrides: { fontRef: { kind: 'embedded', assetId: 'custom-1' } },
      }),
      'custom-1',
      boldBytes,
      'sha-1',
    );
    const p2 = withEmbeddedFont(p1, 'custom-1', regBytes, 'sha-2');

    const r1 = await cache.ensureFontsForDie(p1, 'd6-cube', async () => boldBytes);
    const r2 = await cache.ensureFontsForDie(p2, 'd6-cube', async () => boldBytes);
    expect(r1({ kind: 'embedded', assetId: 'custom-1' })).not.toBe(
      r2({ kind: 'embedded', assetId: 'custom-1' }),
    );

    const bundledProj = createSingleDieProject('d6-cube');
    await expect(
      cache.ensureFontsForDie(bundledProj, 'd6-cube', async () => {
        throw new Error('network down');
      }),
    ).rejects.toThrow('network down');
    const recovered = await cache.ensureFontsForDie(bundledProj, 'd6-cube', async (fileName) =>
      loadRealFontBytes(fileName),
    );
    expect(recovered({ kind: 'bundled', id: 'open-sans-bold' }).familyName).toBe('Open Sans');
  });
});
