import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DieAnalysisReport } from '../../analysis';
import type { FontResolver } from '../../geometry';
import { Vec2 } from '../../math';
import {
  addEmbeddedSvgAsset,
  createSingleDieProject,
  updateFaceOverride,
} from '../../project';
import { ParsedFont } from '../../vector';
import { buildFaceSheetCards, formatSlotSvgTransform } from './faceSheetSvg';

function loadRealResolver(): FontResolver {
  const buf = readFileSync(new URL('../../../public/fonts/OpenSans-Bold.ttf', import.meta.url));
  const font = ParsedFont.fromArrayBuffer(new Uint8Array(buf).buffer);
  return () => font;
}

describe('formatSlotSvgTransform', () => {
  it('returns empty string for identity transform and converts Y-up offset/rotation to Y-down SVG', () => {
    expect(formatSlotSvgTransform(0, 0, 0)).toBe('');
    expect(formatSlotSvgTransform(1.5, -2, 0)).toBe('translate(1.5 2)');
    expect(formatSlotSvgTransform(0, 3, 90)).toBe('translate(0 -3) rotate(-90)');
    expect(formatSlotSvgTransform(0, 0, -45)).toBe('rotate(45)');
  });
});

describe('buildFaceSheetCards', () => {
  it('returns empty array for an unknown die id', () => {
    const project = createSingleDieProject('d6-cube');
    expect(buildFaceSheetCards(project, 'missing-die', null)).toEqual([]);
  });

  it('builds 6 numerically ordered d6 cards with padded viewBox, boundary, inscribed circle, crosshair, and glyph paths', () => {
    const project = createSingleDieProject('d6-cube');
    const dieId = project.dice[0]!.id;
    const cards = buildFaceSheetCards(project, dieId, loadRealResolver());

    expect(cards).toHaveLength(6);
    expect(cards.map((c) => c.displayLabel)).toEqual(['1', '2', '3', '4', '5', '6']);

    const first = cards[0]!;
    // d6-cube size=16mm -> half-extent 8mm -> ±(8 * 1.18) = ±9.44 -> width 18.88
    expect(first.viewBox).toBe('-9.44 -9.44 18.88 18.88');
    expect(first.boundaryPathD.startsWith('M ')).toBe(true);
    expect(first.inscribedRadiusMm).toBeCloseTo(8, 4);
    expect(first.crosshairArmMm).toBeCloseTo(8 * 0.32, 4);
    expect(first.hasOverride).toBe(false);
    expect(first.slotLayers).toHaveLength(1);
    expect(first.slotLayers[0]!.pathD.startsWith('M ')).toBe(true);
  });

  it('supports d4 multi-slot rotated layouts and omits glyph paths cleanly when fontResolver is null', () => {
    const project = createSingleDieProject('d4-tetra');
    const dieId = project.dice[0]!.id;

    const loadingCards = buildFaceSheetCards(project, dieId, null);
    expect(loadingCards).toHaveLength(4);
    expect(loadingCards[0]!.slotLayers).toHaveLength(0);

    const readyCards = buildFaceSheetCards(project, dieId, loadRealResolver());
    // Standard d4 has 3 corner/top slots per face with distinct anchor/rotation transforms.
    expect(readyCards[0]!.slotLayers).toHaveLength(3);
    const transforms = readyCards[0]!.slotLayers.map((layer) => layer.transform);
    expect(new Set(transforms).size).toBe(3);
  });

  it('renders blank, custom text, builtin symbol, embedded SVG, and override badge accurately', () => {
    const svgXml = '<svg viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8"/></svg>';
    let project = createSingleDieProject('d6-cube');
    const added = addEmbeddedSvgAsset(project, { name: 'Box', sourceXml: svgXml });
    project = added.project;
    const dieId = project.dice[0]!.id;

    project = updateFaceOverride(project, dieId, 0, { content: { kind: 'blank' } });
    project = updateFaceOverride(project, dieId, 1, {
      content: { kind: 'text', value: 'CRIT' },
      offsetXMm: 1,
      offsetYMm: -0.5,
      rotationDeg: 30,
    });
    project = updateFaceOverride(project, dieId, 2, {
      content: { kind: 'symbol', symbolId: 'star' },
    });
    project = updateFaceOverride(project, dieId, 3, {
      content: { kind: 'svg', assetId: added.assetId },
    });
    project = updateFaceOverride(project, dieId, 4, {
      content: { kind: 'svg', assetId: 'missing-svg-asset' },
    });

    const cards = buildFaceSheetCards(project, dieId, loadRealResolver());
    const byFace = new Map(cards.map((c) => [c.faceIndex, c]));

    expect(byFace.get(0)!.hasOverride).toBe(true);
    expect(byFace.get(0)!.slotLayers).toHaveLength(0);

    expect(byFace.get(1)!.displayLabel).toBe('CRIT');
    expect(byFace.get(1)!.slotLayers[0]!.transform).toBe('translate(1 0.5) rotate(-30)');

    expect(byFace.get(2)!.slotLayers[0]!.pathD.startsWith('M ')).toBe(true);
    expect(byFace.get(3)!.slotLayers[0]!.pathD.startsWith('M ')).toBe(true);
    // Missing SVG asset degrades gracefully without throwing.
    expect(byFace.get(4)!.slotLayers).toHaveLength(0);
    expect(byFace.get(5)!.hasOverride).toBe(false);
  });

  it('populates safeMarginPathD, errorCount, warningCount, and hasMarginIssue from analysisReport', () => {
    const project = createSingleDieProject('d6-cube');
    const dieId = project.dice[0]!.id;
    const report: DieAnalysisReport = {
      dieId,
      maxEngravingDepthMm: 0.8,
      blankClearanceMm: 0.2,
      errorCount: 1,
      warningCount: 1,
      issues: [],
      faces: [
        {
          faceIndex: 0,
          safeMarginPolygon2D: [
            new Vec2(-5, -5),
            new Vec2(5, -5),
            new Vec2(5, 5),
            new Vec2(-5, 5),
          ],
          minEdgeDistanceMm: 0.4,
          issues: [
            {
              severity: 'error',
              code: 'SAFE_MARGIN',
              dieId,
              faceIndex: 0,
              message: 'Too close to edge',
              measuredMm: 0.4,
              thresholdMm: 1.0,
            },
            {
              severity: 'warning',
              code: 'THIN_STROKE',
              dieId,
              faceIndex: 0,
              message: 'Thin stroke',
              measuredMm: 0.35,
              thresholdMm: 0.4,
            },
          ],
        },
        {
          faceIndex: 1,
          safeMarginPolygon2D: [
            new Vec2(-4, -4),
            new Vec2(4, -4),
            new Vec2(4, 4),
            new Vec2(-4, 4),
          ],
          minEdgeDistanceMm: 1.5,
          issues: [],
        },
      ],
    };

    const cards = buildFaceSheetCards(project, dieId, null, undefined, report);
    const byFace = new Map(cards.map((c) => [c.faceIndex, c]));

    expect(byFace.get(0)!.safeMarginPathD).toBe('M -5 5 L 5 5 L 5 -5 L -5 -5 Z');
    expect(byFace.get(0)!.errorCount).toBe(1);
    expect(byFace.get(0)!.warningCount).toBe(1);
    expect(byFace.get(0)!.hasMarginIssue).toBe(true);

    expect(byFace.get(1)!.safeMarginPathD).toBe('M -4 4 L 4 4 L 4 -4 L -4 -4 Z');
    expect(byFace.get(1)!.errorCount).toBe(0);
    expect(byFace.get(1)!.warningCount).toBe(0);
    expect(byFace.get(1)!.hasMarginIssue).toBe(false);

    expect(byFace.get(2)!.safeMarginPathD).toBe('');
    expect(byFace.get(2)!.errorCount).toBe(0);
    expect(byFace.get(2)!.warningCount).toBe(0);
    expect(byFace.get(2)!.hasMarginIssue).toBe(false);

    // Mismatched dieId report is ignored cleanly.
    const staleCards = buildFaceSheetCards(project, dieId, null, undefined, {
      ...report,
      dieId: 'other-die',
    });
    expect(staleCards[0]!.safeMarginPathD).toBe('');
    expect(staleCards[0]!.errorCount).toBe(0);
    expect(staleCards[0]!.hasMarginIssue).toBe(false);
  });
});
