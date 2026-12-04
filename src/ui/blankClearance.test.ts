import { describe, expect, it } from 'vitest';
import {
  createSingleDieProject,
  createStandardSetProject,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
} from '../project';
import {
  computeMaxEngravingDepthMm,
  computeSnugBlankWallMm,
  evaluateBlankClearance,
  resolveActiveDieFinSupportDefault,
} from './blankClearance';

describe('blankClearance', () => {
  describe('computeMaxEngravingDepthMm', () => {
    it('returns project default engravingDepthMm when no die or face overrides exist', () => {
      const project = updateProjectDefaults(createStandardSetProject(), { engravingDepthMm: 0.65 });
      expect(computeMaxEngravingDepthMm(project)).toBe(0.65);
    });

    it('takes the maximum across project defaults, die overrides, and face depth overrides', () => {
      let project = updateProjectDefaults(createStandardSetProject(), { engravingDepthMm: 0.6 });
      project = updateDie(project, 'd6-cube', { styleOverrides: { engravingDepthMm: 0.95 } });
      project = updateFaceOverride(project, 'd20-icosa', 0, { depthMm: 1.35 });
      expect(computeMaxEngravingDepthMm(project)).toBe(1.35);
    });

    it('keeps higher default or die depth when other overrides are shallower', () => {
      let project = updateProjectDefaults(createStandardSetProject(), { engravingDepthMm: 0.8 });
      project = updateDie(project, 'd6-cube', { styleOverrides: { engravingDepthMm: 0.5 } });
      project = updateFaceOverride(project, 'd6-cube', 0, { depthMm: 0.4 });
      expect(computeMaxEngravingDepthMm(project)).toBe(0.8);
    });
  });

  describe('evaluateBlankClearance', () => {
    it('returns green ok status when clearance is >= 0.1 mm (including float boundary 0.9 - 0.8)', () => {
      const exactBoundary = evaluateBlankClearance(0.9, 0.8);
      expect(exactBoundary.tone).toBe('ok');
      expect(exactBoundary.color).toBe('#86efac');
      expect(exactBoundary.collides).toBe(false);
      expect(exactBoundary.clearanceMm).toBe(0.1);
      expect(exactBoundary.label).toBe('Clearance past numbers: +0.10 mm');

      const snug = evaluateBlankClearance(0.7, 0.5);
      expect(snug.tone).toBe('ok');
      expect(snug.label).toBe('Clearance past numbers: +0.20 mm');
    });

    it('returns amber warn status when 0 < clearance < 0.1 mm', () => {
      const tight = evaluateBlankClearance(0.85, 0.8);
      expect(tight.tone).toBe('warn');
      expect(tight.color).toBe('#fde68a');
      expect(tight.collides).toBe(false);
      expect(tight.clearanceMm).toBe(0.05);
      expect(tight.label).toBe('Clearance past numbers: +0.05 mm');
    });

    it('returns red collision status when clearance <= 0 mm', () => {
      const zero = evaluateBlankClearance(0.8, 0.8);
      expect(zero.tone).toBe('collision');
      expect(zero.color).toBe('#fca5a5');
      expect(zero.collides).toBe(true);
      expect(zero.clearanceMm).toBe(0);
      expect(zero.label).toBe('Clearance past numbers: 0.00 mm ⚠ collides with numbers');

      const negative = evaluateBlankClearance(0.5, 0.8);
      expect(negative.tone).toBe('collision');
      expect(negative.color).toBe('#fca5a5');
      expect(negative.collides).toBe(true);
      expect(negative.clearanceMm).toBe(-0.3);
      expect(negative.label).toBe('Clearance past numbers: -0.30 mm ⚠ collides with numbers');
    });
  });

  describe('computeSnugBlankWallMm', () => {
    it('returns effectiveDepth + 0.2 rounded to 2 decimal places', () => {
      expect(computeSnugBlankWallMm(0.5)).toBe(0.7);
      expect(computeSnugBlankWallMm(0.8)).toBe(1.0);
      expect(computeSnugBlankWallMm(0.15)).toBe(0.35);
      expect(computeSnugBlankWallMm(1.234)).toBe(1.43);
    });
  });

  describe('resolveActiveDieFinSupportDefault', () => {
    it('reflects set defaults and die-level overrides for finSupports.enabled', () => {
      let project = createSingleDieProject('d20-icosa');
      expect(resolveActiveDieFinSupportDefault(project, 'd20-icosa')).toBe(false);

      project = updateProjectDefaults(project, { finSupports: { enabled: true } });
      expect(resolveActiveDieFinSupportDefault(project, 'd20-icosa')).toBe(true);

      project = updateDie(project, 'd20-icosa', { styleOverrides: { finSupports: { enabled: false } } });
      expect(resolveActiveDieFinSupportDefault(project, 'd20-icosa')).toBe(false);
    });

    it('returns false when dieId does not exist in project', () => {
      const project = createSingleDieProject('d6-cube');
      expect(resolveActiveDieFinSupportDefault(project, 'missing-die')).toBe(false);
    });
  });
});
