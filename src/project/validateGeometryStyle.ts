import type { EdgeProfile, PointCutConfig } from '../shapes';
import type { FinSupportConfig } from './types';
import {
  type FieldValidator,
  asBoolean,
  asEnum,
  asFiniteNumber,
  asNonEmptyStringArray,
  asNonNegativeNumber,
  asPositiveNumber,
  asRangeNumber,
  asRecord,
  pickValidatedFields,
} from './validatePrimitives';

const POINT_CUT_SCOPES = ['all', 'acute-tips-only', 'by-angle', 'by-group'] as const;
const BOTTOM_TIP_SUPPORTS = ['tapered-pin', 'none'] as const;

const PARTIAL_FIN_SPECS: ReadonlyArray<readonly [string, FieldValidator]> = [
  ['enabled', asBoolean],
  ['finDepthMm', asNonNegativeNumber],
  ['finThicknessMm', asPositiveNumber],
  ['tipClearanceMm', asNonNegativeNumber],
  ['bottomTipSupport', (v, p) => asEnum(v, BOTTOM_TIP_SUPPORTS, p)],
  ['tipContactDiameterMm', asPositiveNumber],
  ['tipBaseDiameterMm', asPositiveNumber],
  ['baseRaftEnabled', asBoolean],
  ['baseRaftThicknessMm', asNonNegativeNumber],
  ['baseRaftMarginMm', asNonNegativeNumber],
];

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

/** Validates fin support settings, defaulting new fields for backwards compatibility with older files. */
export function validateFinSupports(value: unknown, path: string): FinSupportConfig {
  const obj = asRecord(value, path);
  return {
    enabled: asBoolean(obj['enabled'], `${path}.enabled`),
    finDepthMm: asNonNegativeNumber(obj['finDepthMm'], `${path}.finDepthMm`),
    finThicknessMm: asPositiveNumber(obj['finThicknessMm'], `${path}.finThicknessMm`),
    tipClearanceMm: asNonNegativeNumber(obj['tipClearanceMm'], `${path}.tipClearanceMm`),
    bottomTipSupport:
      obj['bottomTipSupport'] === undefined
        ? 'tapered-pin'
        : asEnum(obj['bottomTipSupport'], BOTTOM_TIP_SUPPORTS, `${path}.bottomTipSupport`),
    tipContactDiameterMm:
      obj['tipContactDiameterMm'] === undefined
        ? 0.45
        : asPositiveNumber(obj['tipContactDiameterMm'], `${path}.tipContactDiameterMm`),
    tipBaseDiameterMm:
      obj['tipBaseDiameterMm'] === undefined
        ? 1.6
        : asPositiveNumber(obj['tipBaseDiameterMm'], `${path}.tipBaseDiameterMm`),
    baseRaftEnabled:
      obj['baseRaftEnabled'] === undefined
        ? false
        : asBoolean(obj['baseRaftEnabled'], `${path}.baseRaftEnabled`),
    baseRaftThicknessMm:
      obj['baseRaftThicknessMm'] === undefined
        ? 0.5
        : asNonNegativeNumber(obj['baseRaftThicknessMm'], `${path}.baseRaftThicknessMm`),
    baseRaftMarginMm:
      obj['baseRaftMarginMm'] === undefined
        ? 1.2
        : asNonNegativeNumber(obj['baseRaftMarginMm'], `${path}.baseRaftMarginMm`),
  };
}

export function validatePartialFinSupports(value: unknown, path: string): Partial<FinSupportConfig> {
  return pickValidatedFields(asRecord(value, path), path, PARTIAL_FIN_SPECS);
}
