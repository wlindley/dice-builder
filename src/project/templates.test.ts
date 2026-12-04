import { describe, expect, it } from 'vitest';
import { defaultShapeRegistry } from '../shapes';
import {
  EXTENDED_SET_SHAPE_IDS,
  SCHEMA_VERSION,
  createDefaultStyleConfig,
  createDieConfig,
  createExtendedMasterSetProject,
  createSingleDieProject,
  createStandardSetProject,
} from './index';

describe('templates', () => {
  it('creates default style config with expected resin-printing defaults', () => {
    const style = createDefaultStyleConfig();

    expect(style.fontRef).toEqual({ kind: 'bundled', id: 'open-sans-bold' });
    expect(style.engravingDepthMm).toBe(0.8);
    expect(style.draftAngleDeg).toBe(0);
    expect(style.fontScale).toBe(0.62);
    expect(style.twoDigitScale).toBe(0.72);
    expect(style.letterSpacingEm).toBe(0);
    expect(style.offsetXMm).toBe(0);
    expect(style.offsetYMm).toBe(0);
    expect(style.rotationDeg).toBe(0);
    expect(style.indicator69).toEqual({
      style: 'dot',
      placement: 'bottom-right',
      sizeMm: 0.9,
      widthMm: 3.0,
      offsetMm: 0.6,
      applyToD6D8: false,
    });
    expect(style.edgeProfile).toEqual({ kind: 'sharp' });
    expect(style.pointCut).toEqual({ kind: 'none' });
    expect(style.globalScaleFactor).toBe(1.0);
    expect(style.blankFitMode).toBe('snug');
    expect(style.blankClearanceMm).toBe(0.2);
    expect(style.blankWallThicknessMm).toBe(1.0);
    expect(style.finSupports).toEqual({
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
    });
    expect(style.printability.minFeatureWidthMm).toBeGreaterThan(0);
    expect(style.printability.minSafeMarginMm).toBeGreaterThan(0);
    expect(style.printability.minWallThicknessMm).toBeGreaterThan(0);
  });

  it('creates a die config from shape registry with default params and preset', () => {
    const d10 = createDieConfig('d10-trap', defaultShapeRegistry, 'my-d10');

    expect(d10.id).toBe('my-d10');
    expect(d10.shapeId).toBe('d10-trap');
    expect(d10.label).toBe('D10 Trapezohedron');
    expect(d10.sizeMm).toBe(defaultShapeRegistry.byId('d10-trap').defaultSizeMm);
    expect(d10.shapeParams).toEqual({ stretch: 1.0 });
    expect(d10.layoutPresetId).toBe('standard');
    expect(d10.styleOverrides).toEqual({});
    expect(d10.faces).toEqual({});
  });

  it('rejects empty customId when creating a die config', () => {
    expect(() => createDieConfig('d6-cube', defaultShapeRegistry, '   ')).toThrow();
  });

  it('creates a standard 7-die set project in canonical shape order', () => {
    const project = createStandardSetProject('Tabletop Set');

    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(project.metadata.name).toBe('Tabletop Set');
    expect(project.assets).toEqual({ fonts: {}, svgs: {} });
    expect(project.dice.map((d) => d.shapeId)).toEqual([
      'd4-tetra',
      'd6-cube',
      'd8-octa',
      'd10-trap',
      'd100-trap',
      'd12-dodeca',
      'd20-icosa',
    ]);
    expect(project.dice.map((d) => d.id)).toEqual([
      'd4-tetra',
      'd6-cube',
      'd8-octa',
      'd10-trap',
      'd100-trap',
      'd12-dodeca',
      'd20-icosa',
    ]);
  });

  it('creates a single-die project defaulting name to shape displayName', () => {
    const project = createSingleDieProject('d20-icosa');

    expect(project.schemaVersion).toBe(1);
    expect(project.metadata.name).toBe('D20 Icosahedron');
    expect(project.dice).toHaveLength(1);
    expect(project.dice[0]?.shapeId).toBe('d20-icosa');
  });

  it('creates a single-die project with custom project name', () => {
    const project = createSingleDieProject('d6-cube', 'Custom D6');

    expect(project.metadata.name).toBe('Custom D6');
    expect(project.dice).toHaveLength(1);
    expect(project.dice[0]?.shapeId).toBe('d6-cube');
  });

  it('creates an extended 10-die master set project with standard and variant shapes', () => {
    expect(EXTENDED_SET_SHAPE_IDS).toEqual([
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

    const project = createExtendedMasterSetProject('Master 10-Piece');
    expect(project.schemaVersion).toBe(SCHEMA_VERSION);
    expect(project.metadata.name).toBe('Master 10-Piece');
    expect(project.dice.map((d) => d.shapeId)).toEqual(EXTENDED_SET_SHAPE_IDS);
    expect(createExtendedMasterSetProject().metadata.name).toBe('Extended Master Set');
  });
});
