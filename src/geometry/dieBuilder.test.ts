import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  STANDARD_SET_SHAPE_IDS,
  createSingleDieProject,
  createStandardSetProject,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
  type FontRef,
} from '../project';
import { ParsedFont } from '../vector';
import { buildDieMesh } from './dieBuilder';
import { loadManifold } from './manifoldLoader';
import type { FontResolver, IndexedMesh } from './types';

function createRealFontResolver(): FontResolver {
  const bytes = readFileSync(new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
  const openSans = ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
  const cache = new Map<string, ParsedFont>([['bundled:open-sans-bold', openSans]]);
  return (ref: FontRef) => {
    const key = ref.kind === 'bundled' ? `bundled:${ref.id}` : `embedded:${ref.assetId}`;
    const found = cache.get(key);
    if (!found) {
      throw new Error(`Font not available in test resolver: ${key}`);
    }
    return found;
  };
}

function rayHitsZAtXY(mesh: IndexedMesh, x: number, y: number): number[] {
  const hits: number[] = [];
  const { positions, indices, triangleCount } = mesh;
  for (let t = 0; t < triangleCount; t++) {
    const i0 = indices[t * 3]! * 3, i1 = indices[t * 3 + 1]! * 3, i2 = indices[t * 3 + 2]! * 3;
    const ax = positions[i0]!, ay = positions[i0 + 1]!, az = positions[i0 + 2]!;
    const bx = positions[i1]!, by = positions[i1 + 1]!, bz = positions[i1 + 2]!;
    const cx = positions[i2]!, cy = positions[i2 + 1]!, cz = positions[i2 + 2]!;
    const denom = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(denom) < 1e-12) continue;
    const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / denom;
    const v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / denom;
    const w = 1 - u - v;
    if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) {
      hits.push(u * az + v * bz + w * cz);
    }
  }
  return hits.sort((a, b) => b - a);
}

