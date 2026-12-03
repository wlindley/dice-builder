import { Vec3 } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';
import type {
  DieShape,
  NumberingPreset,
  PolyhedronSpec,
  ShapeParameterSpec,
} from './types';
import { resolveLayoutPresetId, validateSizeMm } from './validation';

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

function createOctaVertices(sizeMm: number): readonly Vec3[] {
  // Face plane x + y + z = R has inradius R / sqrt(3), so R = sizeMm * sqrt(3) / 2.
  const r = sizeMm * Math.sqrt(3) * 0.5;
  return [
    new Vec3(0, 0, -r),
    new Vec3(r, 0, 0),
    new Vec3(0, r, 0),
    new Vec3(-r, 0, 0),
    new Vec3(0, -r, 0),
    new Vec3(0, 0, r),
  ];
}

/** Regular octahedral d8 die sized by face-to-face width. */
export class D8OctaShape implements DieShape {
  public readonly id = 'd8-octa' as const;
  public readonly displayName = 'D8 Octahedron';
  public readonly faceCount = 8;
  public readonly defaultSizeMm = 16;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([]);
  public readonly layoutPresets: readonly NumberingPreset[] = D8_PRESETS;

  public build(
    sizeMm: number,
    _params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const vertices = createOctaVertices(sizeMm);

    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: OCTA_FACES.map((f) => ({
        vertexIndices: f.loop,
        defaultValue: f.label,
        hintUp: f.hintUp,
      })),
    });
  }
}
