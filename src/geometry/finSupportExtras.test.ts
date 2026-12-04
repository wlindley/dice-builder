import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Vec3 } from '../math';
import { createDefaultStyleConfig, createSingleDieProject, updateFaceOverride, updateProjectDefaults, type FontRef } from '../project';
import { D6CubeShape } from '../shapes';
import { ParsedFont } from '../vector';
import { buildDieMesh } from './dieBuilder';
import { buildFinSupports } from './finSupports';
import { loadManifold } from './manifoldLoader';
import { buildBaseRaftPad, buildBottomTaperedPin } from './supportAttachments';
import type { FontResolver, IndexedMesh } from './types';

function createFontResolver(): FontResolver {
  const bytes = readFileSync(new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
  const font = ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
  return (ref: FontRef) => {
    if (ref.kind === 'bundled' && ref.id === 'open-sans-bold') return font;
    throw new Error(`Unexpected font: ${JSON.stringify(ref)}`);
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
    if (u >= -1e-6 && v >= -1e-6 && w >= -1e-6) hits.push(u * az + v * bz + w * cz);
  }
  return hits.sort((a, b) => a - b);
}

describe('snug blanks, tapered pin tip support, and base raft pad', () => {
  const resolveFont = createFontResolver();

  it('builds snug blank meshes dynamically matching max engraving depth + blankClearanceMm', async () => {
    const wasm = await loadManifold();
    const base = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      blankFitMode: 'snug',
      engravingDepthMm: 0.5,
      blankClearanceMm: 0.2,
    });
    const shallowBlank = buildDieMesh(wasm, base, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' });
    expect(shallowBlank.validation.isManifold).toBe(true);
    // 16 - 2 * 0.7 = 14.6 mm cube -> 14.6^3 = 3112.136 mm3
    expect(shallowBlank.mesh.volumeMm3).toBeCloseTo(Math.pow(14.6, 3), 0);

    const deepFace = updateFaceOverride(base, 'd6-cube', 0, { depthMm: 1.4 });
    const deepBlank = buildDieMesh(wasm, deepFace, 'd6-cube', resolveFont, { quality: 'preview', mode: 'blank' });
    expect(deepBlank.validation.isManifold).toBe(true);
    // 16 - 2 * (1.4 + 0.2) = 12.8 mm cube -> 12.8^3 = 2097.152 mm3
    expect(deepBlank.mesh.volumeMm3).toBeCloseTo(Math.pow(12.8, 3), 0);
  });

  it('adds watertight tapered pin connecting lowest tip to z = 0 with strictly greater volume than none', async () => {
    const wasm = await loadManifold();
    for (const shapeId of ['d6-cube', 'd20-icosa'] as const) {
      const noPinProj = updateProjectDefaults(createSingleDieProject(shapeId), {
        finSupports: { enabled: true, bottomTipSupport: 'none', baseRaftEnabled: false },
      });
      const withPinProj = updateProjectDefaults(createSingleDieProject(shapeId), {
        finSupports: { enabled: true, bottomTipSupport: 'tapered-pin', baseRaftEnabled: false },
      });
      const noPin = buildDieMesh(wasm, noPinProj, shapeId, resolveFont, {
        quality: 'preview', orientation: 'print', includeFinSupports: true,
      });
      const withPin = buildDieMesh(wasm, withPinProj, shapeId, resolveFont, {
        quality: 'preview', orientation: 'print', includeFinSupports: true,
      });
      expect(noPin.validation).toMatchObject({ isManifold: true, statusCode: 0 });
      expect(withPin.validation).toMatchObject({ isManifold: true, statusCode: 0 });
      expect(withPin.mesh.volumeMm3).toBeGreaterThan(noPin.mesh.volumeMm3);
      expect(withPin.mesh.bounds.min.z).toBeCloseTo(0, 4);

      const noPinHits = rayHitsZAtXY(noPin.mesh, 0, 0);
      const withPinHits = rayHitsZAtXY(withPin.mesh, 0, 0);
      expect(noPinHits[0]).toBeCloseTo(2.0, 2);
      expect(withPinHits[0]).toBeCloseTo(0, 4);
    }
  });

  it('adds watertight chamfered base raft pad with bounds.min.z === 0 and strictly greater volume', async () => {
    const wasm = await loadManifold();
    for (const shapeId of ['d4-tetra', 'd20-icosa'] as const) {
      const noRaftProj = updateProjectDefaults(createSingleDieProject(shapeId), {
        finSupports: { enabled: true, bottomTipSupport: 'tapered-pin', baseRaftEnabled: false },
      });
      const withRaftProj = updateProjectDefaults(createSingleDieProject(shapeId), {
        finSupports: {
          enabled: true,
          bottomTipSupport: 'tapered-pin',
          baseRaftEnabled: true,
          baseRaftThicknessMm: 0.5,
          baseRaftMarginMm: 1.2,
        },
      });
      const noRaft = buildDieMesh(wasm, noRaftProj, shapeId, resolveFont, {
        quality: 'preview', orientation: 'print', includeFinSupports: true,
      });
      const withRaft = buildDieMesh(wasm, withRaftProj, shapeId, resolveFont, {
        quality: 'preview', orientation: 'print', includeFinSupports: true,
      });
      expect(withRaft.validation).toMatchObject({ isManifold: true, statusCode: 0 });
      expect(withRaft.mesh.volumeMm3).toBeGreaterThan(noRaft.mesh.volumeMm3);
      expect(withRaft.mesh.bounds.min.z).toBeCloseTo(0, 4);
      expect(withRaft.mesh.bounds.size.x).toBeGreaterThan(noRaft.mesh.bounds.size.x);
    }
  });

  it('handles zero-margin raft, edge-case pin/raft guards, and empty vertices cleanly', async () => {
    const wasm = await loadManifold();
    const cfg = { ...createDefaultStyleConfig().finSupports, enabled: true, baseRaftEnabled: true, baseRaftMarginMm: 0 };
    const d6Spec = new D6CubeShape().build(16);
    const zeroMarginSupports = buildFinSupports(wasm, d6Spec, cfg);
    expect(zeroMarginSupports).not.toBeNull();
    expect(zeroMarginSupports!.volume()).toBeGreaterThan(0);
    zeroMarginSupports?.delete();

    expect(buildBottomTaperedPin(wasm, 0, 0, 0, 0, cfg)).not.toBeNull(); // pinHeight = EMBED_UP_MM (0.15 > 0.05)
    expect(buildBottomTaperedPin(wasm, 0, 0, 0, 0.12, cfg)).toBeNull(); // pinHeight = 0.03 <= 0.05
    expect(buildBottomTaperedPin(wasm, 0, 0, 0, -2, { ...cfg, tipBaseDiameterMm: 0 })).toBeNull();
    expect(buildBaseRaftPad(wasm, [{ x: 0, y: 0 }, { x: 1, y: 0 }], -2, cfg)).toBeNull();
    expect(buildBaseRaftPad(wasm, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 4, y: 0 }], -2, cfg)).toBeNull();
    expect(buildBaseRaftPad(wasm, [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 2 }], -2, { ...cfg, baseRaftThicknessMm: 0 })).toBeNull();

    const emptyVerts = buildFinSupports(
      wasm,
      { ...d6Spec, vertices: [], finEdges: [{ start: new Vec3(0, 0, 10), end: new Vec3(1, 0, 10) }] },
      cfg,
    );
    expect(emptyVerts).not.toBeNull();
    emptyVerts?.delete();
  });
});
