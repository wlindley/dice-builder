import { FaceFrame, Vec3, inscribedRadius2D } from '../math';
import { buildPolyhedronSpec } from './polyhedronBuilder';
import type {
  DieShape,
  FaceSlotSpec,
  NumberingPreset,
  PolyhedronSpec,
  ShapeParameterSpec,
} from './types';
import { resolveLayoutPresetId, validateSizeMm } from './validation';

const D4_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'top-read',
    label: 'Top-Read (Apex)',
    description: 'Numbers placed near each upper vertex corner.',
  },
  {
    id: 'bottom-read',
    label: 'Bottom-Read (Base)',
    description: 'Numbers placed along each bottom edge.',
  },
]);

interface D4SlotPlacement {
  readonly anchorScale: number;
  readonly maxRadiusFraction: number;
}

const SLOT_PLACEMENTS: Readonly<Record<string, D4SlotPlacement>> = {
  'top-read': { anchorScale: 0.4, maxRadiusFraction: 0.6 },
  'bottom-read': { anchorScale: -0.268, maxRadiusFraction: 0.464 },
};

// Faces ordered so face k is opposite vertex k, with outward CCW vertex loops.
const FACE_LOOPS: readonly (readonly [number, number, number])[] = [
  [1, 2, 3],
  [2, 0, 3],
  [0, 1, 3],
  [0, 2, 1],
];

const RAD_TO_DEG = 180 / Math.PI;

function normalizeSignedDeg(deg: number): number {
  let wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
  if (wrapped <= -180) {
    wrapped += 360;
  }
  return wrapped;
}

function createTetraVertices(heightMm: number): readonly Vec3[] {
  const inradius = heightMm * 0.25;
  const circumradius = heightMm * 0.75;
  const baseRadius = (heightMm * Math.SQRT2) * 0.5;
  const angle120 = (2 * Math.PI) / 3;
  return [
    new Vec3(baseRadius, 0, -inradius),
    new Vec3(baseRadius * Math.cos(angle120), baseRadius * Math.sin(angle120), -inradius),
    new Vec3(baseRadius * Math.cos(2 * angle120), baseRadius * Math.sin(2 * angle120), -inradius),
    new Vec3(0, 0, circumradius),
  ];
}

function buildD4FaceSlots(
  loop: readonly [number, number, number],
  vertices: readonly Vec3[],
  hintUp: Vec3,
  placement: D4SlotPlacement,
): readonly FaceSlotSpec[] {
  const pts = loop.map((idx) => vertices[idx]!);
  const center = pts[0]!.add(pts[1]!).add(pts[2]!).scale(1 / 3);
  const normal = pts[1]!.sub(pts[0]!).cross(pts[2]!.sub(pts[0]!)).normalized();
  const frame = FaceFrame.fromNormalAndHintUp(center, normal, hintUp);
  const localPts = pts.map((p) => frame.toLocal(p));
  const rIn = inscribedRadius2D(localPts);
  const maxRadiusMm = rIn * placement.maxRadiusFraction;

  return Object.freeze(
    loop.map((vIdx, slotIndex) => {
      const localV = localPts[slotIndex]!;
      // Rotate glyph +Y toward localV so top-read and bottom-read both face the apex vertex.
      const angleDeg = Math.atan2(localV.y, localV.x) * RAD_TO_DEG;
      return {
        slotIndex,
        anchor2D: localV.scale(placement.anchorScale),
        rotationDeg: normalizeSignedDeg(angleDeg - 90),
        maxRadiusMm,
        defaultValue: String(vIdx + 1),
      };
    }),
  );
}

/** Regular tetrahedral d4 die sized by vertex-to-opposite-face height. */
export class D4TetraShape implements DieShape {
  public readonly id = 'd4-tetra' as const;
  public readonly displayName = 'D4 Tetrahedron';
  public readonly faceCount = 4;
  public readonly defaultSizeMm = 20;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([]);
  public readonly layoutPresets: readonly NumberingPreset[] = D4_PRESETS;

  public build(
    sizeMm: number,
    _params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    const presetId = resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const placement = SLOT_PLACEMENTS[presetId]!;
    const vertices = createTetraVertices(sizeMm);

    const faces = FACE_LOOPS.map((loop, faceIdx) => {
      const hintUp = faceIdx === 3 ? new Vec3(0, 1, 0) : new Vec3(0, 0, 1);
      return {
        vertexIndices: loop,
        hintUp,
        slots: buildD4FaceSlots(loop, vertices, hintUp, placement),
      };
    });

    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces,
      vertexGroups: vertices.map(() => 'tip'),
    });
  }
}
