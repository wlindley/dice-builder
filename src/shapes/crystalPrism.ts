import { Vec3 } from '../math';
import { buildPolyhedronSpec, type FaceInput } from './polyhedronBuilder';
import type {
  DieShape,
  NumberingPreset,
  PolyhedronSpec,
  ShapeId,
  ShapeParameterSpec,
} from './types';
import {
  resolveLayoutPresetId,
  resolveParamValue,
  validateSizeMm,
} from './validation';

const Z_UP = new Vec3(0, 0, 1);

const BODY_LENGTH_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'bodyLengthRatio',
  label: 'Body Length',
  min: 0.8,
  max: 2.0,
  step: 0.05,
  defaultValue: 1.25,
  unit: 'x',
});

const TIP_HEIGHT_SPEC: ShapeParameterSpec = Object.freeze({
  key: 'tipHeightRatio',
  label: 'Tip Height',
  min: 0.2,
  max: 0.9,
  step: 0.05,
  defaultValue: 0.45,
  unit: 'x',
});

const CRYSTAL_PRESETS: readonly NumberingPreset[] = Object.freeze([
  {
    id: 'standard',
    label: 'Standard',
    description: 'Upright numbering along the prism body faces.',
  },
]);

function circumradiusForWidth(sides: number, sizeMm: number): number {
  const cosHalf = Math.cos(Math.PI / sides);
  // Even prisms measure flat-to-flat (2r); odd prisms measure flat-to-ridge (r + R).
  const apothem =
    sides % 2 === 0 ? sizeMm * 0.5 : sizeMm / (1 + 1 / cosHalf);
  return apothem / cosHalf;
}

function createCrystalVertices(
  sides: number,
  sizeMm: number,
  bodyLengthRatio: number,
  tipHeightRatio: number,
): readonly Vec3[] {
  const radius = circumradiusForWidth(sides, sizeMm);
  const zBody = 0.5 * bodyLengthRatio * sizeMm;
  const zApex = zBody + tipHeightRatio * sizeMm;
  const theta0 = sides === 4 ? Math.PI / 4 : -Math.PI / 2;
  const step = (2 * Math.PI) / sides;

  const bottomRing: Vec3[] = [];
  const topRing: Vec3[] = [];
  for (let k = 0; k < sides; k++) {
    const angle = theta0 + k * step;
    const x = radius * Math.cos(angle);
    const y = radius * Math.sin(angle);
    bottomRing.push(new Vec3(x, y, -zBody));
    topRing.push(new Vec3(x, y, zBody));
  }
  return [new Vec3(0, 0, -zApex), new Vec3(0, 0, zApex), ...bottomRing, ...topRing];
}

function buildCrystalFaces(
  sides: number,
  labels: readonly string[],
): readonly FaceInput[] {
  const faces: FaceInput[] = [];
  for (let k = 0; k < sides; k++) {
    const next = (k + 1) % sides;
    const b0 = 2 + k;
    const b1 = 2 + next;
    const t0 = 2 + sides + k;
    const t1 = 2 + sides + next;
    faces.push({
      vertexIndices: [b0, b1, t1, t0],
      defaultValue: labels[k]!,
      hintUp: Z_UP,
    });
  }
  for (let k = 0; k < sides; k++) {
    const next = (k + 1) % sides;
    faces.push({ vertexIndices: [0, 2 + next, 2 + k], playable: false });
    faces.push({ vertexIndices: [1, 2 + sides + k, 2 + sides + next], playable: false });
  }
  return faces;
}

abstract class BaseCrystalPrismShape implements DieShape {
  public abstract readonly id: ShapeId;
  public abstract readonly displayName: string;
  public abstract readonly faceCount: number;
  protected abstract readonly sideLabels: readonly string[];

  public readonly defaultSizeMm = 14;
  public readonly hasSixAndNine = false;
  public readonly parameterSpecs: readonly ShapeParameterSpec[] = Object.freeze([
    BODY_LENGTH_SPEC,
    TIP_HEIGHT_SPEC,
  ]);
  public readonly layoutPresets: readonly NumberingPreset[] = CRYSTAL_PRESETS;

  public build(
    sizeMm: number,
    params?: Readonly<Record<string, number>>,
    layoutPresetId?: string,
  ): PolyhedronSpec {
    validateSizeMm(sizeMm);
    resolveLayoutPresetId(this.layoutPresets, layoutPresetId);
    const bodyLengthRatio = resolveParamValue(BODY_LENGTH_SPEC, params);
    const tipHeightRatio = resolveParamValue(TIP_HEIGHT_SPEC, params);
    const vertices = createCrystalVertices(
      this.faceCount,
      sizeMm,
      bodyLengthRatio,
      tipHeightRatio,
    );
    return buildPolyhedronSpec({
      shapeId: this.id,
      sizeMm,
      vertices,
      faces: buildCrystalFaces(this.faceCount, this.sideLabels),
      printTipVertexIndex: 0,
      vertexGroups: vertices.map((_, i) => (i < 2 ? 'pole' : 'shoulder')),
    });
  }
}

/** 4-sided crystal prism d4 die sized by flat-to-flat width. */
export class D4CrystalShape extends BaseCrystalPrismShape {
  public readonly id = 'd4-crystal' as const;
  public readonly displayName = 'd4 (Crystal)';
  public readonly faceCount = 4;
  protected readonly sideLabels = ['1', '2', '4', '3'];
}

/** 3-sided crystal prism d3 die sized by flat-to-ridge caliper width. */
export class D3CrystalShape extends BaseCrystalPrismShape {
  public readonly id = 'd3-crystal' as const;
  public readonly displayName = 'd3 (Crystal)';
  public readonly faceCount = 3;
  protected readonly sideLabels = ['1', '2', '3'];
}