describe('buildDieMesh', () => {
  const resolveFont = createRealFontResolver();

  it('builds valid watertight manifold meshes for all Standard 7 dice', async () => {
    const wasm = await loadManifold();
    const project = createStandardSetProject();

    for (const shapeId of STANDARD_SET_SHAPE_IDS) {
      const result = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview' });
      expect(result.dieId).toBe(shapeId);
      expect(result.validation.isManifold).toBe(true);
      expect(result.validation.statusCode).toBe(0);
      expect(result.validation.errors).toEqual([]);
      expect(result.mesh.triangleCount).toBeGreaterThan(0);
      expect(result.mesh.volumeMm3).toBeGreaterThan(0);
      expect(result.mesh.positions.length % 3).toBe(0);
      expect(result.mesh.indices.length).toBe(result.mesh.triangleCount * 3);
    }
  });

  it('matches exact unengraved cube volume (4096 mm3) and subtracts engraving volume', async () => {
    const wasm = await loadManifold();
    let blankProject = createSingleDieProject('d6-cube');
    for (let f = 0; f < 6; f++) {
      blankProject = updateFaceOverride(blankProject, 'd6-cube', f, { content: { kind: 'blank' } });
    }
    const blankResult = buildDieMesh(wasm, blankProject, 'd6-cube', resolveFont, { quality: 'preview' });
    expect(blankResult.validation.isManifold).toBe(true);
    expect(Math.abs(blankResult.mesh.volumeMm3 - 4096) / 4096).toBeLessThan(0.001);

    const engravedResult = buildDieMesh(wasm, createSingleDieProject('d6-cube'), 'd6-cube', resolveFont, {
      quality: 'preview',
    });
    expect(engravedResult.validation.isManifold).toBe(true);
    const removed = 4096 - engravedResult.mesh.volumeMm3;
    expect(removed).toBeGreaterThan(10);
    expect(removed).toBeLessThan(200);
  });

  it('removes strictly less volume with draftAngleDeg = 15 than draftAngleDeg = 0', async () => {
    const wasm = await loadManifold();
    const base = createSingleDieProject('d6-cube');
    const straightProj = updateProjectDefaults(base, { draftAngleDeg: 0, engravingDepthMm: 0.8 });
    const draftedProj = updateProjectDefaults(base, { draftAngleDeg: 15, engravingDepthMm: 0.8 });

    const straight = buildDieMesh(wasm, straightProj, 'd6-cube', resolveFont, { quality: 'export' });
    const drafted = buildDieMesh(wasm, draftedProj, 'd6-cube', resolveFont, { quality: 'export' });

    expect(straight.validation.isManifold).toBe(true);
    expect(drafted.validation.isManifold).toBe(true);
    expect(drafted.mesh.volumeMm3).toBeGreaterThan(straight.mesh.volumeMm3);
    expect(drafted.mesh.volumeMm3).toBeLessThan(4096);
  });

  it('keeps glyph center islands solid inside 0 and 8 engravings', async () => {
    const wasm = await loadManifold();
    let project = createSingleDieProject('d6-cube');
    project = updateFaceOverride(project, 'd6-cube', 0, { content: { kind: 'text', value: '0' } });
    project = updateFaceOverride(project, 'd6-cube', 5, { content: { kind: 'text', value: '8' } });

    const result = buildDieMesh(wasm, project, 'd6-cube', resolveFont, { quality: 'preview' });
    expect(result.validation.isManifold).toBe(true);

    // Face 0 is on +Z at z = +8; center (0, 0) inside '0' hole must remain at z = 8.0.
    expect(rayHitsZAtXY(result.mesh, 0, 0)[0]).toBeCloseTo(8.0, 3);
    // Point on top stroke of '0' must be recessed down to z = 8.0 - 0.8 = 7.2.
    expect(rayHitsZAtXY(result.mesh, 0, 4.1)[0]).toBeCloseTo(7.2, 2);
  });

  it('builds valid manifolds for d4-tetra in both top-read and bottom-read presets', async () => {
    const wasm = await loadManifold();
    const topProj = updateDie(createSingleDieProject('d4-tetra'), 'd4-tetra', { layoutPresetId: 'top-read' });
    const botProj = updateDie(createSingleDieProject('d4-tetra'), 'd4-tetra', { layoutPresetId: 'bottom-read' });

    const topRes = buildDieMesh(wasm, topProj, 'd4-tetra', resolveFont, { quality: 'preview' });
    const botRes = buildDieMesh(wasm, botProj, 'd4-tetra', resolveFont, { quality: 'preview' });

    expect(topRes.validation.isManifold).toBe(true);
    expect(botRes.validation.isManifold).toBe(true);
    expect(topRes.validation.statusCode).toBe(0);
    expect(botRes.validation.statusCode).toBe(0);
    expect(topRes.mesh.volumeMm3).not.toBeCloseTo(botRes.mesh.volumeMm3, 1);
  });

  it('rotates mesh into print orientation with matching volume', async () => {
    const wasm = await loadManifold();
    const project = createSingleDieProject('d4-tetra');
    const canonical = buildDieMesh(wasm, project, 'd4-tetra', resolveFont, { quality: 'preview', orientation: 'canonical' });
    const print = buildDieMesh(wasm, project, 'd4-tetra', resolveFont, { quality: 'preview', orientation: 'print' });

    expect(print.validation.isManifold).toBe(true);
    expect(print.validation.statusCode).toBe(0);
    expect(print.mesh.volumeMm3).toBeCloseTo(canonical.mesh.volumeMm3, 1);
    expect(print.mesh.bounds.min.z).toBeCloseTo(0, 3);
    expect(print.mesh.bounds.max.z).toBeCloseTo(20, 1);
  });

  it('handles single-engraved-face dice and embedded font refs', async () => {
    const wasm = await loadManifold();
    const bytes = readFileSync(new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
    const embeddedFont = ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
    let project = createSingleDieProject('d6-cube');
    for (let f = 1; f < 6; f++) {
      project = updateFaceOverride(project, 'd6-cube', f, { content: { kind: 'blank' } });
    }
    project = updateFaceOverride(project, 'd6-cube', 0, {
      fontRef: { kind: 'embedded', assetId: 'custom-font' },
    });

    const result = buildDieMesh(
      wasm,
      project,
      'd6-cube',
      (ref) => (ref.kind === 'embedded' ? embeddedFont : resolveFont(ref)),
      { quality: 'preview' },
    );
    expect(result.validation.isManifold).toBe(true);
    expect(result.mesh.volumeMm3).toBeLessThan(4096);
    expect(result.mesh.volumeMm3).toBeGreaterThan(4070);
  });
});
