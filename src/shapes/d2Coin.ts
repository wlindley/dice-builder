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

const Y_UP = new Vec3(0, 1, 0);

const THICKNESS_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'thicknessRatio',
  label: 'Thickness',
  min: 0.08,
  max: 0.35,
  step: 0.01,
  defaultValue: 0.15,
  unit: 'x',
});

const SEGMENTS_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'segments',
  label: 'Edge Segments',
  min: 6,
  max: 64,
  step: 1,
  defaultValue: 32,
  unit: '',
});

const COIN_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (1 / 2)',
    description: 'Two circular coin faces numbered 1 and 2.',
  },
]);

function createCoinVertices(
  sizeMm: number,
  thicknessRatio: number,
  segments: number,
): readonly Vec3[] {
  const radius = sizeMm * 0.5;
  const halfHeight = 0.5 * thicknessRatio * sizeMm;
  const step = (2 * Math.PI) / segments;
  const bottom: Vec3[] = [];
  const top: Vec3[] = [];
  for (let k = 0; k < segments; k++) {
    const angle = k * step;
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    bottom.push(new Vec3(x, y, -halfHeight));
    top.push(new Vec3(x, y, halfHeight));
  }
  return [...bottom, ...top];
}

function buildCoinFaces(segments: number): readonly FaceInput[] {
  const topLoop: number[] = [];
  const bottomLoop: number[] = [];
  for (let k = 0; k < segments; k++) {
    topLoop.push(segments + k);
    bottomLoop.push(segments - 1 - k);
  }
  const faces: FaceInput[] = [
    { vertexIndices: topLoop, defaultValue: '1', hintUp: Y_UP },
    { vertexIndices: bottomLoop, defaultValue: '2', hintUp: Y_UP },
  ];
  for (let k = 0; k < segments; k++) {
    const next = (k + 1) % segments;
    faces.push({
      vertexIndices: [k, next, segments + next, segments + k],
      playable: false,
    });
  }
  return faces;
}

/** Parametric cylindrical coin d2 die sized by diameter. */
export class D2CoinShape implements DieShape {
  public readonly id = 'd2-coin' as const;
  public readonly displayName = 'd2 (Coin)';
  public readonly faceCount = 2;
  public readonly defaultSizeMm = 24;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([
    THICKNESS_SPEC,
    SEGMENTS_SPEC,
  ]);
  public readonly layoutPresets: readonly NumberingPreset[] = COIN_PRESETS;

  public build(
    sizeMm: number,
    params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const thicknessRatio = resolveParamValue(THICKNESS_SPEC, params);
    const segments = Math.round(resolveParamValue(SEGMENTS_SPEC, params));
    const vertices = createCoinVertices(sizeMm, thicknessRatio, segments);
    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: buildCoinFaces(segments),
      allowPointCut: false,
      vertexGroups: vertices.map(() => 'rim'),
    });
  }
}
