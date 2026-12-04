import { describe, expect, it } from 'vitest';
import {
  createSingleDieProject,
  resolveDieConfig,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
} from './index';

describe('resolveDieConfig blankFitMode', () => {
  it('dynamically tracks engravingDepthMm and per-face overrides in snug mode', () => {
    const base = createSingleDieProject('d6-cube');
    expect(resolveDieConfig(base, 'd6-cube').blankFitMode).toBe('snug');
    expect(resolveDieConfig(base, 'd6-cube').effectiveBlankWallThicknessMm).toBe(1.0);

    const shallow = updateProjectDefaults(base, { engravingDepthMm: 0.5 });
    expect(resolveDieConfig(shallow, 'd6-cube').effectiveBlankWallThicknessMm).toBe(0.7);

    const deep = updateDie(base, 'd6-cube', { styleOverrides: { engravingDepthMm: 1.2 } });
    expect(resolveDieConfig(deep, 'd6-cube').effectiveBlankWallThicknessMm).toBe(1.4);

    const faceDeep = updateFaceOverride(deep, 'd6-cube', 0, { depthMm: 1.4 });
    expect(resolveDieConfig(faceDeep, 'd6-cube').effectiveBlankWallThicknessMm).toBe(1.6);

    const customClearance = updateProjectDefaults(faceDeep, { blankClearanceMm: 0.35 });
    expect(resolveDieConfig(customClearance, 'd6-cube').effectiveBlankWallThicknessMm).toBe(1.75);
  });

  it('ignores depthMm on blank faces and drops maxDieDepthMm to 0 when every face is blank', () => {
    let project = updateProjectDefaults(createSingleDieProject('d6-cube'), { engravingDepthMm: 0.8 });
    project = updateFaceOverride(project, 'd6-cube', 0, {
      content: { kind: 'blank' },
      depthMm: 2.5,
    });
    expect(resolveDieConfig(project, 'd6-cube').effectiveBlankWallThicknessMm).toBe(1.0);

    for (let f = 1; f < 6; f++) {
      project = updateFaceOverride(project, 'd6-cube', f, { content: { kind: 'blank' } });
    }
    expect(resolveDieConfig(project, 'd6-cube').effectiveBlankWallThicknessMm).toBe(0.2);
  });

  it('uses blankWallThicknessMm directly when blankFitMode is custom', () => {
    let project = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      blankFitMode: 'custom',
      blankWallThicknessMm: 1.35,
      engravingDepthMm: 0.5,
    });
    expect(resolveDieConfig(project, 'd6-cube').effectiveBlankWallThicknessMm).toBe(1.35);

    project = updateFaceOverride(project, 'd6-cube', 0, { depthMm: 1.6 });
    expect(resolveDieConfig(project, 'd6-cube').effectiveBlankWallThicknessMm).toBe(1.35);
  });
});
