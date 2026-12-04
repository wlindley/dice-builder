import { describe, expect, it } from 'vitest';
import {
  type DiceProject,
  createStandardSetProject,
  deserializeProject,
  serializeProject,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
} from './index';

function buildRichProject(): DiceProject {
  let project = createStandardSetProject('Rich Set');
  project = updateProjectDefaults(project, {
    edgeProfile: { kind: 'chamfer', widthMm: 0.3 },
    pointCut: { kind: 'flat', cutDepthMm: 0.4, scope: 'acute-tips-only', maxApexAngleDeg: 75 },
  });
  project = updateDie(project, 'd20-icosa', {
    styleOverrides: {
      fontRef: { kind: 'embedded', assetId: 'custom-font' },
      edgeProfile: { kind: 'round', radiusMm: 0.25, segments: 4 },
    },
  });
  project = updateFaceOverride(project, 'd20-icosa', 19, {
    content: { kind: 'text', value: 'CRIT' },
    depthMm: 1.0,
    showIndicator69: false,
  });
  project = updateFaceOverride(project, 'd20-icosa', 0, { content: { kind: 'symbol', symbolId: 'star' } });
  project = updateFaceOverride(project, 'd6-cube', 0, { content: { kind: 'svg', assetId: 'logo' } });
  return {
    ...project,
    assets: {
      fonts: {
        'custom-font': { familyName: 'Custom', format: 'ttf', base64: 'AAAA', sha256: 'deadbeef' },
      },
      svgs: { logo: { name: 'logo', sourceXml: '<svg/>' } },
    },
  };
}

function mutateJson(mutator: (raw: Record<string, unknown>) => void): string {
  const raw = JSON.parse(serializeProject(createStandardSetProject())) as Record<string, unknown>;
  mutator(raw);
  return JSON.stringify(raw);
}

