import { describe, expect, it } from 'vitest';
import { D10TrapShape, D4ShardShape, D6CubeShape, type PointCutConfig, type VertexSpec } from '../shapes';
import { Vec3 } from '../math';
import {
  buildPointCutScopeOptions,
  formatVertexAnglesHint,
  listUniqueVertexAngles,
  setPointCutKind,
  setPointCutScope,
  summarizeVertexGroups,
  togglePointCutGroup,
} from './pointCutControlsLogic';

function makeVertex(group: string, minEdgeAngleDeg: number): VertexSpec {
  return {
    position: new Vec3(0, 0, 1),
    outwardNormal: new Vec3(0, 0, 1),
    isAcuteTip: minEdgeAngleDeg < 89.9,
    minEdgeAngleDeg,
    group,
  };
}

describe('pointCutControlsLogic', () => {
  describe('summarizeVertexGroups', () => {
    it('summarizes distinct vertex groups in order of appearance with counts and rounded min angle', () => {
      const shard = new D4ShardShape().build(16);
      const summary = summarizeVertexGroups(shard.vertices);
      expect(summary.map((s) => s.group)).toEqual(['bottom-tip', 'top-tip', 'shoulder']);
      expect(summary[0]).toEqual({ group: 'bottom-tip', count: 1, angleDeg: Math.round(shard.vertices[0]!.minEdgeAngleDeg) });
      expect(summary[1]).toEqual({ group: 'top-tip', count: 1, angleDeg: Math.round(shard.vertices[1]!.minEdgeAngleDeg) });
      expect(summary[2]?.count).toBe(4);
    });

    it('uses minimum angle when a group has mixed vertex angles and handles empty list', () => {
      expect(summarizeVertexGroups([])).toEqual([]);
      const mixed = [makeVertex('rim', 72.6), makeVertex('rim', 52.4), makeVertex('cap', 90)];
      expect(summarizeVertexGroups(mixed)).toEqual([
        { group: 'rim', count: 2, angleDeg: 52 },
        { group: 'cap', count: 1, angleDeg: 90 },
      ]);
    });
  });

  describe('listUniqueVertexAngles & formatVertexAnglesHint', () => {
    it('returns sorted unique rounded angles and formats hint string', () => {
      const d10 = new D10TrapShape().build(16);
      const angles = listUniqueVertexAngles(d10.vertices);
      expect(angles.length).toBe(2);
      expect(angles[0]!).toBeLessThan(angles[1]!);
      expect(formatVertexAnglesHint(d10.vertices)).toBe(`Die vertex angles: ${angles[0]}°, ${angles[1]}°`);
    });

    it('deduplicates identical rounded angles and returns null when empty', () => {
      const cube = new D6CubeShape().build(16);
      expect(listUniqueVertexAngles(cube.vertices)).toEqual([90]);
      expect(formatVertexAnglesHint(cube.vertices)).toBe('Die vertex angles: 90°');
      expect(formatVertexAnglesHint([])).toBeNull();
    });
  });

  describe('buildPointCutScopeOptions', () => {
    it('omits by-group when spec is absent or has a single group unless already selected', () => {
      const flatAcute: PointCutConfig = { kind: 'flat', scope: 'acute-tips-only', cutDepthMm: 0.6 };
      expect(buildPointCutScopeOptions(flatAcute)).toEqual([
        { value: 'acute-tips-only', label: 'Sharpest Tips Only' },
        { value: 'by-angle', label: 'By Max Angle (°)' },
        { value: 'all', label: 'All Vertices' },
      ]);

      const cube = new D6CubeShape().build(16);
      expect(buildPointCutScopeOptions(flatAcute, cube).some((o) => o.value === 'by-group')).toBe(false);

      const byGroup: PointCutConfig = { kind: 'flat', scope: 'by-group', cutDepthMm: 0.6, groups: ['pole'] };
      expect(buildPointCutScopeOptions(byGroup).some((o) => o.value === 'by-group')).toBe(true);
    });

    it('includes by-group when spec has multiple vertex groups', () => {
      const shard = new D4ShardShape().build(16);
      const flatAll: PointCutConfig = { kind: 'flat', scope: 'all', cutDepthMm: 1.0 };
      expect(buildPointCutScopeOptions(flatAll, shard)).toEqual([
        { value: 'acute-tips-only', label: 'Sharpest Tips Only' },
        { value: 'by-angle', label: 'By Max Angle (°)' },
        { value: 'by-group', label: 'By Vertex Group' },
        { value: 'all', label: 'All Vertices' },
      ]);
    });
  });

  describe('setPointCutKind & setPointCutScope & togglePointCutGroup', () => {
    it('transitions kind between none and flat', () => {
      expect(setPointCutKind({ kind: 'none' }, 'flat')).toEqual({
        kind: 'flat',
        scope: 'acute-tips-only',
        cutDepthMm: 0.6,
      });
      const existing: PointCutConfig = { kind: 'flat', scope: 'by-angle', cutDepthMm: 2.5, maxApexAngleDeg: 75 };
      expect(setPointCutKind(existing, 'flat')).toBe(existing);
      expect(setPointCutKind(existing, 'none')).toEqual({ kind: 'none' });
    });

    it('switches scopes cleanly without leaking stale maxApexAngleDeg or groups', () => {
      const base: Extract<PointCutConfig, { kind: 'flat' }> = {
        kind: 'flat',
        scope: 'acute-tips-only',
        cutDepthMm: 1.8,
      };
      const byAngle = setPointCutScope(base, 'by-angle');
      expect(byAngle).toEqual({ kind: 'flat', scope: 'by-angle', cutDepthMm: 1.8, maxApexAngleDeg: 90 });

      const customAngle = setPointCutScope({ ...byAngle, maxApexAngleDeg: 65 }, 'by-angle');
      expect(customAngle.maxApexAngleDeg).toBe(65);

      const byGroup = setPointCutScope(customAngle, 'by-group');
      expect(byGroup).toEqual({ kind: 'flat', scope: 'by-group', cutDepthMm: 1.8, groups: [] });

      const all = setPointCutScope({ ...byGroup, groups: ['pole'] }, 'all');
      expect(all).toEqual({ kind: 'flat', scope: 'all', cutDepthMm: 1.8 });
    });

    it('toggles vertex group membership cleanly', () => {
      const start: Extract<PointCutConfig, { kind: 'flat' }> = {
        kind: 'flat',
        scope: 'by-group',
        cutDepthMm: 3.2,
      };
      const added = togglePointCutGroup(start, 'bottom-tip');
      expect(added).toEqual({
        kind: 'flat',
        scope: 'by-group',
        cutDepthMm: 3.2,
        groups: ['bottom-tip'],
      });
      const addedTwo = togglePointCutGroup(added, 'top-tip');
      expect(addedTwo.groups).toEqual(['bottom-tip', 'top-tip']);
      const removed = togglePointCutGroup(addedTwo, 'bottom-tip');
      expect(removed.groups).toEqual(['top-tip']);
    });
  });
});
