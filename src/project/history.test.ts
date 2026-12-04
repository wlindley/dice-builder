import { describe, expect, it } from 'vitest';
import {
  ProjectHistory,
  createSingleDieProject,
  updateProjectDefaults,
} from './index';

describe('ProjectHistory', () => {
  it('starts with initial project and empty undo/redo stacks', () => {
    const p0 = createSingleDieProject('d6-cube', 'Step 0');
    const history = new ProjectHistory(p0);

    expect(history.current).toBe(p0);
    expect(history.canUndo).toBe(false);
    expect(history.canRedo).toBe(false);
    expect(history.pastCount).toBe(0);
    expect(history.futureCount).toBe(0);
    expect(history.undo()).toBe(history);
    expect(history.redo()).toBe(history);
  });

  it('pushes, undoes, and redoes immutably', () => {
    const p0 = createSingleDieProject('d6-cube');
    const p1 = updateProjectDefaults(p0, { engravingDepthMm: 1.0 });
    const p2 = updateProjectDefaults(p1, { engravingDepthMm: 1.2 });

    const h0 = new ProjectHistory(p0);
    const h1 = h0.push(p1);
    const h2 = h1.push(p2);

    expect(h0.pastCount).toBe(0);
    expect(h2.current).toBe(p2);
    expect(h2.pastCount).toBe(2);
    expect(h2.canUndo).toBe(true);
    expect(h2.canRedo).toBe(false);

    const hUndo1 = h2.undo();
    expect(hUndo1.current).toBe(p1);
    expect(hUndo1.pastCount).toBe(1);
    expect(hUndo1.futureCount).toBe(1);
    expect(hUndo1.canRedo).toBe(true);

    const hUndo2 = hUndo1.undo();
    expect(hUndo2.current).toBe(p0);
    expect(hUndo2.canUndo).toBe(false);
    expect(hUndo2.futureCount).toBe(2);

    const hRedo1 = hUndo2.redo();
    expect(hRedo1.current).toBe(p1);
    expect(hRedo1.pastCount).toBe(1);
    expect(hRedo1.futureCount).toBe(1);
  });

  it('clears redo future when pushing after an undo', () => {
    const p0 = createSingleDieProject('d6-cube');
    const p1 = updateProjectDefaults(p0, { engravingDepthMm: 1.0 });
    const p2 = updateProjectDefaults(p1, { engravingDepthMm: 1.2 });
    const pBranch = updateProjectDefaults(p0, { fontScale: 0.7 });

    const h1 = new ProjectHistory(p0).push(p1).push(p2).undo();
    expect(h1.futureCount).toBe(1);

    const hBranched = h1.push(pBranch);
    expect(hBranched.current).toBe(pBranch);
    expect(hBranched.futureCount).toBe(0);
    expect(hBranched.canRedo).toBe(false);
    expect(hBranched.pastCount).toBe(2);
  });

  it('treats canonically identical push as a no-op', () => {
    const p0 = createSingleDieProject('d6-cube');
    const p1 = updateProjectDefaults(p0, { engravingDepthMm: 1.0 });
    const h = new ProjectHistory(p0).push(p1).undo();

    const cloneOfP0 = {
      dice: [...p0.dice],
      defaults: { ...p0.defaults },
      assets: { ...p0.assets },
      metadata: { ...p0.metadata },
      schemaVersion: p0.schemaVersion,
    };

    expect(h.push(cloneOfP0)).toBe(h);
    expect(h.futureCount).toBe(1);
  });

  it('caps past history at maxDepth by dropping oldest snapshots', () => {
    const p0 = createSingleDieProject('d6-cube');
    let history = new ProjectHistory(p0, 3);
    for (let i = 1; i <= 5; i++) {
      history = history.push(updateProjectDefaults(p0, { engravingDepthMm: 0.5 + i * 0.1 }));
    }

    expect(history.pastCount).toBe(3);
    expect(history.current.defaults.engravingDepthMm).toBeCloseTo(1.0, 6);

    const oldestReachable = history.undo().undo().undo();
    expect(oldestReachable.canUndo).toBe(false);
    expect(oldestReachable.current.defaults.engravingDepthMm).toBeCloseTo(0.7, 6);
  });

  it('rejects non-positive or non-integer maxDepth', () => {
    const p0 = createSingleDieProject('d6-cube');
    expect(() => new ProjectHistory(p0, 0)).toThrow(/maxDepth/);
    expect(() => new ProjectHistory(p0, -5)).toThrow(/maxDepth/);
    expect(() => new ProjectHistory(p0, 2.5)).toThrow(/maxDepth/);
  });

  it('coalesces consecutive pushes with the same coalesceKey into one undo step', () => {
    const p0 = createSingleDieProject('d6-cube');
    const p1 = updateProjectDefaults(p0, { engravingDepthMm: 0.9 });
    const p2 = updateProjectDefaults(p1, { engravingDepthMm: 1.1 });
    const p3 = updateProjectDefaults(p2, { engravingDepthMm: 1.4 });

    const h = new ProjectHistory(p0)
      .push(p1, 'set:depth')
      .push(p2, 'set:depth')
      .push(p3, 'set:depth');

    expect(h.pastCount).toBe(1);
    expect(h.current).toBe(p3);
    expect(h.undo().current).toBe(p0);
  });

  it('starts a new undo step when switching coalesceKey or omitting it', () => {
    const p0 = createSingleDieProject('d6-cube');
    const p1 = updateProjectDefaults(p0, { engravingDepthMm: 1.0 });
    const p2 = updateProjectDefaults(p1, { engravingDepthMm: 1.2 });
    const p3 = updateProjectDefaults(p2, { draftAngleDeg: 15 });
    const p4 = updateProjectDefaults(p3, { fontScale: 0.8 });

    const h = new ProjectHistory(p0)
      .push(p1, 'set:depth')
      .push(p2, 'set:depth')
      .push(p3, 'set:draft')
      .push(p4);

    expect(h.pastCount).toBe(3);
    expect(h.undo().current).toBe(p3);
    expect(h.undo().undo().current).toBe(p2);
    expect(h.undo().undo().undo().current).toBe(p0);
  });

  it('breaks the coalescing chain on undo and redo', () => {
    const p0 = createSingleDieProject('d6-cube');
    const p1 = updateProjectDefaults(p0, { draftAngleDeg: 12 });
    const p2 = updateProjectDefaults(p1, { engravingDepthMm: 1.0 });
    const p3 = updateProjectDefaults(p1, { engravingDepthMm: 1.3 });

    const afterUndo = new ProjectHistory(p0).push(p1).push(p2, 'set:depth').undo();
    const pushedAfterUndo = afterUndo.push(p3, 'set:depth');
    expect(pushedAfterUndo.pastCount).toBe(2);
    expect(pushedAfterUndo.undo().current).toBe(p1);

    const afterRedo = afterUndo.redo();
    const pushedAfterRedo = afterRedo.push(p3, 'set:depth');
    expect(pushedAfterRedo.pastCount).toBe(3);
    expect(pushedAfterRedo.undo().current).toBe(p2);
  });

  it('ignores canonically identical coalesced pushes without breaking the chain', () => {
    const p0 = createSingleDieProject('d6-cube');
    const p1 = updateProjectDefaults(p0, { engravingDepthMm: 1.0 });
    const p1Clone = updateProjectDefaults(p0, { engravingDepthMm: 1.0 });
    const p2 = updateProjectDefaults(p1, { engravingDepthMm: 1.2 });

    const h1 = new ProjectHistory(p0).push(p1, 'set:depth');
    expect(h1.push(p1Clone, 'set:depth')).toBe(h1);

    const h2 = h1.push(p1Clone, 'set:depth').push(p2, 'set:depth');
    expect(h2.pastCount).toBe(1);
    expect(h2.undo().current).toBe(p0);
  });
});
