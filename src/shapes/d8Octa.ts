import { Vec3 } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';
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

const STRETCH_PARAM_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'stretch',
  label: 'Pole Stretch',
  min: 0.65,
  max: 1.65,
  step: 0.05,
  defaultValue: 1.0,
  unit: 'x',
});

const D8_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (Opposite = 9)',
    description: 'Balanced layout where opposite faces sum to 9.',
  },
]);

// Upper faces (+Z) paired with exact opposite lower faces (-Z) summing to 9.
const OCTA_FACES: readonly {
  readonly loop: readonly [number, number, number];
  readonly label: string;
  readonly hintUp: Vec3;
}[] = [
  { loop: [1, 2, 5], label: '1', hintUp: new Vec3(0, 0, 1) },
  { loop: [2, 3, 5], label: '2', hintUp: new Vec3(0, 0, 1) },
  { loop: [3, 4, 5], label: '3', hintUp: new Vec3(0, 0, 1) },
  { loop: [4, 1, 5], label: '4', hintUp: new Vec3(0, 0, 1) },
  { loop: [4, 3, 0], label: '8', hintUp: new Vec3(0, 0, -1) },
  { loop: [1, 4, 0], label: '7', hintUp: new Vec3(0, 0, -1) },
  { loop: [2, 1, 0], label: '6', hintUp: new Vec3(0, 0, -1) },
  { loop: [3, 2, 0], label: '5', hintUp: new Vec3(0, 0, -1) },
];

function createOctaVertices(sizeMm: number, stretch: number): readonly Vec3[] {
  // Plane x/r + y/r + z/h = 1 with h = stretch * r has inradius r*s / sqrt(2*s^2 + 1).
  const inradius = sizeMm * 0.5;
  const h = inradius * Math.sqrt(2 * stretch * stretch + 1);
  const r = h / stretch;
  return [
    new Vec3(0, 0, -h),
    new Vec3(r, 0, 0),
    new Vec3(0, r, 0),
    new Vec3(-r, 0, 0),
    new Vec3(0, -r, 0),
    new Vec3(0, 0, h),
  ];
}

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

/** Octahedral d8 die sized by face-to-face width with parametric pole stretch. */
export class D8OctaShape implements DieShape {
  public readonly id = 'd8-octa' as const;
  public readonly displayName = 'D8 Octahedron';
  public readonly faceCount = 8;
  public readonly defaultSizeMm = 16;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([
    STRETCH_PARAM_SPEC,
  ]);
  public readonly layoutPresets: readonly NumberingPreset[] = D8_PRESETS;

  public build(
    sizeMm: number,
    params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const stretch = resolveParamValue(STRETCH_PARAM_SPEC, params);
    const vertices = createOctaVertices(sizeMm, stretch);

    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: OCTA_FACES.map((f) => ({
        vertexIndices: f.loop,
        defaultValue: f.label,
        hintUp: f.hintUp,
        frameOrigin: triangleIncenter(
          vertices[f.loop[0]]!,
          vertices[f.loop[1]]!,
          vertices[f.loop[2]]!,
        ),
      })),
      printTipVertexIndex: 0,
      vertexGroups: vertices.map((_, idx) => (idx === 0 || idx === 5 ? 'pole' : 'equator')),
    });
  }
}
