import { Vec3 } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';
import type {
  DieShape,
  NumberingPreset,
  PolyhedronSpec,
  ShapeParameterSpec,
} from './types';
import { resolveLayoutPresetId, validateSizeMm } from './validation';

const D6_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (Opposite = 7)',
    description: 'Classic balanced layout where opposite faces sum to 7.',
  },
]);

const CUBE_FACES: readonly {
  readonly loop: readonly [number, number, number, number];
  readonly label: string;
  readonly hintUp: Vec3;
}[] = [
  { loop: [4, 5, 6, 7], label: '1', hintUp: new Vec3(0, 1, 0) },
  { loop: [7, 6, 2, 3], label: '2', hintUp: new Vec3(0, 0, 1) },
  { loop: [5, 1, 2, 6], label: '3', hintUp: new Vec3(0, 0, 1) },
  { loop: [0, 4, 7, 3], label: '4', hintUp: new Vec3(0, 0, 1) },
  { loop: [0, 1, 5, 4], label: '5', hintUp: new Vec3(0, 0, 1) },
  { loop: [3, 2, 1, 0], label: '6', hintUp: new Vec3(0, 1, 0) },
];

function createCubeVertices(halfMm: number): readonly Vec3[] {
  return [
    new Vec3(-halfMm, -halfMm, -halfMm),
    new Vec3(halfMm, -halfMm, -halfMm),
    new Vec3(halfMm, halfMm, -halfMm),
    new Vec3(-halfMm, halfMm, -halfMm),
    new Vec3(-halfMm, -halfMm, halfMm),
    new Vec3(halfMm, -halfMm, halfMm),
    new Vec3(halfMm, halfMm, halfMm),
    new Vec3(-halfMm, halfMm, halfMm),
  ];
}

/** Regular hexahedral d6 die sized by face-to-face width. */
export class D6CubeShape implements DieShape {
  public readonly id = 'd6-cube' as const;
  public readonly displayName = 'D6 Cube';
  public readonly faceCount = 6;
  public readonly defaultSizeMm = 16;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([]);
  public readonly layoutPresets: readonly NumberingPreset[] = D6_PRESETS;

  public build(
    sizeMm: number,
    _params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const vertices = createCubeVertices(sizeMm * 0.5);

    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: CUBE_FACES.map((f) => ({
        vertexIndices: f.loop,
        defaultValue: f.label,
        hintUp: f.hintUp,
      })),
    });
  }
}
