import type { Polygon2D } from '../math';
import {
  type DiceProject,
  type FaceContent,
  type FontRef,
  type ResolvedDieConfig,
  type ResolvedFaceConfig,
  resolveDieConfig,
  resolveFaceConfig,
} from '../project';
import { type FaceSpec, type ShapeRegistry, defaultShapeRegistry } from '../shapes';
import {
  type ParsedFont,
  type VectorArtwork2D,
  buildBuiltinSymbolArtwork,
  parseSvgToArtwork,
} from '../vector';
import { computeMinEdgeDistanceMm, transformArtworkToFace2D } from './artworkMetrics';
import { checkFaceFeatures, checkSafeMargin, checkThinWall } from './issueChecks';
import { insetConvexPolygon2D } from './polygonInset';
import type {
  AnalysisFontResolver,
  DieAnalysisReport,
  FaceAnalysisSummary,
  PrintabilityIssue,
} from './types';

interface ArtworkRequest {
  readonly project: DiceProject;
  readonly faceConfig: ResolvedFaceConfig;
  readonly targetHeightMm: number;
  readonly resolveFont: AnalysisFontResolver;
}

type ArtworkBuilder = (req: ArtworkRequest) => VectorArtwork2D | null;

function createMemoizedFonts(resolveFont: AnalysisFontResolver): AnalysisFontResolver {
  const cache = new Map<string, ParsedFont>();
  return (ref: FontRef): ParsedFont => {
    const key = ref.kind === 'bundled' ? `bundled:${ref.id}` : `embedded:${ref.assetId}`;
    const hit = cache.get(key);
    if (hit) {
      return hit;
    }
    const font = resolveFont(ref);
    cache.set(key, font);
    return font;
  };
}

function buildTextArtwork(req: ArtworkRequest): VectorArtwork2D {
  const { faceConfig, targetHeightMm, resolveFont } = req;
  return resolveFont(faceConfig.fontRef).buildTextArtwork({
    text: faceConfig.text,
    targetHeightMm,
    letterSpacingEm: faceConfig.letterSpacingEm,
    twoDigitScale: faceConfig.twoDigitScale,
    indicator: faceConfig.indicator69,
    showIndicator: faceConfig.showIndicator69,
    quality: 'preview',
  });
}

function buildSymbolArtwork(req: ArtworkRequest): VectorArtwork2D {
  const { content } = req.faceConfig;
  if (content.kind !== 'symbol') {
    throw new Error(`Expected symbol content, got "${content.kind}"`);
  }
  return buildBuiltinSymbolArtwork(content.symbolId, req.targetHeightMm, 'preview');
}

function buildSvgArtwork(req: ArtworkRequest): VectorArtwork2D {
  const { content, faceIndex } = req.faceConfig;
  if (content.kind !== 'svg') {
    throw new Error(`Expected svg content, got "${content.kind}"`);
  }
  const asset = req.project.assets.svgs[content.assetId];
  if (!asset) {
    throw new Error(`Missing embedded SVG asset "${content.assetId}" for face ${faceIndex}`);
  }
  return parseSvgToArtwork(asset.sourceXml, req.targetHeightMm, 'preview');
}

const ARTWORK_BUILDERS: Readonly<Record<FaceContent['kind'], ArtworkBuilder>> = {
  blank: () => null,
  number: buildTextArtwork,
  text: buildTextArtwork,
  symbol: buildSymbolArtwork,
  svg: buildSvgArtwork,
};

function analyzeFace(
  project: DiceProject,
  resolvedDie: ResolvedDieConfig,
  faceSpec: FaceSpec,
  resolveFont: AnalysisFontResolver,
  registry: ShapeRegistry,
): FaceAnalysisSummary {
  const thresholds = resolvedDie.printability;
  const safeMarginPolygon2D = insetConvexPolygon2D(faceSpec.boundary2D, thresholds.minSafeMarginMm);
  const placed: Polygon2D[] = [];
  let faceDepthMm = resolvedDie.engravingDepthMm;
  let hasNonBlank = false;

  for (const slot of faceSpec.slots) {
    const cfg = resolveFaceConfig(project, resolvedDie.id, faceSpec.faceIndex, slot.defaultValue, registry);
    faceDepthMm = cfg.depthMm;
    const artwork = ARTWORK_BUILDERS[cfg.content.kind]({
      project,
      faceConfig: cfg,
      targetHeightMm: slot.maxRadiusMm * 2 * cfg.scale,
      resolveFont,
    });
    if (artwork && artwork.polygons.length > 0) {
      hasNonBlank = true;
      placed.push(...transformArtworkToFace2D(artwork, slot, cfg.offsetXMm, cfg.offsetYMm, cfg.rotationDeg));
    }
  }

  const issues: PrintabilityIssue[] = [];
  if (hasNonBlank && faceDepthMm !== resolvedDie.engravingDepthMm) {
    const wallIssue = checkThinWall(resolvedDie.id, resolvedDie.effectiveSizeMm, faceDepthMm, thresholds.minWallThicknessMm, faceSpec.faceIndex);
    if (wallIssue) issues.push(wallIssue);
  }
  const minEdgeDistanceMm = computeMinEdgeDistanceMm(placed, faceSpec.boundary2D);
  if (minEdgeDistanceMm !== null) {
    const marginIssue = checkSafeMargin(resolvedDie.id, faceSpec.faceIndex, minEdgeDistanceMm, thresholds.minSafeMarginMm);
    if (marginIssue) issues.push(marginIssue);
    issues.push(...checkFaceFeatures(resolvedDie.id, faceSpec.faceIndex, placed, faceDepthMm, thresholds));
  }
  return { faceIndex: faceSpec.faceIndex, safeMarginPolygon2D, minEdgeDistanceMm, issues: Object.freeze(issues) };
}

/** Evaluates resin printability, safe margins, fragile islands, thin strokes, and wall thickness. */
export function analyzeDiePrintability(
  project: DiceProject,
  dieId: string,
  resolveFont: AnalysisFontResolver,
  registry: ShapeRegistry = defaultShapeRegistry,
): DieAnalysisReport {
  const resolvedDie = resolveDieConfig(project, dieId, registry);
  const spec = registry.byId(resolvedDie.shapeId).build(
    resolvedDie.effectiveSizeMm,
    resolvedDie.shapeParams,
    resolvedDie.layoutPresetId,
  );
  const memoizedFonts = createMemoizedFonts(resolveFont);
  const issues: PrintabilityIssue[] = [];
  const dieWall = checkThinWall(
    dieId,
    resolvedDie.effectiveSizeMm,
    resolvedDie.engravingDepthMm,
    resolvedDie.printability.minWallThicknessMm,
  );
  if (dieWall) issues.push(dieWall);

  const faces = spec.faces.map((face) => analyzeFace(project, resolvedDie, face, memoizedFonts, registry));
  for (const face of faces) {
    issues.push(...face.issues);
  }
  let errorCount = 0;
  let warningCount = 0;
  for (const issue of issues) {
    if (issue.severity === 'error') errorCount++;
    else warningCount++;
  }
  return { dieId, faces: Object.freeze(faces), issues: Object.freeze(issues), errorCount, warningCount };
}
