import type { DieAnalysisReport, FaceAnalysisSummary } from '../../analysis';
import type { FontResolver } from '../../geometry';
import { BoundingBox2D } from '../../math';
import { type DiceProject, resolveDieConfig } from '../../project';
import { type FaceSpec, type ShapeRegistry, defaultShapeRegistry } from '../../shapes';
import { ringToSvgPathD } from '../../vector';
import { getDieFaceDescriptors } from '../faceSummary';
import {
  type FaceSlotSvgLayer,
  buildSlotSvgLayer,
  formatSlotSvgTransform,
  formatSvgCoord,
} from './faceSlotArtwork';

export { type FaceSlotSvgLayer, formatSlotSvgTransform };

const VIEWBOX_PADDING_FACTOR = 1.18;
const CROSSHAIR_RATIO = 0.32;

export interface FaceCardSvgData {
  readonly faceIndex: number;
  readonly displayLabel: string;
  readonly hasOverride: boolean;
  readonly viewBox: string;
  readonly boundaryPathD: string;
  readonly safeMarginPathD: string;
  readonly inscribedRadiusMm: number;
  readonly crosshairArmMm: number;
  readonly strokeScale: number;
  readonly slotLayers: readonly FaceSlotSvgLayer[];
  readonly errorCount: number;
  readonly warningCount: number;
  readonly hasMarginIssue: boolean;
}

export type FaceSheetCard = FaceCardSvgData;

function computeFaceBounds(face: FaceSpec): { readonly viewBox: string; readonly maxExtent: number } {
  const box = BoundingBox2D.fromPoints(face.boundary2D);
  const center = box.center;
  const maxExtent = Math.max(box.width * 0.5, box.height * 0.5, face.inscribedRadiusMm, 1);
  const half = maxExtent * VIEWBOX_PADDING_FACTOR;
  const minX = formatSvgCoord(center.x - half);
  const minY = formatSvgCoord(-center.y - half);
  const size = formatSvgCoord(half * 2);
  return { viewBox: `${minX} ${minY} ${size} ${size}`, maxExtent };
}

function summarizeFaceAnalysis(faceSummary: FaceAnalysisSummary | undefined): {
  readonly safeMarginPathD: string;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly hasMarginIssue: boolean;
} {
  if (!faceSummary) {
    return { safeMarginPathD: '', errorCount: 0, warningCount: 0, hasMarginIssue: false };
  }
  const safeMarginPathD =
    faceSummary.safeMarginPolygon2D.length >= 3
      ? ringToSvgPathD(faceSummary.safeMarginPolygon2D)
      : '';
  let errorCount = 0;
  let warningCount = 0;
  let hasMarginIssue = false;
  for (const issue of faceSummary.issues) {
    if (issue.severity === 'error') errorCount += 1;
    else if (issue.severity === 'warning') warningCount += 1;
    if (issue.code === 'SAFE_MARGIN') hasMarginIssue = true;
  }
  return { safeMarginPathD, errorCount, warningCount, hasMarginIssue };
}

/** Builds precomputed SVG geometry & artwork layers for every face of `dieId` in numeric order. */
export function buildFaceSheetCards(
  project: DiceProject,
  dieId: string,
  resolveFont: FontResolver | null,
  registry: ShapeRegistry = defaultShapeRegistry,
  analysisReport?: DieAnalysisReport | null,
): readonly FaceCardSvgData[] {
  const descriptors = getDieFaceDescriptors(project, dieId, registry);
  if (descriptors.length === 0) return [];

  const resolved = resolveDieConfig(project, dieId, registry);
  const spec = registry
    .byId(resolved.shapeId)
    .build(resolved.effectiveSizeMm, resolved.shapeParams, resolved.layoutPresetId);
  const faceByIndex = new Map(spec.faces.map((face) => [face.faceIndex, face]));
  const matchingReport = analysisReport?.dieId === dieId ? analysisReport : null;
  const analysisByFace = new Map(
    matchingReport?.faces.map((summary) => [summary.faceIndex, summary]) ?? [],
  );

  const cards: FaceCardSvgData[] = [];
  for (const desc of descriptors) {
    const face = faceByIndex.get(desc.faceIndex);
    if (!face) continue;
    const { viewBox, maxExtent } = computeFaceBounds(face);
    const slotLayers = face.slots
      .map((slot) => buildSlotSvgLayer(project, dieId, face, slot, resolveFont, registry))
      .filter((layer): layer is FaceSlotSvgLayer => layer !== null);
    const analysis = summarizeFaceAnalysis(analysisByFace.get(desc.faceIndex));
    cards.push({
      faceIndex: desc.faceIndex,
      displayLabel: desc.displayLabel,
      hasOverride: desc.hasOverride,
      viewBox,
      boundaryPathD: ringToSvgPathD(face.boundary2D),
      safeMarginPathD: analysis.safeMarginPathD,
      inscribedRadiusMm: face.inscribedRadiusMm,
      crosshairArmMm: face.inscribedRadiusMm * CROSSHAIR_RATIO,
      strokeScale: maxExtent * 0.015,
      slotLayers,
      errorCount: analysis.errorCount,
      warningCount: analysis.warningCount,
      hasMarginIssue: analysis.hasMarginIssue,
    });
  }
  return cards;
}
