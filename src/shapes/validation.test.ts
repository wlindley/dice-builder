import { describe, expect, it } from 'vitest';
import {
  resolveLayoutPresetId,
  resolveParamValue,
  validateSizeMm,
} from './validation';
import type { NumberingPreset, ShapeParameterSpec } from './types';

describe('validation', () => {
  const presets: readonly NumberingPreset[] = [
    { id: 'standard', label: 'Standard', description: 'Balanced' },
    { id: 'spindown', label: 'Spindown', description: 'Sequential' },
  ];

  const paramSpecs: readonly ShapeParameterSpec[] = [
    {
      key: 'stretch',
      label: 'Pole Stretch',
      min: 0.75,
      max: 1.35,
      step: 0.05,
      defaultValue: 1.0,
      unit: 'x',
    },
  ];

  it('accepts positive finite sizeMm', () => {
    expect(() => validateSizeMm(16)).not.toThrow();
    expect(() => validateSizeMm(0.01)).not.toThrow();
  });

  it('rejects zero, negative, NaN, and Infinity sizeMm', () => {
    expect(() => validateSizeMm(0)).toThrow(/sizeMm/i);
    expect(() => validateSizeMm(-5)).toThrow(/sizeMm/i);
    expect(() => validateSizeMm(Number.NaN)).toThrow(/sizeMm/i);
    expect(() => validateSizeMm(Number.POSITIVE_INFINITY)).toThrow(/sizeMm/i);
  });

  it('resolves default and explicit layout presets and rejects unknown or empty presets', () => {
    expect(resolveLayoutPresetId(presets, undefined)).toBe('standard');
    expect(resolveLayoutPresetId(presets, 'spindown')).toBe('spindown');
    expect(() => resolveLayoutPresetId(presets, 'unknown')).toThrow(/preset/i);
    expect(() => resolveLayoutPresetId([], undefined)).toThrow(/preset/i);
  });

  it('resolves default and valid parameter values and rejects invalid ones', () => {
    expect(resolveParamValue(paramSpecs[0]!, undefined)).toBe(1.0);
    expect(resolveParamValue(paramSpecs[0]!, { stretch: 0.75 })).toBe(0.75);
    expect(resolveParamValue(paramSpecs[0]!, { stretch: 1.35 })).toBe(1.35);
    expect(() => resolveParamValue(paramSpecs[0]!, { stretch: 0.5 })).toThrow(/stretch/i);
    expect(() => resolveParamValue(paramSpecs[0]!, { stretch: 1.5 })).toThrow(/stretch/i);
    expect(() => resolveParamValue(paramSpecs[0]!, { stretch: Number.NaN })).toThrow(
      /stretch/i,
    );
  });
});
