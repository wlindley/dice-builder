import {
  type DieShape,
  type ShapeRegistry,
  defaultShapeRegistry,
} from '../shapes';
import { shouldShowIndicator69 } from '../vector';
import type {
  DiceProject,
  DieConfig,
  FaceContent,
  ResolvedDieConfig,
  ResolvedFaceConfig,
} from './types';
import { assertValidFaceIndex, findDieOrThrow } from './updates';

export {
  type DefaultsPatch,
  type DiePatch,
  updateProjectDefaults,
  updateDie,
  updateFaceOverride,
  clearFaceOverride,
  addDieToProject,
  removeDieFromProject,
} from './updates';

function resolveShapeParams(
  shape: DieShape,
  params: Readonly<Record<string, number>>,
): Readonly<Record<string, number>> {
  const resolved: Record<string, number> = {};
  for (const spec of shape.parameterSpecs) {
    resolved[spec.key] = params[spec.key] ?? spec.defaultValue;
  }
  return { ...resolved, ...params };
}

function resolveFaceText(content: FaceContent, defaultText: string): string {
  if (content.kind === 'number') {
    return defaultText;
  }
  return content.kind === 'text' ? content.value : '';
}

function computeMaxDieDepthMm(
  shape: DieShape,
  die: DieConfig,
  dieEngravingDepthMm: number,
): number {
  let allBlank = shape.faceCount > 0;
  for (let i = 0; i < shape.faceCount; i++) {
    if (die.faces[String(i)]?.content?.kind !== 'blank') {
      allBlank = false;
      break;
    }
  }
  if (allBlank) return 0;
  let maxDepth = dieEngravingDepthMm;
  for (const face of Object.values(die.faces)) {
    if (face.content?.kind !== 'blank' && face.depthMm !== undefined) {
      maxDepth = Math.max(maxDepth, face.depthMm);
    }
  }
  return maxDepth;
}

/** Resolves effective die styling and size (Set defaults <- Die overrides). */
export function resolveDieConfig(
  project: DiceProject,
  dieId: string,
  registry: ShapeRegistry = defaultShapeRegistry,
): ResolvedDieConfig {
  const die = findDieOrThrow(project, dieId);
  const shape = registry.byId(die.shapeId);
  const defaults = project.defaults;
  const ov = die.styleOverrides;
  const engravingDepthMm = ov.engravingDepthMm ?? defaults.engravingDepthMm;
  const maxDieDepthMm = computeMaxDieDepthMm(shape, die, engravingDepthMm);
  // Round snug thickness to 1e-6 mm so decimal sums like 1.4 + 0.2 match exact values.
  const effectiveBlankWallThicknessMm =
    defaults.blankFitMode === 'snug'
      ? Math.round((maxDieDepthMm + defaults.blankClearanceMm) * 1e6) / 1e6
      : defaults.blankWallThicknessMm;
  return {
    id: die.id,
    label: die.label,
    shapeId: die.shapeId,
    baseSizeMm: die.sizeMm,
    effectiveSizeMm: die.sizeMm * defaults.globalScaleFactor,
    shapeParams: resolveShapeParams(shape, die.shapeParams),
    layoutPresetId: die.layoutPresetId,
    hasSixAndNine: shape.hasSixAndNine,
    fontRef: ov.fontRef ?? defaults.fontRef,
    engravingDepthMm,
    draftAngleDeg: ov.draftAngleDeg ?? defaults.draftAngleDeg,
    fontScale: ov.fontScale ?? defaults.fontScale,
    twoDigitScale: ov.twoDigitScale ?? defaults.twoDigitScale,
    letterSpacingEm: ov.letterSpacingEm ?? defaults.letterSpacingEm,
    offsetXMm: ov.offsetXMm ?? defaults.offsetXMm,
    offsetYMm: ov.offsetYMm ?? defaults.offsetYMm,
    rotationDeg: ov.rotationDeg ?? defaults.rotationDeg,
    indicator69: { ...defaults.indicator69, ...ov.indicator69 },
    edgeProfile: ov.edgeProfile ?? defaults.edgeProfile,
    pointCut: ov.pointCut ?? defaults.pointCut,
    globalScaleFactor: defaults.globalScaleFactor,
    blankFitMode: defaults.blankFitMode,
    blankClearanceMm: defaults.blankClearanceMm,
    blankWallThicknessMm: defaults.blankWallThicknessMm,
    effectiveBlankWallThicknessMm,
    finSupports: { ...defaults.finSupports, ...ov.finSupports },
    printability: defaults.printability,
  };
}

/** Resolves effective face configuration (Set <- Die <- Face). */
export function resolveFaceConfig(
  project: DiceProject,
  dieId: string,
  faceIndex: number,
  defaultText: string,
  registry: ShapeRegistry = defaultShapeRegistry,
): ResolvedFaceConfig {
  assertValidFaceIndex(faceIndex);
  const die = findDieOrThrow(project, dieId);
  const resolvedDie = resolveDieConfig(project, dieId, registry);
  const ov = die.faces[String(faceIndex)];
  const content: FaceContent = ov?.content ?? { kind: 'number' };
  const text = resolveFaceText(content, defaultText);
  const isTextual = content.kind === 'number' || content.kind === 'text';
  const showIndicator69 = isTextual
    ? (ov?.showIndicator69 ??
      shouldShowIndicator69(text, resolvedDie.hasSixAndNine, resolvedDie.indicator69))
    : false;
  return {
    faceIndex,
    content,
    text,
    fontRef: ov?.fontRef ?? resolvedDie.fontRef,
    depthMm: ov?.depthMm ?? resolvedDie.engravingDepthMm,
    draftAngleDeg: ov?.draftAngleDeg ?? resolvedDie.draftAngleDeg,
    scale: ov?.scale ?? resolvedDie.fontScale,
    twoDigitScale: resolvedDie.twoDigitScale,
    letterSpacingEm: ov?.letterSpacingEm ?? resolvedDie.letterSpacingEm,
    offsetXMm: ov?.offsetXMm ?? resolvedDie.offsetXMm,
    offsetYMm: ov?.offsetYMm ?? resolvedDie.offsetYMm,
    rotationDeg: ov?.rotationDeg ?? resolvedDie.rotationDeg,
    indicator69: resolvedDie.indicator69,
    showIndicator69,
  };
}
