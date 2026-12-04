import type { EdgeProfile, PointCutConfig } from '../shapes';
import { findBuiltinSymbol, type Indicator69Config } from '../vector';
import type {
  FaceContent,
  FinSupportConfig,
  FontRef,
  PrintabilityThresholds,
  StyleConfig,
} from './types';
import {
  type FieldValidator,
  asBoolean,
  asEnum,
  asFiniteNumber,
  asNonEmptyString,
  asNonEmptyStringArray,
  asNonNegativeNumber,
  asPositiveNumber,
  asRangeNumber,
  asRecord,
  asString,
  pickValidatedFields,
} from './validatePrimitives';

const INDICATOR_STYLES = ['none', 'dot', 'underline'] as const;
const INDICATOR_PLACEMENTS = ['below', 'bottom-right'] as const;
const POINT_CUT_SCOPES = ['all', 'acute-tips-only', 'by-angle', 'by-group'] as const;

const PARTIAL_INDICATOR_SPECS: ReadonlyArray<readonly [string, FieldValidator]> = [
  ['style', (v, p) => asEnum(v, INDICATOR_STYLES, p)],
  ['placement', (v, p) => asEnum(v, INDICATOR_PLACEMENTS, p)],
  ['sizeMm', asPositiveNumber],
  ['widthMm', asPositiveNumber],
  ['offsetMm', asNonNegativeNumber],
  ['applyToD6D8', asBoolean],
];

const PARTIAL_FIN_SPECS: ReadonlyArray<readonly [string, FieldValidator]> = [
  ['enabled', asBoolean],
  ['finDepthMm', asNonNegativeNumber],
  ['finThicknessMm', asPositiveNumber],
  ['tipClearanceMm', asNonNegativeNumber],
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

export function validateEdgeProfile(value: unknown, path: string): EdgeProfile {
  const obj = asRecord(value, path);
  if (obj['kind'] === 'sharp') return { kind: 'sharp' };
  if (obj['kind'] === 'chamfer') return { kind: 'chamfer', widthMm: asPositiveNumber(obj['widthMm'], `${path}.widthMm`) };
  if (obj['kind'] === 'round') {
    const segments = asFiniteNumber(obj['segments'], `${path}.segments`);
    if (!Number.isInteger(segments) || segments < 1) throw new Error(`${path}.segments must be an integer >= 1`);
    return { kind: 'round', radiusMm: asPositiveNumber(obj['radiusMm'], `${path}.radiusMm`), segments };
  }
  throw new Error(`${path}.kind must be "sharp", "chamfer", or "round"`);
}

export function validatePointCut(value: unknown, path: string): PointCutConfig {
  const obj = asRecord(value, path);
  if (obj['kind'] === 'none') return { kind: 'none' };
  if (obj['kind'] === 'flat') {
    const scope = asEnum(obj['scope'], POINT_CUT_SCOPES, `${path}.scope`);
    const cutDepthMm = asPositiveNumber(obj['cutDepthMm'], `${path}.cutDepthMm`);
    const maxAngle = obj['maxApexAngleDeg'];
    const rawGroups = obj['groups'];
    return {
      kind: 'flat',
      cutDepthMm,
      scope,
      ...(maxAngle !== undefined ? { maxApexAngleDeg: asRangeNumber(maxAngle, 1e-6, 179.999999, `${path}.maxApexAngleDeg`) } : {}),
      ...(rawGroups !== undefined ? { groups: asNonEmptyStringArray(rawGroups, `${path}.groups`) } : {}),
    };
  }
  throw new Error(`${path}.kind must be "none" or "flat"`);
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

export function validateFinSupports(value: unknown, path: string): FinSupportConfig {
  const obj = asRecord(value, path);
  return {
    enabled: asBoolean(obj['enabled'], `${path}.enabled`),
    finDepthMm: asNonNegativeNumber(obj['finDepthMm'], `${path}.finDepthMm`),
    finThicknessMm: asPositiveNumber(obj['finThicknessMm'], `${path}.finThicknessMm`),
    tipClearanceMm: asNonNegativeNumber(obj['tipClearanceMm'], `${path}.tipClearanceMm`),
  };
}

export function validatePartialFinSupports(value: unknown, path: string): Partial<FinSupportConfig> {
  return pickValidatedFields(asRecord(value, path), path, PARTIAL_FIN_SPECS);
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
    blankWallThicknessMm: asPositiveNumber(obj['blankWallThicknessMm'], 'defaults.blankWallThicknessMm'),
    finSupports: validateFinSupports(obj['finSupports'], 'defaults.finSupports'),
    printability: validatePrintability(obj['printability'], 'defaults.printability'),
  };
}
