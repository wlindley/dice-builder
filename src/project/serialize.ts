import { type ShapeRegistry, defaultShapeRegistry } from '../shapes';
import type { DiceProject } from './types';
import { validateProjectObject } from './validateProject';

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .filter(([, val]) => val !== undefined)
      // ASCII/UTF-16 code-unit sort guarantees locale-independent git diffs.
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const sorted: Record<string, unknown> = {};
    for (const [key, val] of entries) {
      sorted[key] = canonicalize(val);
    }
    return sorted;
  }
  return value;
}

/** Serializes a project into deterministic canonical JSON with trailing newline. */
export function serializeProject(project: DiceProject): string {
  return `${JSON.stringify(canonicalize(project), null, 2)}\n`;
}

/** Parses and strictly validates a canonical or hand-edited project JSON string. */
export function deserializeProject(
  jsonText: string,
  registry: ShapeRegistry = defaultShapeRegistry,
): DiceProject {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid JSON: ${detail}`);
  }
  return validateProjectObject(parsed, registry);
}
