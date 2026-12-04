import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  createSingleDieProject,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
} from '../project';
import { ParsedFont } from '../vector';
import { analyzeDiePrintability } from './analyzer';
import type { AnalysisFontResolver } from './types';

function loadOpenSansBold(): ParsedFont {
  const bytes = readFileSync(new URL('../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
  return ParsedFont.fromArrayBuffer(new Uint8Array(bytes).buffer);
}

const OPEN_SANS_BOLD = loadOpenSansBold();
const resolveFont: AnalysisFontResolver = () => OPEN_SANS_BOLD;

describe('analyzeDiePrintability snug blank fit', () => {
  it('tracks changing engravingDepthMm and per-face depthMm overrides automatically in snug mode', () => {
    let project = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      blankFitMode: 'snug',
      blankClearanceMm: 0.2,
      engravingDepthMm: 0.5,
    });
    const shallow = analyzeDiePrintability(project, 'd6-cube', resolveFont);
    expect(shallow.maxEngravingDepthMm).toBe(0.5);
    expect(shallow.blankClearanceMm).toBe(0.2);
    expect(shallow.issues).toEqual([]);

    project = updateDie(project, 'd6-cube', { styleOverrides: { engravingDepthMm: 1.2 } });
    const deep = analyzeDiePrintability(project, 'd6-cube', resolveFont);
    expect(deep.maxEngravingDepthMm).toBe(1.2);
    expect(deep.blankClearanceMm).toBe(0.2);
    expect(deep.issues.some((i) => i.code === 'BLANK_FIT')).toBe(false);

    project = updateFaceOverride(project, 'd6-cube', 0, { depthMm: 1.4 });
    const faceDeep = analyzeDiePrintability(project, 'd6-cube', resolveFont);
    expect(faceDeep.maxEngravingDepthMm).toBe(1.4);
    expect(faceDeep.blankClearanceMm).toBe(0.2);
    expect(faceDeep.issues.some((i) => i.code === 'BLANK_FIT')).toBe(false);
  });

  it('flags BLANK_FIT warning and error when snug blankClearanceMm is tight or zero', () => {
    const tight = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      blankFitMode: 'snug',
      blankClearanceMm: 0.05,
    });
    const tightReport = analyzeDiePrintability(tight, 'd6-cube', resolveFont);
    expect(tightReport.blankClearanceMm).toBe(0.05);
    expect(tightReport.issues.some((i) => i.code === 'BLANK_FIT' && i.severity === 'warning')).toBe(true);

    const zero = updateProjectDefaults(createSingleDieProject('d6-cube'), {
      blankFitMode: 'snug',
      blankClearanceMm: 0,
    });
    const zeroReport = analyzeDiePrintability(zero, 'd6-cube', resolveFont);
    expect(zeroReport.blankClearanceMm).toBe(0);
    expect(zeroReport.issues.some((i) => i.code === 'BLANK_FIT' && i.severity === 'error')).toBe(true);
  });
});
