import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  addEmbeddedSvgAsset,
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

describe('analyzeDiePrintability', () => {
  it('passes a default well-proportioned d6 with zero errors and warnings', () => {
    const project = createSingleDieProject('d6-cube');
    const report = analyzeDiePrintability(project, 'd6-cube', resolveFont);

    expect(report.dieId).toBe('d6-cube');
    expect(report.faces).toHaveLength(6);
    expect(report.errorCount).toBe(0);
    expect(report.warningCount).toBe(0);
    expect(report.issues).toEqual([]);
    expect(report.maxEngravingDepthMm).toBe(0.8);
    expect(report.blankClearanceMm).toBe(0.2);
    for (const face of report.faces) {
      expect(face.safeMarginPolygon2D.length).toBe(4);
      expect(face.minEdgeDistanceMm).toBeGreaterThan(0.8);
    }
  });

  it('triggers SAFE_MARGIN warning on moderate offset and error on huge fontScale', () => {
    const base = createSingleDieProject('d6-cube');
    // At default fontScale 0.62 on 16mm d6, height is ~9.92mm -> half-height ~4.96mm -> margin ~3.04mm.
    // Shifting offsetYMm by 2.5mm reduces top margin to ~0.54mm (between 0.25 and 0.8 -> warning).
    const warnProject = updateFaceOverride(base, 'd6-cube', 0, { offsetYMm: 2.5 });
    const warnReport = analyzeDiePrintability(warnProject, 'd6-cube', resolveFont);
    expect(warnReport.faces[0]!.issues.some((i) => i.code === 'SAFE_MARGIN' && i.severity === 'warning')).toBe(true);
    expect(warnReport.errorCount).toBe(0);

    const errProject = updateDie(base, 'd6-cube', { styleOverrides: { fontScale: 1.1 } });
    const errReport = analyzeDiePrintability(errProject, 'd6-cube', resolveFont);
    expect(errReport.errorCount).toBeGreaterThan(0);
    expect(errReport.issues.some((i) => i.code === 'SAFE_MARGIN' && i.severity === 'error')).toBe(true);
  });

  it('triggers THIN_WALL error on excessive engravingDepthMm and warning within 1.25x', () => {
    const base = createSingleDieProject('d6-cube');
    // 16 - 2 * 7.5 = 1.0 < 1.2 => THIN_WALL error
    const errProject = updateDie(base, 'd6-cube', { styleOverrides: { engravingDepthMm: 7.5 } });
    const errReport = analyzeDiePrintability(errProject, 'd6-cube', resolveFont);
    expect(errReport.issues.some((i) => i.code === 'THIN_WALL' && i.severity === 'error')).toBe(true);
    expect(errReport.errorCount).toBeGreaterThan(0);

    // 16 - 2 * 7.3 = 1.4, between 1.2 and 1.5 (1.25x) => THIN_WALL warning
    const warnProject = updateDie(base, 'd6-cube', { styleOverrides: { engravingDepthMm: 7.3 } });
    const warnReport = analyzeDiePrintability(warnProject, 'd6-cube', resolveFont);
    expect(warnReport.issues.some((i) => i.code === 'THIN_WALL' && i.severity === 'warning')).toBe(true);

    // Per-face depthMm override also triggers THIN_WALL
    const faceErrProject = updateFaceOverride(base, 'd6-cube', 0, { depthMm: 7.5 });
    const faceErrReport = analyzeDiePrintability(faceErrProject, 'd6-cube', resolveFont);
    expect(faceErrReport.faces[0]!.issues.some((i) => i.code === 'THIN_WALL' && i.severity === 'error')).toBe(true);
  });

  it('triggers FRAGILE_ISLAND warning on deep engraving of 8 and tiny 0', () => {
    const base = createSingleDieProject('d6-cube');
    const deepEight = updateFaceOverride(base, 'd6-cube', 0, {
      content: { kind: 'text', value: '8' },
      depthMm: 5.5,
    });
    const deepReport = analyzeDiePrintability(deepEight, 'd6-cube', resolveFont);
    expect(deepReport.faces[0]!.issues.some((i) => i.code === 'FRAGILE_ISLAND' && i.severity === 'warning')).toBe(true);

    const tinyZero = updateFaceOverride(base, 'd6-cube', 1, {
      content: { kind: 'text', value: '0' },
      scale: 0.06,
    });
    const tinyReport = analyzeDiePrintability(tinyZero, 'd6-cube', resolveFont);
    expect(tinyReport.faces[1]!.issues.some((i) => i.code === 'FRAGILE_ISLAND' && i.severity === 'warning')).toBe(true);
  });

  it('triggers THIN_STROKE warning on a 0.1 mm wide embedded SVG bar', () => {
    const base = createSingleDieProject('d6-cube');
    const sourceXml = '<svg viewBox="0 0 10 10"><rect x="4.95" y="0" width="0.1" height="10" /></svg>';
    const { project: withAsset, assetId } = addEmbeddedSvgAsset(base, { name: 'thin-bar', sourceXml });
    const project = updateFaceOverride(withAsset, 'd6-cube', 0, {
      content: { kind: 'svg', assetId },
      scale: 0.625,
    });
    const report = analyzeDiePrintability(project, 'd6-cube', resolveFont);
    expect(report.faces[0]!.issues.some((i) => i.code === 'THIN_STROKE' && i.severity === 'warning')).toBe(true);
  });

  it('handles blank faces, builtin symbols, and multi-slot d4-tetra cleanly', () => {
    let project = createSingleDieProject('d6-cube');
    project = updateFaceOverride(project, 'd6-cube', 0, { content: { kind: 'blank' } });
    project = updateFaceOverride(project, 'd6-cube', 1, { content: { kind: 'symbol', symbolId: 'star' } });
    const d6Report = analyzeDiePrintability(project, 'd6-cube', resolveFont);
    expect(d6Report.faces[0]!.minEdgeDistanceMm).toBeNull();
    expect(d6Report.faces[0]!.issues).toEqual([]);
    expect(d6Report.faces[1]!.minEdgeDistanceMm).toBeGreaterThan(0);

    const d4Project = createSingleDieProject('d4-tetra');
    const d4Report = analyzeDiePrintability(d4Project, 'd4-tetra', resolveFont);
    expect(d4Report.faces).toHaveLength(4);
    expect(d4Report.errorCount).toBe(0);
  });

  it('passes default d100-trap (including 70) and d20-icosa with zero errors and warnings', () => {
    for (const shapeId of ['d100-trap', 'd20-icosa'] as const) {
      const report = analyzeDiePrintability(createSingleDieProject(shapeId), shapeId, resolveFont);
      expect(report.errorCount).toBe(0);
      expect(report.warningCount).toBe(0);
      expect(report.issues).toEqual([]);
    }
  });

  it('checks BLANK_FIT error/warning and skips check when all faces are blank', () => {
    const base = updateProjectDefaults(createSingleDieProject('d6-cube'), { blankFitMode: 'custom' });
    const errReport = analyzeDiePrintability(
      updateProjectDefaults(base, { blankWallThicknessMm: 0.7 }),
      'd6-cube',
      resolveFont,
    );
    expect(errReport.blankClearanceMm).toBeCloseTo(-0.1, 6);
    const errIssue = errReport.issues.find((i) => i.code === 'BLANK_FIT');
    expect(errIssue?.severity).toBe('error');
    expect(errIssue?.thresholdMm).toBe(0.1);

    const exactZero = analyzeDiePrintability(
      updateProjectDefaults(base, { blankWallThicknessMm: 0.8 }),
      'd6-cube',
      resolveFont,
    );
    expect(exactZero.blankClearanceMm).toBe(0);
    expect(exactZero.issues.some((i) => i.code === 'BLANK_FIT' && i.severity === 'error')).toBe(true);

    const warnReport = analyzeDiePrintability(
      updateProjectDefaults(base, { blankWallThicknessMm: 0.85 }),
      'd6-cube',
      resolveFont,
    );
    expect(warnReport.blankClearanceMm).toBeCloseTo(0.05, 6);
    const warnIssue = warnReport.issues.find((i) => i.code === 'BLANK_FIT');
    expect(warnIssue?.severity).toBe('warning');
    expect(warnIssue?.thresholdMm).toBe(0.1);

    let allBlank = updateProjectDefaults(base, { blankWallThicknessMm: 0.5 });
    for (let f = 0; f < 6; f++) {
      allBlank = updateFaceOverride(allBlank, 'd6-cube', f, { content: { kind: 'blank' } });
    }
    const blankReport = analyzeDiePrintability(allBlank, 'd6-cube', resolveFont);
    expect(blankReport.maxEngravingDepthMm).toBe(0);
    expect(blankReport.blankClearanceMm).toBe(0.5);
    expect(blankReport.issues).toEqual([]);
  });

  it('throws when an embedded SVG asset is missing', () => {
    const base = createSingleDieProject('d6-cube');
    const project = updateFaceOverride(base, 'd6-cube', 0, {
      content: { kind: 'svg', assetId: 'missing-svg' },
    });
    expect(() => analyzeDiePrintability(project, 'd6-cube', resolveFont)).toThrow(/missing-svg/);
  });
});
