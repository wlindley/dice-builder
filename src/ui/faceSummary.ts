import { type DiceProject, type FaceContent, resolveDieConfig } from '../project';
import { type ShapeId, type ShapeRegistry, defaultShapeRegistry } from '../shapes';
import { findBuiltinSymbol } from '../vector';

export interface DieFaceDescriptor {
  readonly faceIndex: number;
  readonly defaultText: string;
  readonly displayLabel: string;
  readonly hasOverride: boolean;
}

const NUMERIC_PART_RE = /^\d+$/;

function parseNumericParts(label: string): readonly number[] | null {
  const parts = label.split('·');
  if (parts.length === 0) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!NUMERIC_PART_RE.test(part)) return null;
    nums.push(Number(part));
  }
  return nums.sort((a, b) => a - b);
}

function getNumericSortKey(descriptor: DieFaceDescriptor, isBlank: boolean): readonly number[] | null {
  const fromLabel = parseNumericParts(descriptor.displayLabel);
  if (fromLabel !== null) return fromLabel;
  // Blank faces have no label text, so sort them at their underlying numeric slot.
  return isBlank ? parseNumericParts(descriptor.defaultText) : null;
}

function compareDescriptors(
  a: { readonly descriptor: DieFaceDescriptor; readonly numericKey: readonly number[] | null },
  b: { readonly descriptor: DieFaceDescriptor; readonly numericKey: readonly number[] | null },
): number {
  const ka = a.numericKey;
  const kb = b.numericKey;
  if (ka !== null && kb !== null) {
    const minLen = Math.min(ka.length, kb.length);
    for (let i = 0; i < minLen; i++) {
      if (ka[i] !== kb[i]) return ka[i]! - kb[i]!;
    }
    if (ka.length !== kb.length) return ka.length - kb.length;
    return a.descriptor.faceIndex - b.descriptor.faceIndex;
  }
  if (ka !== null) return -1;
  if (kb !== null) return 1;
  const labelCmp = a.descriptor.displayLabel.localeCompare(b.descriptor.displayLabel);
  return labelCmp !== 0 ? labelCmp : a.descriptor.faceIndex - b.descriptor.faceIndex;
}

function resolveSymbolLabel(symbolId: string): string {
  try {
    return findBuiltinSymbol(symbolId).displayName;
  } catch {
    return symbolId;
  }
}

type LabelResolver = (content: FaceContent, defaultText: string, project: DiceProject) => string;

const DISPLAY_LABEL_RESOLVERS: Readonly<Record<FaceContent['kind'], LabelResolver>> = {
  number: (_content, defaultText) => defaultText,
  blank: () => 'Blank',
  text: (content, defaultText) => (content.kind === 'text' ? content.value.trim() || 'Text' : defaultText),
  symbol: (content, defaultText) =>
    content.kind === 'symbol' ? resolveSymbolLabel(content.symbolId) : defaultText,
  svg: (content, defaultText, project) =>
    content.kind === 'svg' ? (project.assets.svgs[content.assetId]?.name.trim() || 'SVG') : defaultText,
};

function resolveDisplayLabel(
  content: FaceContent | undefined,
  defaultText: string,
  project: DiceProject,
): string {
  if (!content) return defaultText;
  return DISPLAY_LABEL_RESOLVERS[content.kind](content, defaultText, project);
}

/** Builds numerically sorted display descriptors for every face of a die. */
export function getDieFaceDescriptors(
  project: DiceProject,
  dieId: string,
  registry: ShapeRegistry = defaultShapeRegistry,
): readonly DieFaceDescriptor[] {
  const die = project.dice.find((entry) => entry.id === dieId);
  if (!die) return [];

  const resolved = resolveDieConfig(project, dieId, registry);
  const spec = registry
    .byId(resolved.shapeId)
    .build(resolved.effectiveSizeMm, resolved.shapeParams, resolved.layoutPresetId);

  const keyed = spec.faces.map((face) => {
    const defaultText = face.slots.map((slot) => slot.defaultValue).join('·');
    const override = die.faces[String(face.faceIndex)];
    const hasOverride = override !== undefined && Object.keys(override).length > 0;
    const isBlank = override?.content?.kind === 'blank';
    const displayLabel = resolveDisplayLabel(override?.content, defaultText, project);
    const descriptor: DieFaceDescriptor = {
      faceIndex: face.faceIndex,
      defaultText,
      displayLabel,
      hasOverride,
    };
    return { descriptor, numericKey: getNumericSortKey(descriptor, isBlank) };
  });

  keyed.sort(compareDescriptors);
  return keyed.map((entry) => entry.descriptor);
}

/** Returns a deterministic unused die id for adding another die of `shapeId`. */
export function createUniqueDieId(project: DiceProject, shapeId: ShapeId): string {
  const used = new Set(project.dice.map((die) => die.id));
  if (!used.has(shapeId)) return shapeId;
  let suffix = 2;
  while (used.has(`${shapeId}-${suffix}`)) {
    suffix += 1;
  }
  return `${shapeId}-${suffix}`;
}

/** Circularly steps face selection forward (+1) or backward (-1) along `orderedFaceIndices`. */
export function stepOrderedFaceIndex(
  current: number | null,
  orderedFaceIndices: readonly number[],
  delta: -1 | 1,
): number | null {
  const count = orderedFaceIndices.length;
  if (count === 0) return null;
  if (current === null) {
    return delta > 0 ? orderedFaceIndices[0]! : orderedFaceIndices[count - 1]!;
  }
  const pos = orderedFaceIndices.indexOf(current);
  if (pos === -1) {
    return delta > 0 ? orderedFaceIndices[0]! : orderedFaceIndices[count - 1]!;
  }
  return orderedFaceIndices[(pos + delta + count) % count]!;
}
