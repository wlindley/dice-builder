import { Vec3 } from '../math';
import { buildPolyhedronSpec, type FaceInput } from './polyhedronBuilder';
import type {
  DieShape,
  NumberingPreset,
  PolyhedronSpec,
  ShapeParameterSpec,
} from './types';
import {
  resolveLayoutPresetId,
  resolveParamValue,
  validateSizeMm,
} from './validation';

const Z_UP = new Vec3(0, 0, 1);
const SHARD_LABELS = ['1', '2', '4', '3'] as const;

const TOP_TIP_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'topTipRatio',
  label: 'Top Tip',
  min: 0.35,
  max: 1.3,
  step: 0.05,
  defaultValue: 0.7,
  unit: 'x',
});

const BOTTOM_TIP_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'bottomTipRatio',
  label: 'Bottom Tip',
  min: 0.9,
  max: 2.4,
  step: 0.05,
  defaultValue: 1.5,
  unit: 'x',
});

const SHARD_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (Opposite = 5)',
    description: 'Upright numbers 1-4 on the four elongated shard faces.',
  },
]);

function triangleIncenter(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const lenA = b.distanceTo(c);
  const lenB = a.distanceTo(c);
  const lenC = a.distanceTo(b);
  const invPerimeter = 1 / (lenA + lenB + lenC);
  return a
    .scale(lenA)
    .add(b.scale(lenB))
    .add(c.scale(lenC))
    .scale(invPerimeter);
}

function createShardVertices(
  sizeMm: number,
  topTipRatio: number,
  bottomTipRatio: number,
): readonly Vec3[] {
  const r = sizeMm * 0.5;
  const hTop = topTipRatio * sizeMm;
  const hBottom = bottomTipRatio * sizeMm;
  return [
    new Vec3(0, 0, -hBottom),
    new Vec3(0, 0, hTop),
    new Vec3(-r, -r, 0),
    new Vec3(r, -r, 0),
    new Vec3(r, r, 0),
    new Vec3(-r, r, 0),
  ];
}

function buildShardFaces(vertices: readonly Vec3[]): readonly FaceInput[] {
  const faces: FaceInput[] = [];
  const bottomApex = vertices[0]!;
  for (let k = 0; k < 4; k++) {
    const e0 = 2 + k;
    const e1 = 2 + ((k + 1) % 4);
    faces.push({
      vertexIndices: [0, e1, e0],
      defaultValue: SHARD_LABELS[k]!,
      hintUp: Z_UP,
      frameOrigin: triangleIncenter(bottomApex, vertices[e1]!, vertices[e0]!),
    });
  }
  for (let k = 0; k < 4; k++) {
    const e0 = 2 + k;
    const e1 = 2 + ((k + 1) % 4);
    faces.push({ vertexIndices: [1, e0, e1], playable: false });
  }
  return faces;
}

/** Asymmetric 4-sided shard / teardrop d4 die sized by equator width. */
export class D4ShardShape implements DieShape {
  public readonly id = 'd4-shard' as const;
  public readonly displayName = 'd4 (Shard / Teardrop)';
  public readonly faceCount = 4;
  public readonly defaultSizeMm = 16;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([
    TOP_TIP_SPEC,
    BOTTOM_TIP_SPEC,
  ]);
  public readonly layoutPresets: readonly NumberingPreset[] = SHARD_PRESETS;

  public build(
    sizeMm: number,
    params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const topTipRatio = resolveParamValue(TOP_TIP_SPEC, params);
    const bottomTipRatio = resolveParamValue(BOTTOM_TIP_SPEC, params);
    const vertices = createShardVertices(sizeMm, topTipRatio, bottomTipRatio);
    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: buildShardFaces(vertices),
      printTipVertexIndex: 0,
      vertexGroups: vertices.map((_, i) => (i === 0 ? 'bottom-tip' : i === 1 ? 'top-tip' : 'shoulder')),
    });
  }
}
