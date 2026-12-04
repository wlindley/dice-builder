import type { ShapeRegistry } from '../shapes';
import {
  type DiceProject,
  type DieConfig,
  type EmbeddedFontAsset,
  type EmbeddedSvgAsset,
  type FaceOverride,
  type PartialStyleOverrides,
  type ProjectAssets,
  type ProjectMetadata,
  SCHEMA_VERSION,
} from './types';
import {
  type FieldValidator,
  type JsonRecord,
  asBoolean,
  asEnum,
  asFiniteNumber,
  asNonEmptyString,
  asPositiveNumber,
  asRangeNumber,
  asRecord,
  asString,
  pickValidatedFields,
} from './validatePrimitives';
import {
  validateEdgeProfile,
  validateFaceContent,
  validateFontRef,
  validatePartialFinSupports,
  validatePartialIndicator69,
  validatePointCut,
  validateStyleConfig,
} from './validateStyle';

const FONT_FORMATS = ['ttf', 'otf', 'woff'] as const;
const asDraftAngle = (v: unknown, p: string): number => asRangeNumber(v, 0, 45, p);

const PARTIAL_OVERRIDE_SPECS: ReadonlyArray<readonly [string, FieldValidator]> = [
  ['fontRef', validateFontRef],
  ['engravingDepthMm', asPositiveNumber],
  ['draftAngleDeg', asDraftAngle],
  ['fontScale', asPositiveNumber],
  ['twoDigitScale', asPositiveNumber],
  ['letterSpacingEm', asFiniteNumber],
  ['offsetXMm', asFiniteNumber],
  ['offsetYMm', asFiniteNumber],
  ['rotationDeg', asFiniteNumber],
  ['indicator69', validatePartialIndicator69],
  ['edgeProfile', validateEdgeProfile],
  ['pointCut', validatePointCut],
  ['finSupports', validatePartialFinSupports],
];

const FACE_OVERRIDE_SPECS: ReadonlyArray<readonly [string, FieldValidator]> = [
  ['content', validateFaceContent],
  ['fontRef', validateFontRef],
  ['depthMm', asPositiveNumber],
  ['draftAngleDeg', asDraftAngle],
  ['scale', asPositiveNumber],
  ['offsetXMm', asFiniteNumber],
  ['offsetYMm', asFiniteNumber],
  ['rotationDeg', asFiniteNumber],
  ['letterSpacingEm', asFiniteNumber],
  ['showIndicator69', asBoolean],
];

function validateMetadata(value: unknown): ProjectMetadata {
  const obj = asRecord(value, 'metadata');
  return {
    name: asNonEmptyString(obj['name'], 'metadata.name'),
    description: asString(obj['description'], 'metadata.description'),
  };
}

function validateAssets(value: unknown): ProjectAssets {
  const obj = asRecord(value, 'assets');
  const fonts: Record<string, EmbeddedFontAsset> = {};
  for (const [key, item] of Object.entries(asRecord(obj['fonts'], 'assets.fonts'))) {
    const f = asRecord(item, `assets.fonts.${key}`);
    fonts[key] = {
      familyName: asNonEmptyString(f['familyName'], `assets.fonts.${key}.familyName`),
      format: asEnum(f['format'], FONT_FORMATS, `assets.fonts.${key}.format`),
      base64: asNonEmptyString(f['base64'], `assets.fonts.${key}.base64`),
      sha256: asNonEmptyString(f['sha256'], `assets.fonts.${key}.sha256`),
    };
  }
  const svgs: Record<string, EmbeddedSvgAsset> = {};
  for (const [key, item] of Object.entries(asRecord(obj['svgs'], 'assets.svgs'))) {
    const s = asRecord(item, `assets.svgs.${key}`);
    svgs[key] = {
      name: asNonEmptyString(s['name'], `assets.svgs.${key}.name`),
      sourceXml: asNonEmptyString(s['sourceXml'], `assets.svgs.${key}.sourceXml`),
    };
  }
  return { fonts, svgs };
}

