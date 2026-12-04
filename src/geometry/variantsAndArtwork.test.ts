import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addEmbeddedFontAsset,
  addEmbeddedSvgAsset,
  arrayBufferToBase64,
  createSingleDieProject,
  updateDie,
  updateFaceOverride,
  type FontRef,
} from '../project';
import type { VariantShapeId } from '../shapes';
import { ParsedFont } from '../vector';
import { DirectGeometryClient } from '../worker';
import { buildDieMesh } from './dieBuilder';
import { loadManifold } from './manifoldLoader';
import type { FontResolver } from './types';

const VARIANT_SHAPES: readonly VariantShapeId[] = [
  'd4-crystal',
  'd3-crystal',
  'd4-shard',
  'd12-rhombic',
  'd2-coin',
];

function createOpenSansResolver(): FontResolver {
  const bytes = readFileSync(new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
  const openSans = ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
  return (ref: FontRef) => {
    if (ref.kind === 'bundled' && ref.id === 'open-sans-bold') {
      return openSans;
    }
    throw new Error(`Unexpected font ref in test: ${JSON.stringify(ref)}`);
  };
}

describe('variant shapes & custom artwork engraving', () => {
  const resolveFont = createOpenSansResolver();

  it('builds valid watertight manifold meshes for all 5 variant die shapes', async () => {
    const wasm = await loadManifold();
    for (const shapeId of VARIANT_SHAPES) {
      const project = createSingleDieProject(shapeId);
      const result = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview' });
      expect(result.dieId).toBe(shapeId);
      expect(result.validation.isManifold).toBe(true);
      expect(result.validation.statusCode).toBe(0);
      expect(result.validation.errors).toEqual([]);
      expect(result.mesh.volumeMm3).toBeGreaterThan(0);
    }
  });

  it('engraves built-in star and skull (with holes) symbols on d20 with reduced manifold volume', async () => {
    const wasm = await loadManifold();
    let blankD20 = createSingleDieProject('d20-icosa');
    for (let f = 0; f < 20; f++) {
      blankD20 = updateFaceOverride(blankD20, 'd20-icosa', f, { content: { kind: 'blank' } });
    }
    const blankRes = buildDieMesh(wasm, blankD20, 'd20-icosa', resolveFont, { quality: 'preview' });
    expect(blankRes.validation.isManifold).toBe(true);

    for (const symbolId of ['star', 'skull'] as const) {
      const symProj = updateFaceOverride(blankD20, 'd20-icosa', 19, {
        content: { kind: 'symbol', symbolId },
      });
      const symRes = buildDieMesh(wasm, symProj, 'd20-icosa', resolveFont, { quality: 'preview' });
      expect(symRes.validation.isManifold).toBe(true);
      expect(symRes.validation.statusCode).toBe(0);
      expect(symRes.validation.errors).toEqual([]);
      expect(symRes.mesh.volumeMm3).toBeLessThan(blankRes.mesh.volumeMm3);
    }
  });

  it('engraves a custom SVG on d6 and throws a clear error if the SVG asset is missing', async () => {
    const wasm = await loadManifold();
    let blankD6 = createSingleDieProject('d6-cube');
    for (let f = 0; f < 6; f++) {
      blankD6 = updateFaceOverride(blankD6, 'd6-cube', f, { content: { kind: 'blank' } });
    }
    const svgXml =
      '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/><rect x="40" y="40" width="20" height="20"/></svg>';
    const added = addEmbeddedSvgAsset(blankD6, { name: 'Emblem', sourceXml: svgXml }, 'emblem');
    const svgProj = updateFaceOverride(added.project, 'd6-cube', 0, {
      content: { kind: 'svg', assetId: added.assetId },
    });

    const result = buildDieMesh(wasm, svgProj, 'd6-cube', resolveFont, { quality: 'preview' });
    expect(result.validation.isManifold).toBe(true);
    expect(result.validation.statusCode).toBe(0);
    const removed = 4096 - result.mesh.volumeMm3;
    expect(removed).toBeGreaterThan(5);
    expect(removed).toBeLessThan(150);

    const broken = updateFaceOverride(blankD6, 'd6-cube', 0, {
      content: { kind: 'svg', assetId: 'missing-svg' },
    });
    expect(() =>
      buildDieMesh(wasm, broken, 'd6-cube', resolveFont, { quality: 'preview' }),
    ).toThrow(/missing-svg/i);
  });

  it('builds a die with an embedded base64 font end-to-end through DirectGeometryClient', async () => {
    const bytes = readFileSync(new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
    const buffer = new Uint8Array(bytes).buffer;
    const base64 = arrayBufferToBase64(buffer);
    const added = addEmbeddedFontAsset(createSingleDieProject('d6-cube'), {
      familyName: 'Open Sans Embedded',
      format: 'ttf',
      base64,
      sha256: 'open-sans-bold-sha',
    });
    const project = updateDie(added.project, 'd6-cube', {
      styleOverrides: { fontRef: { kind: 'embedded', assetId: added.assetId } },
    });

    const client = new DirectGeometryClient();
    try {
      const res = await client.buildDie(project, 'd6-cube', { quality: 'preview' });
      expect(res.validation.isManifold).toBe(true);
      expect(res.validation.statusCode).toBe(0);
      expect(res.mesh.volumeMm3).toBeLessThan(4096);
      expect(res.mesh.volumeMm3).toBeGreaterThan(3800);
    } finally {
      client.dispose();
    }
  });
});
