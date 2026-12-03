import { type DiceProject, resolveDieConfig } from '../project';
import { type ShapeId, type ShapeRegistry, defaultShapeRegistry } from '../shapes';

export interface DieFaceDescriptor {
  readonly faceIndex: number;
  readonly defaultText: string;
  readonly displayLabel: string;
  readonly hasOverride: boolean;
}

/** Builds display descriptors for every face of a die from its PolyhedronSpec and overrides. */
export function getDieFaceDescriptors(
  project: DiceProject,
  dieId: string,
  registry: ShapeRegistry = defaultShapeRegistry,
): readonly DieFaceDescriptor[] {
  const die = project.dice.find((entry) => entry.id === dieId);
  if (!die) {
    return [];
  }
  const resolved = resolveDieConfig(project, dieId, registry);
  const spec = registry
    .byId(resolved.shapeId)
    .build(resolved.effectiveSizeMm, resolved.shapeParams, resolved.layoutPresetId);

  return spec.faces.map((face) => {
    const defaultText = face.slots.map((slot) => slot.defaultValue).join('·');
    const override = die.faces[String(face.faceIndex)];
    const hasOverride = override !== undefined && Object.keys(override).length > 0;
    let displayLabel = defaultText;
    if (override?.content?.kind === 'blank') {
      displayLabel = 'Blank';
    } else if (override?.content?.kind === 'text') {
      displayLabel = override.content.value.trim() || 'Text';
    }
    return { faceIndex: face.faceIndex, defaultText, displayLabel, hasOverride };
  });
}

/** Returns a deterministic unused die id for adding another die of `shapeId`. */
export function createUniqueDieId(project: DiceProject, shapeId: ShapeId): string {
  const used = new Set(project.dice.map((die) => die.id));
  if (!used.has(shapeId)) {
    return shapeId;
  }
  let suffix = 2;
  while (used.has(`${shapeId}-${suffix}`)) {
    suffix += 1;
  }
  return `${shapeId}-${suffix}`;
}

/** Circularly steps face selection forward (+1) or backward (-1). */
export function stepFaceIndex(
  current: number | null,
  faceCount: number,
  delta: -1 | 1,
): number | null {
  if (faceCount <= 0) {
    return null;
  }
  if (current === null) {
    return delta > 0 ? 0 : faceCount - 1;
  }
  return (current + delta + faceCount) % faceCount;
}