function assertSvgAssetRefsExist(dice: readonly DieConfig[], svgs: ProjectAssets['svgs']): void {
  for (let i = 0; i < dice.length; i++) {
    for (const [key, face] of Object.entries(dice[i]!.faces)) {
      if (face.content?.kind === 'svg' && !Object.prototype.hasOwnProperty.call(svgs, face.content.assetId)) {
        throw new Error(`dice[${i}].faces.${key}.content.assetId "${face.content.assetId}" references missing SVG asset`);
      }
    }
  }
}

function validateDie(raw: unknown, index: number, registry: ShapeRegistry): DieConfig {
  const path = `dice[${index}]`;
  const obj = asRecord(raw, path);
  const id = asNonEmptyString(obj['id'], `${path}.id`);
  const shapeId = asNonEmptyString(obj['shapeId'], `${path}.shapeId`);
  const shape = registry.byId(shapeId);
  const layoutPresetId = asNonEmptyString(obj['layoutPresetId'], `${path}.layoutPresetId`);
  if (!shape.layoutPresets.some((preset) => preset.id === layoutPresetId)) {
    throw new Error(`${path}.layoutPresetId "${layoutPresetId}" is unknown for shape "${shapeId}"`);
  }
  const shapeParams: Record<string, number> = {};
  for (const [k, v] of Object.entries(asRecord(obj['shapeParams'], `${path}.shapeParams`))) {
    shapeParams[k] = asFiniteNumber(v, `${path}.shapeParams.${k}`);
  }
  const faces: Record<string, FaceOverride> = {};
  for (const [key, faceVal] of Object.entries(asRecord(obj['faces'], `${path}.faces`))) {
    const n = Number(key);
    if (String(n) !== key || !Number.isInteger(n) || n < 0) {
      throw new Error(`Invalid face key "${key}" in ${path}.faces: must be a non-negative integer`);
    }
    faces[key] = pickValidatedFields(asRecord(faceVal, `${path}.faces.${key}`), `${path}.faces.${key}`, FACE_OVERRIDE_SPECS) as FaceOverride;
  }
  return {
    id,
    label: asString(obj['label'], `${path}.label`),
    shapeId,
    sizeMm: asPositiveNumber(obj['sizeMm'], `${path}.sizeMm`),
    shapeParams,
    layoutPresetId,
    styleOverrides: pickValidatedFields(asRecord(obj['styleOverrides'], `${path}.styleOverrides`), `${path}.styleOverrides`, PARTIAL_OVERRIDE_SPECS) as PartialStyleOverrides,
    faces,
  };
}

/** Validates an untrusted JSON object as a complete DiceProject. */
export function validateProjectObject(raw: unknown, registry: ShapeRegistry): DiceProject {
  const root: JsonRecord = asRecord(raw, 'Project root');
  if (root['schemaVersion'] !== SCHEMA_VERSION) {
    throw new Error(`Unsupported schemaVersion: ${String(root['schemaVersion'])} (expected ${SCHEMA_VERSION})`);
  }
  const rawDice = root['dice'];
  if (!Array.isArray(rawDice) || rawDice.length === 0) {
    throw new Error('dice must be a non-empty array');
  }
  const seenIds = new Set<string>();
  const dice = rawDice.map((entry, idx) => {
    const die = validateDie(entry, idx, registry);
    if (seenIds.has(die.id)) throw new Error(`Duplicate die id "${die.id}"`);
    seenIds.add(die.id);
    return die;
  });
  const assets = validateAssets(root['assets']);
  assertSvgAssetRefsExist(dice, assets.svgs);
  return {
    schemaVersion: SCHEMA_VERSION,
    metadata: validateMetadata(root['metadata']),
    assets,
    defaults: validateStyleConfig(root['defaults']),
    dice,
  };
}
