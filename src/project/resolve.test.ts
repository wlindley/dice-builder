import { describe, expect, it } from 'vitest';
import {
  addDieToProject,
  clearFaceOverride,
  createDieConfig,
  createSingleDieProject,
  createStandardSetProject,
  removeDieFromProject,
  resolveDieConfig,
  resolveFaceConfig,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
} from './index';

describe('resolveDieConfig', () => {
  it('resolves effective size using globalScaleFactor shrinkage compensation', () => {
    const base = createSingleDieProject('d6-cube');
    const scaled = updateProjectDefaults(base, { globalScaleFactor: 1.02 });
    const resolved = resolveDieConfig(scaled, 'd6-cube');

    expect(resolved.baseSizeMm).toBe(16);
    expect(resolved.effectiveSizeMm).toBeCloseTo(16.32, 6);
    expect(resolved.hasSixAndNine).toBe(false);
  });

  it('cascades Set defaults and Die partial overrides including nested configs', () => {
    const base = createStandardSetProject();
    const updated = updateDie(base, 'd20-icosa', {
      sizeMm: 24,
      styleOverrides: {
        fontScale: 0.7,
        indicator69: { style: 'underline', applyToD6D8: true },
        finSupports: { enabled: true },
      },
    });
    const resolved = resolveDieConfig(updated, 'd20-icosa');

    expect(resolved.effectiveSizeMm).toBe(24);
    expect(resolved.fontScale).toBe(0.7);
    expect(resolved.engravingDepthMm).toBe(0.8);
    expect(resolved.hasSixAndNine).toBe(true);
    expect(resolved.indicator69).toEqual({
      style: 'underline',
      placement: 'bottom-right',
      sizeMm: 0.9,
      widthMm: 3.0,
      offsetMm: 0.6,
      applyToD6D8: true,
    });
    expect(resolved.finSupports).toEqual({
      enabled: true, finDepthMm: 2.0, finThicknessMm: 0.45, tipClearanceMm: 0.5,
      bottomTipSupport: 'tapered-pin', tipContactDiameterMm: 0.45, tipBaseDiameterMm: 1.6,
      baseRaftEnabled: false, baseRaftThicknessMm: 0.5, baseRaftMarginMm: 1.2,
    });
  });

  it('throws when resolving a missing die id', () => {
    const project = createSingleDieProject('d6-cube');

    expect(() => resolveDieConfig(project, 'missing-die')).toThrow(/missing-die/);
  });
});

