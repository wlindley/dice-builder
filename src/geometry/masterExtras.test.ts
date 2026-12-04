import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vec3 } from '../math';
import { createDefaultStyleConfig, createSingleDieProject, updateDie, updateProjectDefaults, type FontRef } from '../project';
import { D12RhombicShape, D20IcosaShape, D2CoinShape, D6CubeShape } from '../shapes';
import { ParsedFont } from '../vector';
import { buildPolyhedronBody } from './bodyBuilder';
import { buildDieMesh } from './dieBuilder';
import { applyChamferEdges, buildHalfSpaceBody, buildRoundedBody } from './edgeProfile';
import { buildFinSupports } from './finSupports';
import { loadManifold } from './manifoldLoader';
import type { FontResolver, IndexedMesh } from './types';

function createFontResolver(): FontResolver {
  const bytes = readFileSync(new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
  const font = ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
  return (ref: FontRef) => {
    if (ref.kind === 'bundled' && ref.id === 'open-sans-bold') return font;
    throw new Error(`Unexpected font: ${JSON.stringify(ref)}`);
  };
}

function projectionRange(mesh: IndexedMesh, normal: Vec3): { min: number; max: number; span: number } {
  let min = Infinity, max = -Infinity;
  const { positions } = mesh;
  for (let i = 0; i < positions.length; i += 3) {
    const dot = positions[i]! * normal.x + positions[i + 1]! * normal.y + positions[i + 2]! * normal.z;
    if (dot < min) min = dot;
    if (dot > max) max = dot;
  }
  return { min, max, span: max - min };
}

function meshVolumeCentroid(mesh: IndexedMesh): Vec3 {
  const { positions: p, indices: idx, triangleCount } = mesh;
  let vol6 = 0, cx = 0, cy = 0, cz = 0;
  for (let t = 0; t < triangleCount; t++) {
    const a = idx[t * 3]! * 3, b = idx[t * 3 + 1]! * 3, c = idx[t * 3 + 2]! * 3;
    const x0 = p[a]!, y0 = p[a + 1]!, z0 = p[a + 2]!, x1 = p[b]!, y1 = p[b + 1]!, z1 = p[b + 2]!, x2 = p[c]!, y2 = p[c + 1]!, z2 = p[c + 2]!;
    const dv = x0 * (y1 * z2 - y2 * z1) - y0 * (x1 * z2 - x2 * z1) + z0 * (x1 * y2 - x2 * y1);
    vol6 += dv;
    cx += (x0 + x1 + x2) * dv; cy += (y0 + y1 + y2) * dv; cz += (z0 + z1 + z2) * dv;
  }
  return new Vec3(cx, cy, cz).scale(1 / (4 * vol6));
}

describe('Milestone 3 geometry extras', () => {
  const resolveFont = createFontResolver();

  it('chamfers d6-cube and d20-icosa with watertight manifolds and exact face-to-face bounds', async () => {
    const wasm = await loadManifold();
    for (const [shapeId, expectedSize] of [['d6-cube', 16], ['d20-icosa', 20]] as const) {
      const sharpProj = createSingleDieProject(shapeId);
      const chamferProj = updateDie(sharpProj, shapeId, { styleOverrides: { edgeProfile: { kind: 'chamfer', widthMm: 0.7 } } });
      const sharp = buildDieMesh(wasm, sharpProj, shapeId, resolveFont, { quality: 'preview' });
      const chamfered = buildDieMesh(wasm, chamferProj, shapeId, resolveFont, { quality: 'preview' });
      expect(chamfered.validation).toMatchObject({ isManifold: true, statusCode: 0 });
      expect(chamfered.mesh.volumeMm3).toBeLessThan(sharp.mesh.volumeMm3);
      for (const plane of chamfered.spec.halfSpaces) expect(projectionRange(chamfered.mesh, plane.normal).span).toBeCloseTo(expectedSize, 2);
      if (shapeId === 'd6-cube') expect(chamfered.mesh.bounds.max.x - chamfered.mesh.bounds.min.x).toBeCloseTo(16, 4);
    }
  });

  it('rounds d6-cube and d12-rhombic with watertight manifolds and exact face-to-face bounds', async () => {
    const wasm = await loadManifold();
    for (const [shapeId, expectedSize] of [['d6-cube', 16], ['d12-rhombic', 18]] as const) {
      const sharpProj = createSingleDieProject(shapeId);
      const roundProj = updateDie(sharpProj, shapeId, { styleOverrides: { edgeProfile: { kind: 'round', radiusMm: 1.0, segments: 5 } } });
      const sharp = buildDieMesh(wasm, sharpProj, shapeId, resolveFont, { quality: 'preview' });
      const rounded = buildDieMesh(wasm, roundProj, shapeId, resolveFont, { quality: 'preview' });
      expect(rounded.validation).toMatchObject({ isManifold: true, statusCode: 0 });
      expect(rounded.mesh.volumeMm3).toBeLessThan(sharp.mesh.volumeMm3);
      for (const plane of rounded.spec.halfSpaces) expect(projectionRange(rounded.mesh, plane.normal).span).toBeCloseTo(expectedSize, 2);
    }
    const coinRounded = buildRoundedBody(wasm, new D2CoinShape().build(24), 3.0, 4, 0);
    const coinHex = buildPolyhedronBody(wasm, new D2CoinShape().build(24, { segments: 6 }));
    const coinSmooth = buildPolyhedronBody(wasm, new D2CoinShape().build(24, { segments: 64 }));
    try {
      expect(coinRounded.status()).toBe('NoError');
      expect(coinRounded.volume()).toBeGreaterThan(0);
      expect(coinSmooth.volume()).toBeGreaterThan(coinHex.volume());
    } finally { coinRounded.delete(); coinHex.delete(); coinSmooth.delete(); }
  });

  it('builds blank insert dice with exact face insets, centroids, and non-double-clipped point cuts', async () => {
    const wasm = await loadManifold();
    const d6Proj = updateProjectDefaults(createSingleDieProject('d6-cube'), { blankFitMode: 'custom', blankWallThicknessMm: 2 });
    const d6Blank = buildDieMesh(wasm, d6Proj, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' });
    expect(d6Blank.validation.isManifold).toBe(true);
    expect(Math.abs(d6Blank.mesh.volumeMm3 - 1728) / 1728).toBeLessThan(0.002);

    for (const shapeId of ['d4-tetra', 'd6-cube', 'd20-icosa'] as const) {
      const base = updateProjectDefaults(createSingleDieProject(shapeId), { blankFitMode: 'custom', blankWallThicknessMm: 1.0 });
      const master = buildDieMesh(wasm, base, shapeId, resolveFont, { quality: 'preview', mode: 'master' });
      const blank = buildDieMesh(wasm, base, shapeId, resolveFont, { quality: 'preview', mode: 'blank' });
      expect(blank.validation.isManifold).toBe(true);
      expect(meshVolumeCentroid(blank.mesh).distanceTo(new Vec3(0, 0, 0))).toBeLessThan(1e-3);
      if (shapeId !== 'd4-tetra') expect(blank.mesh.bounds.center.distanceTo(master.mesh.bounds.center)).toBeLessThan(1e-3);
      for (const plane of master.spec.halfSpaces) {
        expect(projectionRange(master.mesh, plane.normal).max - projectionRange(blank.mesh, plane.normal).max).toBeCloseTo(1.0, 3);
      }
    }

    const d4Base = updateProjectDefaults(createSingleDieProject('d4-tetra'), { blankFitMode: 'custom', blankWallThicknessMm: 1.0 });
    const d4UncutBlank = buildDieMesh(wasm, d4Base, 'd4-tetra', resolveFont, { quality: 'preview', mode: 'blank' });
    const d4CutBlank = buildDieMesh(wasm, updateProjectDefaults(d4Base, { pointCut: { kind: 'flat', scope: 'all', cutDepthMm: 1.0 } }), 'd4-tetra', resolveFont, { quality: 'preview', mode: 'blank' });
    expect(d4CutBlank.mesh.volumeMm3).toBeCloseTo(d4UncutBlank.mesh.volumeMm3, 3);

    const deepCutProj = updateProjectDefaults(createSingleDieProject('d6-cube'), { blankFitMode: 'custom', blankWallThicknessMm: 1.0, pointCut: { kind: 'flat', scope: 'all', cutDepthMm: 4.0 } });
    const deepMaster = buildDieMesh(wasm, deepCutProj, 'd6-cube', resolveFont, { quality: 'preview', mode: 'master' });
    const deepBlank = buildDieMesh(wasm, deepCutProj, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' });
    const tipN = deepMaster.spec.vertices[0]!.outwardNormal;
    expect(projectionRange(deepMaster.mesh, tipN).max - projectionRange(deepBlank.mesh, tipN).max).toBeCloseTo(1.0, 3);

    const comboProj = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      blankFitMode: 'custom', blankWallThicknessMm: 1.5, edgeProfile: { kind: 'chamfer', widthMm: 0.5 }, pointCut: { kind: 'flat', cutDepthMm: 0.6, scope: 'all' },
    });
    expect(buildDieMesh(wasm, comboProj, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' }).mesh.volumeMm3).toBeLessThan(Math.pow(13, 3));
  });

  it('adds watertight fin supports reaching the flat build plate in print and canonical orientations', async () => {
    const wasm = await loadManifold();
    for (const shapeId of ['d6-cube', 'd20-icosa'] as const) {
      const project = createSingleDieProject(shapeId);
      const unsupPrint = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', orientation: 'print' });
      const supPrint = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', orientation: 'print', includeFinSupports: true });
      expect(unsupPrint.mesh.bounds.min.z).toBeCloseTo(0, 3);
      expect(supPrint.validation).toMatchObject({ isManifold: true, statusCode: 0 });
      expect(supPrint.mesh.volumeMm3).toBeGreaterThan(unsupPrint.mesh.volumeMm3);
      expect(supPrint.mesh.bounds.min.z).toBeCloseTo(0, 4);
      expect(supPrint.mesh.bounds.size.z).toBeCloseTo(unsupPrint.mesh.bounds.size.z + 2.0, 3);

      const supCanon = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', orientation: 'canonical', includeFinSupports: true });
      const supDefault = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', includeFinSupports: true });
      expect(supCanon.validation.isManifold).toBe(true);
      expect(supCanon.mesh.volumeMm3).toBeCloseTo(supDefault.mesh.volumeMm3, 3);
      expect(supCanon.mesh.bounds.min.z).toBeLessThan(0);
    }
    const zeroProj = updateProjectDefaults(createSingleDieProject('d6-cube'), { finSupports: { enabled: true, finDepthMm: 0, finThicknessMm: 0.45, tipClearanceMm: 0.5 } });
    const zeroUnsup = buildDieMesh(wasm, zeroProj, 'd6-cube', resolveFont, { quality: 'preview', orientation: 'print' });
    const zeroSup = buildDieMesh(wasm, zeroProj, 'd6-cube', resolveFont, { quality: 'preview', orientation: 'print', includeFinSupports: true });
    expect(zeroSup.mesh.bounds.min.z).toBeCloseTo(0, 4);
    expect(zeroSup.mesh.bounds.size.z).toBeCloseTo(zeroUnsup.mesh.bounds.size.z, 3);

    const d6Spec = new D6CubeShape().build(16);
    const finCfg = { ...createDefaultStyleConfig().finSupports, enabled: true };
    const noPinCfg = { ...finCfg, bottomTipSupport: 'none' as const };
    expect(buildFinSupports(wasm, { ...d6Spec, finEdges: [] }, finCfg)).toBeNull();
    expect(buildFinSupports(wasm, d6Spec, { ...finCfg, finDepthMm: -0.1 })).toBeNull();
    expect(buildFinSupports(wasm, d6Spec, { ...finCfg, finThicknessMm: 0 })).toBeNull();
    expect(buildFinSupports(wasm, { ...d6Spec, finEdges: [{ start: new Vec3(0, 0, 0), end: new Vec3(0.4, 0, 0) }] }, noPinCfg)).toBeNull();
    for (const fin of [buildFinSupports(wasm, d6Spec, { ...finCfg, finDepthMm: 0 }), buildFinSupports(wasm, { ...d6Spec, finEdges: [{ start: new Vec3(0, 0, 0), end: new Vec3(1.1, 0, 0) }] }, noPinCfg)]) {
      expect(fin).not.toBeNull();
      fin?.delete();
    }
  });

  it('rejects collapsed blankWallThicknessMm and invalid edgeProfile inputs with clear errors', async () => {
    const wasm = await loadManifold();
    const collapsed = updateProjectDefaults(createSingleDieProject('d6-cube'), { blankFitMode: 'custom', blankWallThicknessMm: 10 });
    expect(() => buildDieMesh(wasm, collapsed, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' })).toThrow(/collapse|volume|inset/i);
    const d6Spec = new D6CubeShape().build(16);
    expect(() => buildHalfSpaceBody(wasm, d6Spec.halfSpaces, -1, 10)).toThrow(/inset/i);
    expect(() => buildHalfSpaceBody(wasm, d6Spec.halfSpaces.slice(0, 3), 0, 10)).toThrow(/at least 4/i);
    expect(() => buildRoundedBody(wasm, d6Spec, 0, 4, 0)).toThrow(/radius/i);
    expect(() => buildRoundedBody(wasm, d6Spec, 1, 4, 10)).toThrow(/collapse|volume|inset/i);
    const untouched = applyChamferEdges(wasm, buildPolyhedronBody(wasm, d6Spec), d6Spec, 0, 0);
    try { expect(untouched.volume()).toBeCloseTo(4096, 2); } finally { untouched.delete(); }
    expect(new D12RhombicShape().defaultSizeMm).toBe(18);
    expect(new D20IcosaShape().defaultSizeMm).toBe(20);
  });
});
