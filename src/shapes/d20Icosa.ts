import { Vec3 } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';
import type {
  DieShape,
  NumberingPreset,
  PolyhedronSpec,
  ShapeParameterSpec,
} from './types';
import { resolveLayoutPresetId, validateSizeMm } from './validation';

const PHI = (1 + Math.sqrt(5)) * 0.5;
const PHI_SQ = PHI * PHI;
const HINT_UP = new Vec3(0, 0, 1);

const D20_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard (Opposite = 21)',
    description: 'Classic balanced layout with 20 adjacent to 2, 8, and 14.',
  },
  {
    id: 'spindown',
    label: 'Spindown (Sequential)',
    description: 'Consecutive faces 20 down to 1 share an edge for life counting.',
  },
]);

// Opposite pairs of faces (2k <-> 2k+1) with classic D20 values: 20 adjacent to 2, 8, 14.
const STANDARD_FACES: readonly {
  readonly triple: readonly [number, number, number];
  readonly label: string;
}[] = [
  { triple: [0, 4, 6], label: '20' },
  { triple: [1, 5, 7], label: '1' },
  { triple: [0, 4, 8], label: '2' },
  { triple: [1, 5, 9], label: '19' },
  { triple: [3, 4, 6], label: '8' },
  { triple: [2, 5, 7], label: '13' },
  { triple: [0, 6, 10], label: '14' },
  { triple: [1, 7, 11], label: '7' },
  { triple: [0, 2, 8], label: '12' },
  { triple: [1, 3, 9], label: '9' },
  { triple: [0, 2, 10], label: '4' },
  { triple: [1, 3, 11], label: '17' },
  { triple: [4, 8, 11], label: '18' },
  { triple: [5, 9, 10], label: '3' },
  { triple: [3, 4, 11], label: '10' },
  { triple: [2, 5, 10], label: '11' },
  { triple: [3, 6, 9], label: '16' },
  { triple: [2, 7, 8], label: '5' },
  { triple: [6, 9, 10], label: '6' },
  { triple: [7, 8, 11], label: '15' },
];

// Hamiltonian path of edge-adjacent faces ordered from 20 down to 1.
const SPINDOWN_LABELS_BY_STANDARD_INDEX: readonly string[] = [
  '20', // [0,4,6]
  '7',  // [1,5,7]
  '19', // [0,4,8]
  '3',  // [1,5,9]
  '16', // [3,4,6]
  '6',  // [2,5,7]
  '13', // [0,6,10]
  '8',  // [1,7,11]
  '11', // [0,2,8]
  '2',  // [1,3,9]
  '12', // [0,2,10]
  '1',  // [1,3,11]
  '18', // [4,8,11]
  '4',  // [5,9,10]
  '17', // [3,4,11]
  '5',  // [2,5,10]
  '15', // [3,6,9]
  '10', // [2,7,8]
  '14', // [6,9,10]
  '9',  // [7,8,11]
];

function createIcosaVertices(sizeMm: number): readonly Vec3[] {
  // For edge length 2, face inradius is phi^2 / sqrt(3), so scale = sizeMm * sqrt(3) / (2 * phi^2).
  const s = (sizeMm * Math.sqrt(3)) / (2 * PHI_SQ);
  const raw: readonly Vec3[] = [
    new Vec3(0, 1, PHI),
    new Vec3(0, -1, -PHI),
    new Vec3(0, -1, PHI),
    new Vec3(0, 1, -PHI),
    new Vec3(1, PHI, 0),
    new Vec3(-1, -PHI, 0),
    new Vec3(-1, PHI, 0),
    new Vec3(1, -PHI, 0),
    new Vec3(PHI, 0, 1),
    new Vec3(-PHI, 0, -1),
    new Vec3(-PHI, 0, 1),
    new Vec3(PHI, 0, -1),
  ];
  return raw.map((v) => v.scale(s));
}

function orientTriangleOutward(
  triple: readonly [number, number, number],
  vertices: readonly Vec3[],
): readonly [number, number, number] {
  const [a, b, c] = triple;
  const va = vertices[a]!;
  const vb = vertices[b]!;
  const vc = vertices[c]!;
  const normal = vb.sub(va).cross(vc.sub(va));
  return normal.dot(va) > 0 ? [a, b, c] : [a, c, b];
}

/** Regular icosahedral d20 die sized by face-to-face width. */
export class D20IcosaShape implements DieShape {
  public readonly id = 'd20-icosa' as const;
  public readonly displayName = 'D20 Icosahedron';
  public readonly faceCount = 20;
  public readonly defaultSizeMm = 20;
  public readonly hasSixAndNine = true;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([]);
  public readonly layoutPresets: readonly NumberingPreset[] = D20_PRESETS;

  public build(
    sizeMm: number,
    _params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    const preset = resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const vertices = createIcosaVertices(sizeMm);

    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: STANDARD_FACES.map((entry, idx) => ({
        vertexIndices: orientTriangleOutward(entry.triple, vertices),
        defaultValue:
          preset === 'spindown'
            ? SPINDOWN_LABELS_BY_STANDARD_INDEX[idx]!
            : entry.label,
        hintUp: HINT_UP,
      })),
    });
  }
}
