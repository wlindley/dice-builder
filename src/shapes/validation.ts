import type { NumberingPreset, ShapeParameterSpec } from './types';

const PARAM_BOUND_EPSILON = 1e-9;

/** Validates that a die size in millimeters is finite and strictly positive. */
export function validateSizeMm(sizeMm: number): void {
  if (!Number.isFinite(sizeMm) || sizeMm <= 0) {
    throw new Error(`Invalid sizeMm (${sizeMm}): must be a finite number > 0`);
  }
}

/** Resolves an optional layout preset ID against a shape's declared presets. */
export function resolveLayoutPresetId(
  presets: readonly NumberingPreset[],
  layoutPresetId: string | undefined,
): string {
  if (presets.length === 0) {
    throw new Error('Shape must declare at least one layout preset');
  }
  const target = layoutPresetId ?? presets[0]!.id;
  if (!presets.some((preset) => preset.id === target)) {
    throw new Error(`Unknown layout preset "${target}"`);
  }
  return target;
}

/** Resolves and validates a numeric shape parameter against its spec bounds. */
export function resolveParamValue(
  spec: ShapeParameterSpec,
  params: Readonly<Record<string, number>> | undefined,
): number {
  const raw = params?.[spec.key];
  if (raw === undefined) {
    return spec.defaultValue;
  }
  if (
    !Number.isFinite(raw) ||
    raw < spec.min - PARAM_BOUND_EPSILON ||
    raw > spec.max + PARAM_BOUND_EPSILON
  ) {
    throw new Error(
      `Invalid parameter "${spec.key}" (${raw}): must be within [${spec.min}, ${spec.max}]`,
    );
  }
  return raw;
}