describe('resolveFaceConfig', () => {
  it('cascades Set -> Die -> Face overrides and computes text by content kind', () => {
    let project = createSingleDieProject('d20-icosa');
    project = updateProjectDefaults(project, { engravingDepthMm: 0.9, offsetXMm: 0.1 });
    project = updateDie(project, 'd20-icosa', {
      styleOverrides: { fontScale: 0.68, offsetYMm: 0.2 },
    });
    project = updateFaceOverride(project, 'd20-icosa', 19, {
      content: { kind: 'text', value: 'CRIT' },
      scale: 0.55,
      depthMm: 1.1,
      rotationDeg: 15,
    });

    const face19 = resolveFaceConfig(project, 'd20-icosa', 19, '20');
    expect(face19.content).toEqual({ kind: 'text', value: 'CRIT' });
    expect(face19.text).toBe('CRIT');
    expect(face19.scale).toBe(0.55);
    expect(face19.depthMm).toBe(1.1);
    expect(face19.offsetXMm).toBe(0.1);
    expect(face19.offsetYMm).toBe(0.2);
    expect(face19.rotationDeg).toBe(15);
    expect(face19.showIndicator69).toBe(false);

    project = updateFaceOverride(project, 'd20-icosa', 0, { content: { kind: 'blank' } });
    const face0 = resolveFaceConfig(project, 'd20-icosa', 0, '1');
    expect(face0.text).toBe('');
    expect(face0.showIndicator69).toBe(false);
  });

  it('resolves symbol, svg, and blank faces with empty text and showIndicator69 forced false', () => {
    let project = createSingleDieProject('d20-icosa');
    project = updateFaceOverride(project, 'd20-icosa', 5, {
      content: { kind: 'symbol', symbolId: 'star' },
      showIndicator69: true,
    });
    project = updateFaceOverride(project, 'd20-icosa', 8, {
      content: { kind: 'svg', assetId: 'crest' },
      showIndicator69: true,
    });
    project = updateFaceOverride(project, 'd20-icosa', 15, {
      content: { kind: 'blank' },
      showIndicator69: true,
    });

    const symFace = resolveFaceConfig(project, 'd20-icosa', 5, '6');
    expect(symFace).toMatchObject({ content: { kind: 'symbol', symbolId: 'star' }, text: '', showIndicator69: false });
    const svgFace = resolveFaceConfig(project, 'd20-icosa', 8, '9');
    expect(svgFace).toMatchObject({ content: { kind: 'svg', assetId: 'crest' }, text: '', showIndicator69: false });
    const blankFace = resolveFaceConfig(project, 'd20-icosa', 15, '16');
    expect(blankFace).toMatchObject({ text: '', showIndicator69: false });
  });

  it('auto-computes showIndicator69 and allows explicit per-face override', () => {
    let project = createStandardSetProject();

    expect(resolveFaceConfig(project, 'd20-icosa', 5, '6').showIndicator69).toBe(true);
    expect(resolveFaceConfig(project, 'd6-cube', 5, '6').showIndicator69).toBe(false);

    project = updateFaceOverride(project, 'd20-icosa', 5, { showIndicator69: false });
    project = updateFaceOverride(project, 'd6-cube', 5, { showIndicator69: true });

    expect(resolveFaceConfig(project, 'd20-icosa', 5, '6').showIndicator69).toBe(false);
    expect(resolveFaceConfig(project, 'd6-cube', 5, '6').showIndicator69).toBe(true);
  });

  it('rejects negative or non-integer faceIndex and missing dieId', () => {
    const project = createSingleDieProject('d6-cube');

    expect(() => resolveFaceConfig(project, 'd6-cube', -1, '1')).toThrow(/faceIndex/);
    expect(() => resolveFaceConfig(project, 'd6-cube', 1.5, '1')).toThrow(/faceIndex/);
    expect(() => resolveFaceConfig(project, 'nope', 0, '1')).toThrow(/nope/);
  });
});

describe('immutable project update helpers', () => {
  it('updates and clears face overrides without mutating original project', () => {
    const original = createSingleDieProject('d6-cube');
    const updated = updateFaceOverride(original, 'd6-cube', 2, {
      rotationDeg: 90,
      scale: 0.5,
    });
    const pruned = updateFaceOverride(updated, 'd6-cube', 2, { scale: undefined });
    const cleared = clearFaceOverride(pruned, 'd6-cube', 2);

    expect(original.dice[0]?.faces).toEqual({});
    expect(updated.dice[0]?.faces['2']).toEqual({ rotationDeg: 90, scale: 0.5 });
    expect(pruned.dice[0]?.faces['2']).toEqual({ rotationDeg: 90 });
    expect(cleared.dice[0]?.faces).toEqual({});
  });

  it('adds and removes dice immutably and rejects duplicate or missing ids', () => {
    const base = createSingleDieProject('d6-cube');
    const extra = createDieConfig('d20-icosa', undefined, 'bonus-d20');
    const withTwo = addDieToProject(base, extra);

    expect(base.dice).toHaveLength(1);
    expect(withTwo.dice).toHaveLength(2);
    expect(() => addDieToProject(withTwo, extra)).toThrow(/bonus-d20/);

    const backToOne = removeDieFromProject(withTwo, 'bonus-d20');
    expect(backToOne.dice).toHaveLength(1);
    expect(() => removeDieFromProject(backToOne, 'bonus-d20')).toThrow(/bonus-d20/);
  });
});
