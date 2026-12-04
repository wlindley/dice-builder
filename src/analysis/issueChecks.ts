import type { Polygon2D } from '../math';
import type { PrintabilityThresholds } from '../project';
import {
  measureFragileIslands,
  measureMinStrokeWidthMm,
} from './artworkMetrics';
import type { PrintabilityIssue } from './types';

const SAFE_MARGIN_ERROR_MM = 0.25;
const THIN_WALL_WARN_MULTIPLIER = 1.25;
const ISLAND_MAX_ASPECT = 2.5;
const BLANK_CLEARANCE_WARN_MM = 0.1;

/** Computes blank-to-engraving clearance rounded to 1e-6 mm to avoid IEEE-754 boundary noise. */
export function computeBlankClearanceMm(blankWallThicknessMm: number, maxEngravingDepthMm: number): number {
  const rounded = Math.round((blankWallThicknessMm - maxEngravingDepthMm) * 1e6) / 1e6;
  return rounded === 0 ? 0 : rounded;
}

/** Evaluates insert-blank wall inset against deepest face engraving to prevent mold collisions. */
export function checkBlankFit(
  dieId: string,
  blankWallThicknessMm: number,
  maxEngravingDepthMm: number,
  blankClearanceMm: number,
): PrintabilityIssue | null {
  if (maxEngravingDepthMm <= 0) return null;
  if (blankClearanceMm <= 0) {
    return {
      severity: 'error',
      code: 'BLANK_FIT',
      dieId,
      message: `Blank inset (${blankWallThicknessMm.toFixed(2)} mm) <= deepest engraving (${maxEngravingDepthMm.toFixed(2)} mm); blank collides with silicone numbers in the mold`,
      measuredMm: blankClearanceMm,
      thresholdMm: BLANK_CLEARANCE_WARN_MM,
    };
  }
  if (blankClearanceMm < BLANK_CLEARANCE_WARN_MM) {
    return {
      severity: 'warning',
      code: 'BLANK_FIT',
      dieId,
      message: `Blank clearance past recessed numbers (${blankClearanceMm.toFixed(2)} mm) is very tight (< 0.10 mm)`,
      measuredMm: blankClearanceMm,
      thresholdMm: BLANK_CLEARANCE_WARN_MM,
    };
  }
  return null;
}

/** Evaluates remaining wall thickness against minWallThicknessMm (error) and 1.25x (warning). */
export function checkThinWall(
  dieId: string,
  effectiveSizeMm: number,
  depthMm: number,
  minWallMm: number,
  faceIndex?: number,
): PrintabilityIssue | null {
  const wallMm = effectiveSizeMm - 2 * depthMm;
  const warnLimitMm = minWallMm * THIN_WALL_WARN_MULTIPLIER;
  if (wallMm < minWallMm) {
    return {
      severity: 'error',
      code: 'THIN_WALL',
      dieId,
      ...(faceIndex !== undefined ? { faceIndex } : {}),
      message: `Remaining wall (${wallMm.toFixed(2)} mm) is below minimum ${minWallMm.toFixed(2)} mm`,
      measuredMm: wallMm,
      thresholdMm: minWallMm,
    };
  }
  if (wallMm < warnLimitMm) {
    return {
      severity: 'warning',
      code: 'THIN_WALL',
      dieId,
      ...(faceIndex !== undefined ? { faceIndex } : {}),
      message: `Remaining wall (${wallMm.toFixed(2)} mm) is close to minimum ${minWallMm.toFixed(2)} mm`,
      measuredMm: wallMm,
      thresholdMm: warnLimitMm,
    };
  }
  return null;
}

/** Evaluates minimum face-edge clearance against critical 0.25 mm error and safe-margin warning. */
export function checkSafeMargin(
  dieId: string,
  faceIndex: number,
  minEdgeDist: number,
  minSafeMarginMm: number,
): PrintabilityIssue | null {
  if (minEdgeDist < SAFE_MARGIN_ERROR_MM) {
    return {
      severity: 'error',
      code: 'SAFE_MARGIN',
      dieId,
      faceIndex,
      message: `Artwork edge clearance (${minEdgeDist.toFixed(2)} mm) is below critical ${SAFE_MARGIN_ERROR_MM.toFixed(2)} mm`,
      measuredMm: minEdgeDist,
      thresholdMm: SAFE_MARGIN_ERROR_MM,
    };
  }
  if (minEdgeDist < minSafeMarginMm) {
    return {
      severity: 'warning',
      code: 'SAFE_MARGIN',
      dieId,
      faceIndex,
      message: `Artwork edge clearance (${minEdgeDist.toFixed(2)} mm) is below safe margin ${minSafeMarginMm.toFixed(2)} mm`,
      measuredMm: minEdgeDist,
      thresholdMm: minSafeMarginMm,
    };
  }
  return null;
}

/** Evaluates enclosed silicone islands and thin glyph/SVG strokes for a single face. */
export function checkFaceFeatures(
  dieId: string,
  faceIndex: number,
  polygons: readonly Polygon2D[],
  depthMm: number,
  thresholds: PrintabilityThresholds,
): PrintabilityIssue[] {
  const issues: PrintabilityIssue[] = [];
  for (const island of measureFragileIslands(polygons, depthMm, thresholds.minFeatureWidthMm)) {
    const thresholdMm = island.reason === 'width' ? thresholds.minFeatureWidthMm : depthMm / ISLAND_MAX_ASPECT;
    issues.push({
      severity: 'warning',
      code: 'FRAGILE_ISLAND',
      dieId,
      faceIndex,
      message:
        island.reason === 'width'
          ? `Enclosed island diameter (${island.diameterMm.toFixed(2)} mm) is below ${thresholds.minFeatureWidthMm.toFixed(2)} mm`
          : `Silicone island aspect ratio (${island.aspectRatio.toFixed(2)}:1) exceeds ${ISLAND_MAX_ASPECT}:1`,
      measuredMm: island.diameterMm,
      thresholdMm,
    });
  }
  const minStroke = measureMinStrokeWidthMm(polygons);
  if (minStroke !== null && minStroke < thresholds.minFeatureWidthMm) {
    issues.push({
      severity: 'warning',
      code: 'THIN_STROKE',
      dieId,
      faceIndex,
      message: `Minimum stroke width (${minStroke.toFixed(2)} mm) is below ${thresholds.minFeatureWidthMm.toFixed(2)} mm`,
      measuredMm: minStroke,
      thresholdMm: thresholds.minFeatureWidthMm,
    });
  }
  return issues;
}
