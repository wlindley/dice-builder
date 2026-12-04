import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vec3 } from '../math';
import {
  createSingleDieProject,
  updateDie,
  updateProjectDefaults,
  type FontRef,
} from '../project';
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

function spanAlongNormal(mesh: IndexedMesh, normal: Vec3): number {
  let minDot = Infinity;
  let maxDot = -Infinity;
  const { positions } = mesh;
  for (let i = 0; i < positions.length; i += 3) {
    const dot = positions[i]! * normal.x + positions[i + 1]! * normal.y + positions[i + 2]! * normal.z;
    if (dot < minDot) minDot = dot;
    if (dot > maxDot) maxDot = dot;
  }
  return maxDot - minDot;
}

describe('Milestone 3 geometry extras', () => {
  const resolveFont = createFontResolver();

  it('chamfers d6-cube and d20-icosa with watertight manifolds and exact face-to-face bounds', async () => {
    const wasm = await loadManifold();
    for (const [shapeId, expectedSize] of [['d6-cube', 16], ['d20-icosa', 20]] as const) {
      const sharpProj = createSingleDieProject(shapeId);
      const chamferProj = updateDie(sharpProj, shapeId, {
        styleOverrides: { edgeProfile: { kind: 'chamfer', widthMm: 0.7 } },
      });
      const sharp = buildDieMesh(wasm, sharpProj, shapeId, resolveFont, { quality: 'preview' });
      const chamfered = buildDieMesh(wasm, chamferProj, shapeId, resolveFont, { quality: 'preview' });

      expect(chamfered.validation.isManifold).toBe(true);
      expect(chamfered.validation.statusCode).toBe(0);
      expect(chamfered.mesh.volumeMm3).toBeLessThan(sharp.mesh.volumeMm3);
      for (const plane of chamfered.spec.halfSpaces) {
        expect(spanAlongNormal(chamfered.mesh, plane.normal)).toBeCloseTo(expectedSize, 2);
      }
      if (shapeId === 'd6-cube') {
        expect(chamfered.mesh.bounds.max.x - chamfered.mesh.bounds.min.x).toBeCloseTo(16, 4);
      }
    }
  });

  it('rounds d6-cube and d12-rhombic with watertight manifolds and exact face-to-face bounds', async () => {
    const wasm = await loadManifold();
    for (const [shapeId, expectedSize] of [['d6-cube', 16], ['d12-rhombic', 18]] as const) {
      const sharpProj = createSingleDieProject(shapeId);
      const roundProj = updateDie(sharpProj, shapeId, {
        styleOverrides: { edgeProfile: { kind: 'round', radiusMm: 1.0, segments: 5 } },
      });
      const sharp = buildDieMesh(wasm, sharpProj, shapeId, resolveFont, { quality: 'preview' });
      const rounded = buildDieMesh(wasm, roundProj, shapeId, resolveFont, { quality: 'preview' });

      expect(rounded.validation.isManifold).toBe(true);
      expect(rounded.validation.statusCode).toBe(0);
      expect(rounded.mesh.volumeMm3).toBeLessThan(sharp.mesh.volumeMm3);
      for (const plane of rounded.spec.halfSpaces) {
        expect(spanAlongNormal(rounded.mesh, plane.normal)).toBeCloseTo(expectedSize, 2);
      }
    }
    const coinRounded = buildRoundedBody(wasm, new D2CoinShape().build(24), 3.0, 4, 0);
    const coinHex = buildPolyhedronBody(wasm, new D2CoinShape().build(24, { segments: 6 }));
    const coinSmooth = buildPolyhedronBody(wasm, new D2CoinShape().build(24, { segments: 64 }));
    try {
      expect(coinRounded.status()).toBe('NoError');
      expect(coinRounded.volume()).toBeGreaterThan(0);
      expect(coinHex.status()).toBe('NoError');
      expect(coinSmooth.status()).toBe('NoError');
      expect(coinSmooth.volume()).toBeGreaterThan(coinHex.volume());
    } finally {
      coinRounded.delete();
      coinHex.delete();
      coinSmooth.delete();
    }
  });

  it('builds blank insert dice with exact wall inset across d6-cube, d4-crystal, and d20-icosa', async () => {
    const wasm = await loadManifold();
    const d6Proj = updateProjectDefaults(createSingleDieProject('d6-cube'), { blankWallThicknessMm: 2 });
    const d6Blank = buildDieMesh(wasm, d6Proj, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' });
    expect(d6Blank.validation.isManifold).toBe(true);
    expect(Math.abs(d6Blank.mesh.volumeMm3 - 1728) / 1728).toBeLessThan(0.002);

    for (const shapeId of ['d4-crystal', 'd20-icosa'] as const) {
      const base = updateProjectDefaults(createSingleDieProject(shapeId), { blankWallThicknessMm: 1.5 });
      const master = buildDieMesh(wasm, base, shapeId, resolveFont, { quality: 'preview', mode: 'master' });
      const blank = buildDieMesh(wasm, base, shapeId, resolveFont, { quality: 'preview', mode: 'blank' });
      expect(blank.validation.isManifold).toBe(true);
      expect(blank.mesh.volumeMm3).toBeLessThan(master.mesh.volumeMm3);
    }

    const comboProj = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      blankWallThicknessMm: 1.5,
      edgeProfile: { kind: 'chamfer', widthMm: 0.5 },
      pointCut: { kind: 'flat', cutDepthMm: 0.6, scope: 'all' },
    });
    const comboBlank = buildDieMesh(wasm, comboProj, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' });
    expect(comboBlank.validation.isManifold).toBe(true);
    expect(comboBlank.mesh.volumeMm3).toBeLessThan(Math.pow(13, 3));
  });

  it('adds watertight fin supports in both canonical and print orientations', async () => {
    const wasm = await loadManifold();
    for (const shapeId of ['d6-cube', 'd20-icosa'] as const) {
      const project = createSingleDieProject(shapeId);
      const unsupPrint = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', orientation: 'print' });
      const supPrint = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', orientation: 'print', includeFinSupports: true });
      expect(unsupPrint.mesh.bounds.min.z).toBeCloseTo(0, 3);
      expect(supPrint.validation.isManifold).toBe(true);
      expect(supPrint.validation.statusCode).toBe(0);
      expect(supPrint.mesh.volumeMm3).toBeGreaterThan(unsupPrint.mesh.volumeMm3);
      expect(supPrint.mesh.bounds.min.z).toBeCloseTo(0, 3);

      const unsupCanon = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', orientation: 'canonical' });
      const supCanon = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', orientation: 'canonical', includeFinSupports: true });
      const supDefault = buildDieMesh(wasm, project, shapeId, resolveFont, { quality: 'preview', includeFinSupports: true });
      expect(supCanon.validation.isManifold).toBe(true);
      expect(supCanon.validation.statusCode).toBe(0);
      expect(supCanon.mesh.volumeMm3).toBeGreaterThan(unsupCanon.mesh.volumeMm3);
      expect(supCanon.mesh.volumeMm3).toBeCloseTo(supDefault.mesh.volumeMm3, 3);
      expect(supCanon.mesh.bounds.min.z).toBeLessThan(0);
    }

    const d6Spec = new D6CubeShape().build(16);
    const finCfg = { enabled: true, finDepthMm: 2.0, finThicknessMm: 0.45, tipClearanceMm: 0.5 };
    expect(buildFinSupports(wasm, { ...d6Spec, finEdges: [] }, finCfg)).toBeNull();
    expect(buildFinSupports(wasm, d6Spec, { ...finCfg, finDepthMm: 0 })).toBeNull();
    expect(buildFinSupports(wasm, d6Spec, { ...finCfg, finThicknessMm: 0 })).toBeNull();
    expect(buildFinSupports(wasm, { ...d6Spec, finEdges: [{ start: new Vec3(0, 0, 0), end: new Vec3(0.4, 0, 0) }] }, finCfg)).toBeNull();
    // 1.1mm edge with tipClearanceMm=0.5 caps clearance at 0.25*1.1=0.275 so remaining length 0.55 >= 0.5 builds a fin.
    const shortFin = buildFinSupports(wasm, { ...d6Spec, finEdges: [{ start: new Vec3(0, 0, 0), end: new Vec3(1.1, 0, 0) }] }, finCfg);
    expect(shortFin).not.toBeNull();
    shortFin?.delete();
  });

  it('rejects collapsed blankWallThicknessMm and invalid edgeProfile inputs with clear errors', async () => {
    const wasm = await loadManifold();
    const collapsed = updateProjectDefaults(createSingleDieProject('d6-cube'), { blankWallThicknessMm: 10 });
    expect(() => buildDieMesh(wasm, collapsed, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' })).toThrow(/collapse|volume|inset/i);
    const d6Spec = new D6CubeShape().build(16);
    expect(() => buildHalfSpaceBody(wasm, d6Spec.halfSpaces, -1, 10)).toThrow(/inset/i);
    expect(() => buildHalfSpaceBody(wasm, d6Spec.halfSpaces.slice(0, 3), 0, 10)).toThrow(/at least 4/i);
    expect(() => buildRoundedBody(wasm, d6Spec, 0, 4, 0)).toThrow(/radius/i);
    expect(() => buildRoundedBody(wasm, d6Spec, 1, 4, 10)).toThrow(/collapse|volume|inset/i);

    const sharp = buildPolyhedronBody(wasm, d6Spec);
    const untouched = applyChamferEdges(wasm, sharp, d6Spec, 0, 0);
    try { expect(untouched.volume()).toBeCloseTo(4096, 2); } finally { untouched.delete(); }
    expect(new D12RhombicShape().defaultSizeMm).toBe(18);
    expect(new D20IcosaShape().defaultSizeMm).toBe(20);
  });
});
