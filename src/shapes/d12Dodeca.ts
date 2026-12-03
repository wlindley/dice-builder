import { FaceFrame, Vec3 } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';
import type {
  DieShape,
  NumberingPreset,
  PolyhedronSpec,
  ShapeParameterSpec,
} from './types';
import { resolveLayoutPresetId, validateSizeMm } from './validation';

const PHI = (1 + Math.sqrt(5)) * 0.5;
const INV_PHI = 1 / PHI;
const PHI_SQ = PHI * PHI;
const HINT_UP = new Vec3(0, 0, 1);

const D12_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (Opposite = 13)',
    description: 'Balanced layout where opposite faces sum to 13.',
  },
]);

// 6 positive-half face normals paired with their exact negated opposite normals (index 2k <-> 2k+1).
const DODECA_FACE_SPECS: readonly { readonly normal: Vec3; readonly label: string }[] = [
  { normal: new Vec3(0, 1, PHI), label: '1' },
  { normal: new Vec3(0, -1, -PHI), label: '12' },
  { normal: new Vec3(0, -1, PHI), label: '2' },
  { normal: new Vec3(0, 1, -PHI), label: '11' },
  { normal: new Vec3(PHI, 0, 1), label: '3' },
  { normal: new Vec3(-PHI, 0, -1), label: '10' },
  { normal: new Vec3(-PHI, 0, 1), label: '4' },
  { normal: new Vec3(PHI, 0, -1), label: '9' },
  { normal: new Vec3(1, PHI, 0), label: '5' },
  { normal: new Vec3(-1, -PHI, 0), label: '8' },
  { normal: new Vec3(-1, PHI, 0), label: '6' },
  { normal: new Vec3(1, -PHI, 0), label: '7' },
];

function createDodecaVertices(sizeMm: number): readonly Vec3[] {
  // Unscaled face plane normal (0, 1, phi) has dot product phi^2 with incident vertices.
  const scale = (sizeMm * Math.sqrt(1 + PHI_SQ)) / (2 * PHI_SQ);
  const raw: Vec3[] = [];
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        raw.push(new Vec3(sx, sy, sz));
      }
    }
  }
  for (const s1 of [-1, 1]) {
    for (const s2 of [-1, 1]) {
      raw.push(new Vec3(0, s1 * PHI, s2 * INV_PHI));
      raw.push(new Vec3(s2 * INV_PHI, 0, s1 * PHI));
      raw.push(new Vec3(s1 * PHI, s2 * INV_PHI, 0));
    }
  }
  return raw.map((v) => v.scale(scale));
}

function orderPentagonCcw(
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

/** Regular dodecahedral d12 die sized by face-to-face width. */
export class D12DodecaShape implements DieShape {
  public readonly id = 'd12-dodeca' as const;
  public readonly displayName = 'D12 Dodecahedron';
  public readonly faceCount = 12;
  public readonly defaultSizeMm = 18;
  public readonly hasSixAndNine = true;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([]);
  public readonly layoutPresets: readonly NumberingPreset[] = D12_PRESETS;

  public build(
    sizeMm: number,
    _params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const vertices = createDodecaVertices(sizeMm);
    const scale = (sizeMm * Math.sqrt(1 + PHI_SQ)) / (2 * PHI_SQ);
    const targetDot = PHI_SQ * scale;

    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: DODECA_FACE_SPECS.map((spec) => ({
        vertexIndices: orderPentagonCcw(vertices, spec.normal, targetDot),
        defaultValue: spec.label,
        hintUp: HINT_UP,
      })),
    });
  }
}
