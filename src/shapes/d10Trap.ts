import { Vec3 } from '../math';
import { buildPolyhedronSpec, type FaceInput } from './polyhedronBuilder';
import type {
  DieShape, NumberingPreset, PolyhedronSpec, ShapeId, ShapeParameterSpec,
} from './types';
import { resolveLayoutPresetId, resolveParamValue, validateSizeMm } from './validation';

const COS_36 = (1 + Math.sqrt(5)) * 0.25;
const STEP_72_RAD = (2 * Math.PI) / 5;
const OFFSET_36_RAD = Math.PI / 5;

const STRETCH_PARAM_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'stretch', label: 'Pole Stretch', min: 0.75, max: 1.35, step: 0.05, defaultValue: 1.0, unit: 'x',
});

const TRAP_PRESETS: readonly NumberingPreset[] = Object.freeze([
  { id: 'standard', label: 'Standard', description: 'Odd faces on upper half, even faces on lower half, opposite faces paired.' },
]);

const D100_PRESETS: readonly NumberingPreset[] = Object.freeze([
  { id: 'standard', label: 'Standard (Vertical)', description: 'Upright percentile labels oriented vertically relative to the kite.' },
  { id: 'vertical', label: 'Rotated (Horizontal)', description: 'Percentile labels rotated 90° parallel to the kite long axis.' },
  { id: 'vertical-inverted', label: 'Rotated (Inverted Horizontal)', description: 'Percentile labels rotated -90° (inverted horizontal) relative to the kite.' },
]);

const PRESET_ROTATION_DEG: Readonly<Record<string, number>> = {
  standard: 0,
  vertical: 90,
  'vertical-inverted': -90,
};

// Upper half odd (1, 7, 3, 9, 5) and lower half even positioned so opposite faces sum to 9.
const D10_UPPER_LABELS = ['1', '7', '3', '9', '5'] as const;
const D10_LOWER_LABELS = ['6', '0', '4', '8', '2'] as const;
const D100_UPPER_LABELS = ['10', '70', '30', '90', '50'] as const;
const D100_LOWER_LABELS = ['60', '00', '40', '80', '20'] as const;

function createTrapezohedronVertices(sizeMm: number, stretch: number): readonly Vec3[] {
  // Exact dual-antiprism planarity invariant: zE / h = (1 - cos 36°) / (1 + cos 36°).
  const inradius = sizeMm * 0.5;
  const h = inradius * Math.sqrt(4 * stretch * stretch + 1);
  const r = h / (stretch * (1 + COS_36));
  const zE = (h * (1 - COS_36)) / (1 + COS_36);

  const upperRing: Vec3[] = [];
  const lowerRing: Vec3[] = [];
  for (let k = 0; k < 5; k++) {
    const thetaU = k * STEP_72_RAD;
    const thetaL = thetaU + OFFSET_36_RAD;
    upperRing.push(new Vec3(r * Math.cos(thetaU), r * Math.sin(thetaU), zE));
    lowerRing.push(new Vec3(r * Math.cos(thetaL), r * Math.sin(thetaL), -zE));
  }
  // Index 0 is lower pole (-Z), index 1 is upper pole (+Z), 2..6 upper ring, 7..11 lower ring.
  return [new Vec3(0, 0, -h), new Vec3(0, 0, h), ...upperRing, ...lowerRing];
}

function kiteIncenter(pole: Vec3, leftSide: Vec3, farTip: Vec3, rightSide: Vec3): Vec3 {
  const halfChord = rightSide.distanceTo(leftSide) * 0.5;
  const sinPoleHalf = halfChord / pole.distanceTo(leftSide);
  const sinFarHalf = halfChord / farTip.distanceTo(leftSide);
  const t = sinFarHalf / (sinPoleHalf + sinFarHalf);
  return pole.add(farTip.sub(pole).scale(t));
}

function buildHalfKites(
  vertices: readonly Vec3[],
  labels: readonly string[],
  isUpper: boolean,
  defaultRotationDeg: number,
): FaceInput[] {
  const pole = vertices[isUpper ? 1 : 0]!;
  const hintUp = new Vec3(0, 0, isUpper ? 1 : -1);
  return labels.map((defaultValue, i) => {
    const u0 = 2 + i;
    const l0 = 7 + i;
    const vIdx = isUpper
      ? [1, u0, l0, 2 + ((i + 1) % 5)]
      : [0, l0, u0, 7 + ((i + 4) % 5)];
    return {
      vertexIndices: vIdx,
      defaultValue,
      defaultRotationDeg,
      hintUp,
      frameOrigin: kiteIncenter(pole, vertices[vIdx[1]!]!, vertices[vIdx[2]!]!, vertices[vIdx[3]!]!),
    };
  });
}

function buildTrapezohedronSpec(
  shapeId: ShapeId,
  sizeMm: number,
  stretch: number,
  upperLabels: readonly string[],
  lowerLabels: readonly string[],
  defaultRotationDeg: number,
): PolyhedronSpec {
  const vertices = createTrapezohedronVertices(sizeMm, stretch);
  const faces: FaceInput[] = [
    ...buildHalfKites(vertices, upperLabels, true, defaultRotationDeg),
    ...buildHalfKites(vertices, lowerLabels, false, defaultRotationDeg),
  ];
  return buildPolyhedronSpec({
    shapeId,
    sizeMm,
    vertices,
    faces,
    printTipVertexIndex: 0,
    vertexGroups: vertices.map((_, i) => (i < 2 ? 'pole' : 'equator')),
  });
}

abstract class BaseTrapezohedronShape implements DieShape {
  public abstract readonly id: ShapeId;
  public abstract readonly displayName: string;
  public abstract readonly hasSixAndNine: boolean;
  public readonly faceCount = 10;
  public readonly defaultSizeMm = 16;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([
    STRETCH_PARAM_SPEC,
  ]);
  public readonly layoutPresets: readonly NumberingPreset[] = TRAP_PRESETS;

  protected abstract readonly upperLabels: readonly string[];
  protected abstract readonly lowerLabels: readonly string[];

  public build(
    sizeMm: number,
    params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    const presetId = resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const stretch = resolveParamValue(STRETCH_PARAM_SPEC, params);
    const defaultRotationDeg = PRESET_ROTATION_DEG[presetId] ?? 0;
    return buildTrapezohedronSpec(
      this.id, sizeMm, stretch, this.upperLabels, this.lowerLabels, defaultRotationDeg,
    );
  }
}

/** Pentagonal trapezohedron d10 die (0-9) with parametric pole stretch. */
export class D10TrapShape extends BaseTrapezohedronShape {
  public readonly id = 'd10-trap' as const;
  public readonly displayName = 'D10 Trapezohedron';
  public readonly hasSixAndNine = true;
  protected readonly upperLabels = D10_UPPER_LABELS;
  protected readonly lowerLabels = D10_LOWER_LABELS;
}

/** Percentile pentagonal trapezohedron d100 die (00-90) sharing exact d10 geometry. */
export class D100TrapShape extends BaseTrapezohedronShape {
  public readonly id = 'd100-trap' as const;
  public readonly displayName = 'D100 Percentile';
  public readonly hasSixAndNine = false;
  public override readonly layoutPresets: readonly NumberingPreset[] = D100_PRESETS;
  protected readonly upperLabels = D100_UPPER_LABELS;
  protected readonly lowerLabels = D100_LOWER_LABELS;
}
