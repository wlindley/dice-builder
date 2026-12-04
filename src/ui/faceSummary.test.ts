import { describe, expect, it } from 'vitest';
import {
  addEmbeddedSvgAsset,
  createDieConfig,
  createSingleDieProject,
  createStandardSetProject,
  updateFaceOverride,
} from '../project';
import {
  createUniqueDieId,
  getDieFaceDescriptors,
  stepOrderedFaceIndex,
} from './faceSummary';

describe('faceSummary', () => {
  it('returns empty descriptors for an unknown die id', () => {
    const project = createSingleDieProject('d6-cube');
    expect(getDieFaceDescriptors(project, 'missing-die')).toEqual([]);
  });

  it('sorts d20, d10, d100, and d4 faces numerically ascending', () => {
    const project = createStandardSetProject();

    const d20Labels = getDieFaceDescriptors(project, 'd20-icosa').map((f) => f.displayLabel);
    expect(d20Labels).toEqual(Array.from({ length: 20 }, (_, i) => String(i + 1)));

    const d100Labels = getDieFaceDescriptors(project, 'd100-trap').map((f) => f.displayLabel);
    expect(d100Labels).toEqual(['00', '10', '20', '30', '40', '50', '60', '70', '80', '90']);

    const d10Labels = getDieFaceDescriptors(project, 'd10-trap').map((f) => f.displayLabel);
    expect(d10Labels).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);

    const d4Faces = getDieFaceDescriptors(project, 'd4-tetra');
    expect(d4Faces).toHaveLength(4);
    const d4SortedParts = d4Faces.map((f) =>
      f.displayLabel
        .split('·')
        .map(Number)
        .sort((a, b) => a - b),
    );
    expect(d4SortedParts).toEqual([
      [1, 2, 3],
      [1, 2, 4],
      [1, 3, 4],
      [2, 3, 4],
    ]);
  });

  it('handles blank, numeric custom text, and non-numeric custom text sorting with faceIndex tie-break', () => {
    let project = createSingleDieProject('d6-cube');
    project = updateFaceOverride(project, 'd6-cube', 0, { content: { kind: 'blank' } });
    project = updateFaceOverride(project, 'd6-cube', 1, { content: { kind: 'text', value: 'CRIT' } });
    project = updateFaceOverride(project, 'd6-cube', 2, { depthMm: 1.2 });
    project = updateFaceOverride(project, 'd6-cube', 3, { content: { kind: 'text', value: '99' } });
    project = updateFaceOverride(project, 'd6-cube', 4, { content: { kind: 'text', value: 'ALPHA' } });
    project = updateFaceOverride(project, 'd6-cube', 5, { content: { kind: 'text', value: 'ALPHA' } });

    const faces = getDieFaceDescriptors(project, 'd6-cube');
    expect(faces.map((f) => [f.faceIndex, f.displayLabel, f.hasOverride])).toEqual([
      [0, 'Blank', true],
      [2, '3', true],
      [3, '99', true],
      [4, 'ALPHA', true],
      [5, 'ALPHA', true],
      [1, 'CRIT', true],
    ]);
  });

  it('treats whitespace-only custom text as "Text" and sorts after numbers', () => {
    let project = createSingleDieProject('d6-cube');
    project = updateFaceOverride(project, 'd6-cube', 0, { content: { kind: 'text', value: '   ' } });
    const faces = getDieFaceDescriptors(project, 'd6-cube');
    expect(faces.map((f) => f.displayLabel)).toEqual(['2', '3', '4', '5', '6', 'Text']);
  });

  it('displays symbol displayName and SVG asset name while keeping numeric sorting intact', () => {
    const added = addEmbeddedSvgAsset(
      createSingleDieProject('d6-cube'),
      { name: 'Dragon Crest', sourceXml: '<svg viewBox="0 0 10 10"><rect width="8" height="8"/></svg>' },
      'crest',
    );
    let project = updateFaceOverride(added.project, 'd6-cube', 0, {
      content: { kind: 'symbol', symbolId: 'star' },
    });
    project = updateFaceOverride(project, 'd6-cube', 1, {
      content: { kind: 'symbol', symbolId: 'pips-6' },
    });
    project = updateFaceOverride(project, 'd6-cube', 2, {
      content: { kind: 'svg', assetId: 'crest' },
    });
    project = updateFaceOverride(project, 'd6-cube', 3, {
      content: { kind: 'svg', assetId: 'missing-svg' },
    });
    project = updateFaceOverride(project, 'd6-cube', 4, {
      content: { kind: 'symbol', symbolId: 'unknown-sym' },
    });

    const faces = getDieFaceDescriptors(project, 'd6-cube');
    expect(faces.map((f) => f.displayLabel)).toEqual([
      '6',
      'Dragon Crest',
      'Pips 6',
      'Star',
      'SVG',
      'unknown-sym',
    ]);
  });

  it('generates unique die ids when adding duplicate shapes', () => {
    const base = createSingleDieProject('d20-icosa');
    expect(createUniqueDieId(base, 'd6-cube')).toBe('d6-cube');
    expect(createUniqueDieId(base, 'd20-icosa')).toBe('d20-icosa-2');

    const withSecond = {
      ...base,
      dice: [...base.dice, createDieConfig('d20-icosa', undefined, 'd20-icosa-2')],
    };
    expect(createUniqueDieId(withSecond, 'd20-icosa')).toBe('d20-icosa-3');
  });

  it('steps ordered face indices circularly forward and backward', () => {
    const project = createSingleDieProject('d20-icosa');
    const ordered = getDieFaceDescriptors(project, 'd20-icosa').map((f) => f.faceIndex);

    expect(stepOrderedFaceIndex(null, [], 1)).toBeNull();
    expect(stepOrderedFaceIndex(null, ordered, 1)).toBe(ordered[0]);
    expect(stepOrderedFaceIndex(null, ordered, -1)).toBe(ordered[19]);
    expect(stepOrderedFaceIndex(ordered[19]!, ordered, 1)).toBe(ordered[0]);
    expect(stepOrderedFaceIndex(ordered[0]!, ordered, -1)).toBe(ordered[19]);
    expect(stepOrderedFaceIndex(ordered[4]!, ordered, 1)).toBe(ordered[5]);
    expect(stepOrderedFaceIndex(ordered[4]!, ordered, -1)).toBe(ordered[3]);
    expect(stepOrderedFaceIndex(999, ordered, 1)).toBe(ordered[0]);
    expect(stepOrderedFaceIndex(999, ordered, -1)).toBe(ordered[19]);
  });
});
