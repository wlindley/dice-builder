import { describe, expect, it } from 'vitest';
import {
  createDieConfig,
  createSingleDieProject,
  createStandardSetProject,
  updateFaceOverride,
} from '../project';
import {
  createUniqueDieId,
  getDieFaceDescriptors,
  stepFaceIndex,
} from './faceSummary';

describe('faceSummary', () => {
  it('describes standard d6 faces and d4 multi-slot faces', () => {
    const project = createStandardSetProject();
    const d6Faces = getDieFaceDescriptors(project, 'd6-cube');
    expect(d6Faces).toHaveLength(6);
    expect(d6Faces[0]?.defaultText).toBe('1');
    expect(d6Faces[0]?.displayLabel).toBe('1');
    expect(d6Faces[0]?.hasOverride).toBe(false);

    const d4Faces = getDieFaceDescriptors(project, 'd4-tetra');
    expect(d4Faces).toHaveLength(4);
    expect(d4Faces[0]?.defaultText).toContain('·');
  });

  it('reflects blank, custom text, and numeric face overrides', () => {
    let project = createSingleDieProject('d6-cube');
    project = updateFaceOverride(project, 'd6-cube', 0, { content: { kind: 'blank' } });
    project = updateFaceOverride(project, 'd6-cube', 1, {
      content: { kind: 'text', value: 'CRIT' },
    });
    project = updateFaceOverride(project, 'd6-cube', 2, { depthMm: 1.2 });

    const faces = getDieFaceDescriptors(project, 'd6-cube');
    expect(faces[0]?.displayLabel).toBe('Blank');
    expect(faces[0]?.hasOverride).toBe(true);
    expect(faces[1]?.displayLabel).toBe('CRIT');
    expect(faces[2]?.displayLabel).toBe('3');
    expect(faces[2]?.hasOverride).toBe(true);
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

  it('steps face indices circularly forward and backward', () => {
    expect(stepFaceIndex(null, 6, 1)).toBe(0);
    expect(stepFaceIndex(null, 6, -1)).toBe(5);
    expect(stepFaceIndex(5, 6, 1)).toBe(0);
    expect(stepFaceIndex(0, 6, -1)).toBe(5);
    expect(stepFaceIndex(2, 6, 1)).toBe(3);
    expect(stepFaceIndex(0, 0, 1)).toBeNull();
  });
});
