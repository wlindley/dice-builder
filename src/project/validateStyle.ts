import { findBuiltinSymbol, type Indicator69Config } from '../vector';
import type {
  FaceContent,
  FontRef,
  PrintabilityThresholds,
  StyleConfig,
} from './types';
import {
  validateEdgeProfile,
  validateFinSupports,
  validatePartialFinSupports,
  validatePointCut,
} from './validateGeometryStyle';
import {
  type FieldValidator,
  asBoolean,
  asEnum,
  asFiniteNumber,
  asNonEmptyString,
  asNonNegativeNumber,
  asPositiveNumber,
  asRangeNumber,
  asRecord,
  asString,
  pickValidatedFields,
} from './validatePrimitives';

export {
  validateEdgeProfile,
  validateFinSupports,
  validatePartialFinSupports,
  validatePointCut,
};

const INDICATOR_STYLES = ['none', 'dot', 'underline'] as const;
const INDICATOR_PLACEMENTS = ['below', 'bottom-right'] as const;
const BLANK_FIT_MODES = ['snug', 'custom'] as const;

const PARTIAL_INDICATOR_SPECS: ReadonlyArray<readonly [string, FieldValidator]> = [
  ['style', (v, p) => asEnum(v, INDICATOR_STYLES, p)],
  ['placement', (v, p) => asEnum(v, INDICATOR_PLACEMENTS, p)],
  ['sizeMm', asPositiveNumber],
  ['widthMm', asPositiveNumber],
  ['offsetMm', asNonNegativeNumber],
  ['applyToD6D8', asBoolean],
];

export function validateFontRef(value: unknown, path: string): FontRef {
  const obj = asRecord(value, path);
  if (obj['kind'] === 'bundled') {
    return { kind: 'bundled', id: asNonEmptyString(obj['id'], `${path}.id`) };
  }
  if (obj['kind'] === 'embedded') {
    return { kind: 'embedded', assetId: asNonEmptyString(obj['assetId'], `${path}.assetId`) };
  }
  throw new Error(`${path}.kind must be "bundled" or "embedded"`);
}

export function validateFaceContent(value: unknown, path: string): FaceContent {
  const obj = asRecord(value, path);
  if (obj['kind'] === 'number') return { kind: 'number' };
  if (obj['kind'] === 'blank') return { kind: 'blank' };
  if (obj['kind'] === 'text') return { kind: 'text', value: asString(obj['value'], `${path}.value`) };
  if (obj['kind'] === 'symbol') {
    const symbolId = asNonEmptyString(obj['symbolId'], `${path}.symbolId`);
    findBuiltinSymbol(symbolId);
    return { kind: 'symbol', symbolId };
  }
  if (obj['kind'] === 'svg') {
    return { kind: 'svg', assetId: asNonEmptyString(obj['assetId'], `${path}.assetId`) };
  }
  throw new Error(`${path}.kind must be "number", "text", "symbol", "svg", or "blank"`);
}

export function validateIndicator69(value: unknown, path: string): Indicator69Config {
  const obj = asRecord(value, path);
  return {
    style: asEnum(obj['style'], INDICATOR_STYLES, `${path}.style`),
    placement: asEnum(obj['placement'], INDICATOR_PLACEMENTS, `${path}.placement`),
    sizeMm: asPositiveNumber(obj['sizeMm'], `${path}.sizeMm`),
    widthMm: asPositiveNumber(obj['widthMm'], `${path}.widthMm`),
    offsetMm: asNonNegativeNumber(obj['offsetMm'], `${path}.offsetMm`),
    applyToD6D8: asBoolean(obj['applyToD6D8'], `${path}.applyToD6D8`),
  };
}

export function validatePartialIndicator69(
  value: unknown,
  path: string,
): Partial<Indicator69Config> {
  return pickValidatedFields(asRecord(value, path), path, PARTIAL_INDICATOR_SPECS);
}

export function validatePrintability(value: unknown, path: string): PrintabilityThresholds {
  const obj = asRecord(value, path);
  return {
    minFeatureWidthMm: asPositiveNumber(obj['minFeatureWidthMm'], `${path}.minFeatureWidthMm`),
    minSafeMarginMm: asNonNegativeNumber(obj['minSafeMarginMm'], `${path}.minSafeMarginMm`),
    minWallThicknessMm: asPositiveNumber(obj['minWallThicknessMm'], `${path}.minWallThicknessMm`),
  };
}

export function validateStyleConfig(value: unknown): StyleConfig {
  const obj = asRecord(value, 'defaults');
  return {
    fontRef: validateFontRef(obj['fontRef'], 'defaults.fontRef'),
    engravingDepthMm: asPositiveNumber(obj['engravingDepthMm'], 'defaults.engravingDepthMm'),
    draftAngleDeg: asRangeNumber(obj['draftAngleDeg'], 0, 45, 'defaults.draftAngleDeg'),
    fontScale: asPositiveNumber(obj['fontScale'], 'defaults.fontScale'),
    twoDigitScale: asPositiveNumber(obj['twoDigitScale'], 'defaults.twoDigitScale'),
    letterSpacingEm: asFiniteNumber(obj['letterSpacingEm'], 'defaults.letterSpacingEm'),
    offsetXMm: asFiniteNumber(obj['offsetXMm'], 'defaults.offsetXMm'),
    offsetYMm: asFiniteNumber(obj['offsetYMm'], 'defaults.offsetYMm'),
    rotationDeg: asFiniteNumber(obj['rotationDeg'], 'defaults.rotationDeg'),
    indicator69: validateIndicator69(obj['indicator69'], 'defaults.indicator69'),
    edgeProfile: validateEdgeProfile(obj['edgeProfile'], 'defaults.edgeProfile'),
    pointCut: validatePointCut(obj['pointCut'], 'defaults.pointCut'),
    globalScaleFactor: asPositiveNumber(obj['globalScaleFactor'], 'defaults.globalScaleFactor'),
    // Older saved files without blankFitMode predate snug fitting and expect explicit custom wall thickness.
    blankFitMode:
      obj['blankFitMode'] === undefined
        ? 'custom'
        : asEnum(obj['blankFitMode'], BLANK_FIT_MODES, 'defaults.blankFitMode'),
    blankClearanceMm:
      obj['blankClearanceMm'] === undefined
        ? 0.2
        : asNonNegativeNumber(obj['blankClearanceMm'], 'defaults.blankClearanceMm'),
    blankWallThicknessMm: asPositiveNumber(obj['blankWallThicknessMm'], 'defaults.blankWallThicknessMm'),
    finSupports: validateFinSupports(obj['finSupports'], 'defaults.finSupports'),
    printability: validatePrintability(obj['printability'], 'defaults.printability'),
  };
}
