import { FaceFrame, Vec3 } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';
import type {
  DieShape,
  NumberingPreset,
  PolyhedronSpec,
  ShapeParameterSpec,
} from './types';
import { resolveLayoutPresetId, validateSizeMm } from './validation';

const HINT_UP = new Vec3(0, 0, 1);

const RHOMBIC_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (Opposite = 13)',
    description: 'Balanced layout where opposite rhombic faces sum to 13.',
  },
]);

// 6 positive-half face normals paired with their exact negated opposite normals (1<->12 .. 6<->7).
const RHOMBIC_FACES: readonly { readonly normal: Vec3; readonly label: string }[] = [
  { normal: new Vec3(0, 1, 1), label: '1' },
  { normal: new Vec3(0, -1, -1), label: '12' },
  { normal: new Vec3(0, -1, 1), label: '2' },
  { normal: new Vec3(0, 1, -1), label: '11' },
  { normal: new Vec3(1, 0, 1), label: '3' },
  { normal: new Vec3(-1, 0, -1), label: '10' },
  { normal: new Vec3(-1, 0, 1), label: '4' },
  { normal: new Vec3(1, 0, -1), label: '9' },
  { normal: new Vec3(1, 1, 0), label: '5' },
  { normal: new Vec3(-1, -1, 0), label: '8' },
  { normal: new Vec3(-1, 1, 0), label: '6' },
  { normal: new Vec3(1, -1, 0), label: '7' },
];

function createRhombicVertices(scale: number): readonly Vec3[] {
  const raw: Vec3[] = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        raw.push(new Vec3(sx, sy, sz));
      }
    }
  }
  for (const sign of [-2, 2]) {
    raw.push(new Vec3(sign, 0, 0));
    raw.push(new Vec3(0, sign, 0));
    raw.push(new Vec3(0, 0, sign));
  }
  return raw.map((v) => v.scale(scale));
}

function orderRhombusCcw(
  vertices: readonly Vec3[],
  rawNormal: Vec3,
  targetDot: number,
): readonly number[] {
  const indices: number[] = [];
  for (let i = 0; i < vertices.length; i++) {
    if (Math.abs(vertices[i]!.dot(rawNormal) - targetDot) < 1e-6) {
      indices.push(i);
    }
  }
  const unitNormal = rawNormal.normalized();
  const origin = unitNormal.scale(targetDot / rawNormal.length);
  const frame = FaceFrame.fromNormalAndHintUp(origin, unitNormal, HINT_UP);
  return indices
    .map((idx) => {
      const local = frame.toLocal(vertices[idx]!);
      return { idx, angle: Math.atan2(local.y, local.x) };
    })
    .sort((a, b) => a.angle - b.angle)
    .map((entry) => entry.idx);
}

/** Rhombic dodecahedral d12 die sized by opposite face-to-face distance. */
export class D12RhombicShape implements DieShape {
  public readonly id = 'd12-rhombic' as const;
  public readonly displayName = 'd12 (Rhombic)';
  public readonly faceCount = 12;
  public readonly defaultSizeMm = 18;
  public readonly hasSixAndNine = true;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([]);
  public readonly layoutPresets: readonly NumberingPreset[] = RHOMBIC_PRESETS;

  public build(
    sizeMm: number,
    _params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    // Unscaled normal (1, 1, 0) has length sqrt(2) and dot 2 with incident vertices => d = sqrt(2)*s.
    const scale = sizeMm / (2 * Math.SQRT2);
    const vertices = createRhombicVertices(scale);
    const targetDot = 2 * scale;

    const spec = buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      vertexGroups: vertices.map((_, i) => (i < 8 ? '3-way-corner' : '4-way-point')),
      faces: RHOMBIC_FACES.map((face) => ({
        vertexIndices: orderRhombusCcw(vertices, face.normal, targetDot),
        defaultValue: face.label,
        hintUp: HINT_UP,
      })),
    });
    // Cone apex at degree-4 vertices exceeds 90 deg even though rhombus edge angles are ~70.5 deg.
    return {
      ...spec,
      vertices: Object.freeze(
        spec.vertices.map((v) =>
          v.group === '4-way-point' && v.minEdgeAngleDeg <= 90 ? { ...v, isAcuteTip: true } : v,
        ),
      ),
    };
  }
}
