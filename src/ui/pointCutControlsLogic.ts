import type { PointCutConfig, PointCutScope, PolyhedronSpec, VertexSpec } from '../shapes';
import type { SelectOption } from './components/FieldControls';

export type FlatPointCutConfig = Extract<PointCutConfig, { kind: 'flat' }>;

export interface VertexGroupSummary {
  readonly group: string;
  readonly count: number;
  readonly angleDeg: number;
}

/** Summarizes distinct vertex groups on a polyhedron in order of appearance. */
export function summarizeVertexGroups(vertices: readonly VertexSpec[]): readonly VertexGroupSummary[] {
  const buckets = new Map<string, { count: number; minAngleDeg: number }>();
  for (const vertex of vertices) {
    const existing = buckets.get(vertex.group);
    if (existing) {
      existing.count += 1;
      if (vertex.minEdgeAngleDeg < existing.minAngleDeg) {
        existing.minAngleDeg = vertex.minEdgeAngleDeg;
      }
    } else {
      buckets.set(vertex.group, { count: 1, minAngleDeg: vertex.minEdgeAngleDeg });
    }
  }
  return Array.from(buckets.entries(), ([group, stats]) => ({
    group,
    count: stats.count,
    angleDeg: Math.round(stats.minAngleDeg),
  }));
}

/** Returns sorted unique rounded minimum edge angles across all vertices. */
export function listUniqueVertexAngles(vertices: readonly VertexSpec[]): readonly number[] {
  const angles = new Set<number>();
  for (const vertex of vertices) {
    angles.add(Math.round(vertex.minEdgeAngleDeg));
  }
  return Array.from(angles).sort((a, b) => a - b);
}

/** Formats a compact angle hint string for the active die, or null if empty. */
export function formatVertexAnglesHint(vertices: readonly VertexSpec[]): string | null {
  const angles = listUniqueVertexAngles(vertices);
  if (angles.length === 0) return null;
  return `Die vertex angles: ${angles.map((angle) => `${angle}°`).join(', ')}`;
}

/** Builds scope dropdown options, including 'by-group' when relevant. */
export function buildPointCutScopeOptions(
  pointCut: PointCutConfig,
  spec?: PolyhedronSpec,
): readonly SelectOption[] {
  const hasMultipleGroups = spec ? summarizeVertexGroups(spec.vertices).length > 1 : false;
  const isGroupSelected = pointCut.kind === 'flat' && pointCut.scope === 'by-group';
  const options: SelectOption[] = [
    { value: 'acute-tips-only', label: 'Sharpest Tips Only' },
    { value: 'by-angle', label: 'By Max Angle (°)' },
  ];
  if (hasMultipleGroups || isGroupSelected) {
    options.push({ value: 'by-group', label: 'By Vertex Group' });
  }
  options.push({ value: 'all', label: 'All Vertices' });
  return options;
}

/** Transitions point-cut kind while preserving existing flat settings if already flat. */
export function setPointCutKind(current: PointCutConfig, kind: PointCutConfig['kind']): PointCutConfig {
  if (kind === 'none') return { kind: 'none' };
  if (current.kind === 'flat') return current;
  return { kind: 'flat', scope: 'acute-tips-only', cutDepthMm: 0.6 };
}

/** Transitions flat point-cut scope without leaking stale angle/group filters across scopes. */
export function setPointCutScope(current: FlatPointCutConfig, scope: PointCutScope): FlatPointCutConfig {
  if (scope === 'by-angle') {
    return {
      kind: 'flat',
      scope,
      cutDepthMm: current.cutDepthMm,
      maxApexAngleDeg: current.maxApexAngleDeg ?? 90,
    };
  }
  if (scope === 'by-group') {
    return {
      kind: 'flat',
      scope,
      cutDepthMm: current.cutDepthMm,
      groups: current.groups ?? [],
    };
  }
  return { kind: 'flat', scope, cutDepthMm: current.cutDepthMm };
}

/** Toggles membership of a vertex group in a flat point-cut configuration. */
export function togglePointCutGroup(current: FlatPointCutConfig, group: string): FlatPointCutConfig {
  const prev = current.groups ?? [];
  const next = prev.includes(group) ? prev.filter((g) => g !== group) : [...prev, group];
  return {
    kind: 'flat',
    scope: 'by-group',
    cutDepthMm: current.cutDepthMm,
    groups: next,
  };
}
