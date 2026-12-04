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

const COIN_SEGMENTS = 32;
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

const COIN_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (1 / 2)',
    description: 'Two circular coin faces numbered 1 and 2.',
  },
]);

function createCoinVertices(sizeMm: number, thicknessRatio: number): readonly Vec3[] {
  const radius = sizeMm * 0.5;
  const halfHeight = 0.5 * thicknessRatio * sizeMm;
  const step = (2 * Math.PI) / COIN_SEGMENTS;
  const bottom: Vec3[] = [];
  const top: Vec3[] = [];
  for (let k = 0; k < COIN_SEGMENTS; k++) {
    const angle = k * step;
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    bottom.push(new Vec3(x, y, -halfHeight));
    top.push(new Vec3(x, y, halfHeight));
  }
  return [...bottom, ...top];
}

function buildCoinFaces(): readonly FaceInput[] {
  const topLoop: number[] = [];
  const bottomLoop: number[] = [];
  for (let k = 0; k < COIN_SEGMENTS; k++) {
    topLoop.push(COIN_SEGMENTS + k);
    bottomLoop.push(COIN_SEGMENTS - 1 - k);
  }
  const faces: FaceInput[] = [
    { vertexIndices: topLoop, defaultValue: '1', hintUp: Y_UP },
    { vertexIndices: bottomLoop, defaultValue: '2', hintUp: Y_UP },
  ];
  for (let k = 0; k < COIN_SEGMENTS; k++) {
    const next = (k + 1) % COIN_SEGMENTS;
    faces.push({
      vertexIndices: [k, next, COIN_SEGMENTS + next, COIN_SEGMENTS + k],
      playable: false,
    });
  }
  return faces;
}

/** 32-sided cylindrical coin d2 die sized by diameter. */
export class D2CoinShape implements DieShape {
  public readonly id = 'd2-coin' as const;
  public readonly displayName = 'd2 (Coin)';
  public readonly faceCount = 2;
  public readonly defaultSizeMm = 24;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([
    THICKNESS_SPEC,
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
    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices: createCoinVertices(sizeMm, thicknessRatio),
      faces: buildCoinFaces(),
    });
  }
}
