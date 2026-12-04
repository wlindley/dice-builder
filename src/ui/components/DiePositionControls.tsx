import type { DiePatch, PartialStyleOverrides, ResolvedDieConfig } from '../../project';
import { SliderField } from './FieldControls';

export interface DiePositionControlsProps {
  readonly dieId: string;
  readonly resolved: ResolvedDieConfig;
  readonly overrides: PartialStyleOverrides;
  readonly onUpdateDie: (patch: DiePatch, coalesceKey?: string) => void;
}

type PositionOverrideKey =
  | 'offsetXMm'
  | 'offsetYMm'
  | 'rotationDeg'
  | 'twoDigitScale'
  | 'letterSpacingEm';

interface PositionSliderSpec {
  readonly key: PositionOverrideKey;
  readonly idSuffix: string;
  readonly label: string;
  readonly unit?: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly coalesceSuffix: string;
}

const POSITION_SLIDERS: readonly PositionSliderSpec[] = [
  { key: 'offsetXMm', idSuffix: 'offx', label: 'Offset X', unit: 'mm', min: -5, max: 5, step: 0.1, coalesceSuffix: 'offsetX' },
  { key: 'offsetYMm', idSuffix: 'offy', label: 'Offset Y', unit: 'mm', min: -5, max: 5, step: 0.1, coalesceSuffix: 'offsetY' },
  { key: 'rotationDeg', idSuffix: 'rot', label: 'Rotation', unit: '°', min: -180, max: 180, step: 5, coalesceSuffix: 'rotation' },
  { key: 'twoDigitScale', idSuffix: 'two-digit', label: '2-Digit Scale', min: 0.5, max: 1.0, step: 0.02, coalesceSuffix: 'twoDigitScale' },
  { key: 'letterSpacingEm', idSuffix: 'spacing', label: 'Letter Spacing', unit: 'em', min: -0.1, max: 0.3, step: 0.01, coalesceSuffix: 'letterSpacing' },
];

export function DiePositionControls({
  dieId,
  resolved,
  overrides,
  onUpdateDie,
}: DiePositionControlsProps) {
  return (
    <>
      {POSITION_SLIDERS.map((spec) => (
        <SliderField
          key={spec.key}
          id={`die-${spec.idSuffix}`}
          label={spec.label}
          unit={spec.unit}
          value={resolved[spec.key]}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          override={{
            isOverridden: overrides[spec.key] !== undefined,
            onReset: () => onUpdateDie({ styleOverrides: { [spec.key]: undefined } }),
          }}
          onChange={(val) =>
            onUpdateDie({ styleOverrides: { [spec.key]: val } }, `die:${dieId}:${spec.coalesceSuffix}`)
          }
        />
      ))}
    </>
  );
}
