import {
  type ShapeId,
  type ShapeRegistry,
  type StandardShapeId,
  type VariantShapeId,
  defaultShapeRegistry,
} from '../shapes';
import {
  type DiceProject,
  type DieConfig,
  SCHEMA_VERSION,
  type StyleConfig,
} from './types';

/** Ordered list of the 7 standard polyhedral dice shapes. */
export const STANDARD_SET_SHAPE_IDS: readonly StandardShapeId[] = Object.freeze([
  'd4-tetra',
  'd6-cube',
  'd8-octa',
  'd10-trap',
  'd100-trap',
  'd12-dodeca',
  'd20-icosa',
]);

/** Ordered list of the 10-die extended master set (standard 7 + crystal/shard d4 & rhombic d12). */
export const EXTENDED_SET_SHAPE_IDS: readonly (StandardShapeId | VariantShapeId)[] = Object.freeze([
  'd4-tetra',
  'd4-crystal',
  'd4-shard',
  'd6-cube',
  'd8-octa',
  'd10-trap',
  'd100-trap',
  'd12-dodeca',
  'd12-rhombic',
  'd20-icosa',
]);

/** Creates the default resin-printable set-level style configuration. */
export function createDefaultStyleConfig(): StyleConfig {
  return {
    fontRef: { kind: 'bundled', id: 'open-sans-bold' },
    engravingDepthMm: 0.8,
    draftAngleDeg: 0,
    fontScale: 0.62,
    twoDigitScale: 0.72,
    letterSpacingEm: 0.0,
    offsetXMm: 0.0,
    offsetYMm: 0.0,
    rotationDeg: 0.0,
    indicator69: {
      style: 'dot',
      placement: 'bottom-right',
      sizeMm: 0.9,
      widthMm: 3.0,
      offsetMm: 0.6,
      applyToD6D8: false,
    },
    edgeProfile: { kind: 'sharp' },
    pointCut: { kind: 'none' },
    globalScaleFactor: 1.0,
    blankFitMode: 'snug',
    blankClearanceMm: 0.2,
    blankWallThicknessMm: 1.0,
    finSupports: {
      enabled: false,
      finDepthMm: 2.0,
      finThicknessMm: 0.45,
      tipClearanceMm: 0.5,
      bottomTipSupport: 'tapered-pin',
      tipContactDiameterMm: 0.45,
      tipBaseDiameterMm: 1.6,
      baseRaftEnabled: false,
      baseRaftThicknessMm: 0.5,
      baseRaftMarginMm: 1.2,
    },
    printability: {
      minFeatureWidthMm: 0.25,
      minSafeMarginMm: 0.8,
      minWallThicknessMm: 1.2,
    },
  };
}

/** Creates a default DieConfig from a registered DieShape specification. */
export function createDieConfig(
  shapeId: ShapeId,
  registry: ShapeRegistry = defaultShapeRegistry,
  customId?: string,
): DieConfig {
  const shape = registry.byId(shapeId);
  const id = customId ?? shape.id;
  if (id.trim().length === 0) {
    throw new Error('Die id must be a non-empty string');
  }
  const firstPreset = shape.layoutPresets[0];
  if (!firstPreset) {
    throw new Error(`Shape "${shape.id}" declares no layout presets`);
  }
  const shapeParams: Record<string, number> = {};
  for (const spec of shape.parameterSpecs) {
    shapeParams[spec.key] = spec.defaultValue;
  }
  return {
    id,
    label: shape.displayName,
    shapeId: shape.id,
    sizeMm: shape.defaultSizeMm,
    shapeParams,
    layoutPresetId: firstPreset.id,
    styleOverrides: {},
    faces: {},
  };
}

function buildSetProject(
  name: string,
  description: string,
  shapeIds: readonly ShapeId[],
  registry: ShapeRegistry,
): DiceProject {
  return {
    schemaVersion: SCHEMA_VERSION,
    metadata: { name, description },
    assets: { fonts: {}, svgs: {} },
    defaults: createDefaultStyleConfig(),
    dice: shapeIds.map((shapeId) => createDieConfig(shapeId, registry)),
  };
}

/** Creates a project containing all 7 standard polyhedral dice. */
export function createStandardSetProject(
  name = 'Standard 7-Die Set',
  registry: ShapeRegistry = defaultShapeRegistry,
): DiceProject {
  return buildSetProject(
    name,
    'Standard 7-piece polyhedral dice set (d4, d6, d8, d10, d%, d12, d20).',
    STANDARD_SET_SHAPE_IDS,
    registry,
  );
}

/** Creates a project containing all 10 dice of the Extended Master Set. */
export function createExtendedMasterSetProject(
  name = 'Extended Master Set',
  registry: ShapeRegistry = defaultShapeRegistry,
): DiceProject {
  return buildSetProject(
    name,
    'Extended 10-piece master dice set (standard 7 plus crystal d4, shard d4, and rhombic d12).',
    EXTENDED_SET_SHAPE_IDS,
    registry,
  );
}

/** Creates a project containing a single die of the requested shape. */
export function createSingleDieProject(
  shapeId: ShapeId,
  name?: string,
  registry: ShapeRegistry = defaultShapeRegistry,
): DiceProject {
  const die = createDieConfig(shapeId, registry);
  return {
    schemaVersion: SCHEMA_VERSION,
    metadata: {
      name: name ?? die.label,
      description: `Single ${die.label} die project.`,
    },
    assets: { fonts: {}, svgs: {} },
    defaults: createDefaultStyleConfig(),
    dice: [die],
  };
}