describe('serializeProject & deserializeProject', () => {
  it('produces byte-for-byte deterministic JSON regardless of key insertion order', () => {
    const a = createStandardSetProject('Determinism');
    const b: DiceProject = {
      dice: [...a.dice],
      defaults: { ...a.defaults, printability: { minWallThicknessMm: a.defaults.printability.minWallThicknessMm, minSafeMarginMm: a.defaults.printability.minSafeMarginMm, minFeatureWidthMm: a.defaults.printability.minFeatureWidthMm } },
      assets: { svgs: {}, fonts: {} },
      metadata: { description: a.metadata.description, name: a.metadata.name },
      schemaVersion: a.schemaVersion,
    };
    const jsonA = serializeProject(a);
    expect(jsonA).toBe(serializeProject(b));
    expect(jsonA.endsWith('\n')).toBe(true);
    expect(jsonA).toContain('\n  "assets":');
  });

  it('omits undefined fields during canonical serialization', () => {
    const project = updateFaceOverride(createStandardSetProject(), 'd6-cube', 0, {
      scale: undefined,
      depthMm: 0.9,
    });
    const text = serializeProject(project);
    expect(text).not.toContain('"scale"');
    expect(deserializeProject(text)).toEqual(project);
  });

  it('round-trips a rich project with embedded assets and overrides', () => {
    const rich = buildRichProject();
    const roundTripped = deserializeProject(serializeProject(rich));
    expect(roundTripped).toEqual(rich);

    const byAngle = updateProjectDefaults(rich, {
      pointCut: { kind: 'flat', cutDepthMm: 0.5, scope: 'by-angle', maxApexAngleDeg: 85 },
    });
    expect(deserializeProject(serializeProject(byAngle))).toEqual(byAngle);

    const byGroup = updateProjectDefaults(rich, {
      pointCut: { kind: 'flat', cutDepthMm: 0.5, scope: 'by-group', groups: ['bottom-tip', 'pole'] },
    });
    expect(deserializeProject(serializeProject(byGroup))).toEqual(byGroup);

    const zeroFin = updateProjectDefaults(rich, {
      finSupports: { ...rich.defaults.finSupports, finDepthMm: 0 },
    });
    expect(deserializeProject(serializeProject(zeroFin))).toEqual(zeroFin);
  });

  it('rejects malformed JSON, non-object root, and unsupported schemaVersion', () => {
    expect(() => deserializeProject('{bad json')).toThrow(/Invalid JSON/);
    expect(() => deserializeProject('[]')).toThrow(/root/i);
    expect(() => deserializeProject(mutateJson((raw) => { raw['schemaVersion'] = 2; }))).toThrow(/schemaVersion/);
  });

  it('rejects invalid metadata name and invalid embedded font format', () => {
    expect(() => deserializeProject(mutateJson((raw) => { raw['metadata'] = { name: '  ', description: '' }; }))).toThrow(/metadata\.name/);
    const badFont = mutateJson((raw) => {
      raw['assets'] = { fonts: { f1: { familyName: 'X', format: 'woff2', base64: 'AA', sha256: '12' } }, svgs: {} };
    });
    expect(() => deserializeProject(badFont)).toThrow(/format/);
  });

  it('rejects negative engravingDepthMm and out-of-range draftAngleDeg', () => {
    const negDepth = mutateJson((raw) => {
      (raw['defaults'] as Record<string, unknown>)['engravingDepthMm'] = -0.5;
    });
    expect(() => deserializeProject(negDepth)).toThrow(/engravingDepthMm/);

    const badDraft = mutateJson((raw) => {
      (raw['defaults'] as Record<string, unknown>)['draftAngleDeg'] = 50;
    });
    expect(() => deserializeProject(badDraft)).toThrow(/draftAngleDeg/);
  });

  it('rejects invalid edgeProfile and pointCut parameters', () => {
    const badEdge = mutateJson((raw) => {
      (raw['defaults'] as Record<string, unknown>)['edgeProfile'] = { kind: 'round', radiusMm: 0.2, segments: 1.5 };
    });
    expect(() => deserializeProject(badEdge)).toThrow(/segments/);

    const badCut = (pc: unknown) => mutateJson((raw) => {
      (raw['defaults'] as Record<string, unknown>)['pointCut'] = pc;
    });
    expect(() => deserializeProject(badCut({ kind: 'flat', cutDepthMm: 0, scope: 'all' }))).toThrow(/cutDepthMm/);
    expect(() => deserializeProject(badCut({ kind: 'flat', cutDepthMm: 1, scope: 'bad' }))).toThrow(/scope/);
    expect(() => deserializeProject(badCut({ kind: 'flat', cutDepthMm: 1, scope: 'by-group', groups: 'tip' }))).toThrow(/groups/);
    expect(() => deserializeProject(badCut({ kind: 'flat', cutDepthMm: 1, scope: 'by-group', groups: [''] }))).toThrow(/groups\[0\]/);
  });

  it('rejects empty dice array, unknown shapeId, and duplicate die ids', () => {
    const emptyDice = mutateJson((raw) => {
      raw['dice'] = [];
    });
    expect(() => deserializeProject(emptyDice)).toThrow(/dice/);

    const unknownShape = mutateJson((raw) => {
      ((raw['dice'] as Record<string, unknown>[])[0]!)['shapeId'] = 'd99-unknown';
    });
    expect(() => deserializeProject(unknownShape)).toThrow(/d99-unknown/);

    const dupIds = mutateJson((raw) => {
      const dice = raw['dice'] as Record<string, unknown>[];
      dice[1]!['id'] = dice[0]!['id'];
    });
    expect(() => deserializeProject(dupIds)).toThrow(/Duplicate die id/);
  });

  it('rejects invalid face override keys, numeric values, and unknown symbol or missing svg content', () => {
    const mutateFace = (fn: (faces: Record<string, unknown>) => void) =>
      mutateJson((raw) => fn((raw['dice'] as Record<string, unknown>[])[0]!['faces'] as Record<string, unknown>));

    expect(() => deserializeProject(mutateFace((f) => { f['abc'] = { depthMm: 0.8 }; }))).toThrow(/face key/i);
    expect(() => deserializeProject(mutateFace((f) => { f['0'] = { depthMm: -1 }; }))).toThrow(/depthMm/);
    expect(() => deserializeProject(mutateFace((f) => { f['0'] = { content: { kind: 'unknown' } }; }))).toThrow(/kind/i);
    expect(() => deserializeProject(mutateFace((f) => { f['0'] = { content: { kind: 'symbol', symbolId: '' } }; }))).toThrow(/symbolId/i);
    expect(() => deserializeProject(mutateFace((f) => { f['0'] = { content: { kind: 'symbol', symbolId: 'nope' } }; }))).toThrow(/nope/);
    expect(() => deserializeProject(mutateFace((f) => { f['0'] = { content: { kind: 'svg', assetId: '' } }; }))).toThrow(/assetId/i);
    expect(() => deserializeProject(mutateFace((f) => { f['0'] = { content: { kind: 'svg', assetId: 'missing-svg' } }; }))).toThrow(/missing-svg/);
  });
});
