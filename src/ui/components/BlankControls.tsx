import type { BlankFitMode, DefaultsPatch, StyleConfig } from '../../project';
import { evaluateBlankClearance } from '../blankClearance';
import type { PreviewMode } from '../useWorkspaceEffects';
import { SelectField, SliderField } from './FieldControls';

export interface BlankControlsProps {
  readonly defaults: StyleConfig;
  readonly maxEngravingDepthMm: number;
  readonly previewMode?: PreviewMode;
  readonly onUpdateDefaults: (patch: DefaultsPatch, coalesceKey?: string) => void;
  readonly onSetPreviewMode?: (mode: PreviewMode) => void;
}

const BLANK_SIZING_OPTIONS = [
  { value: 'snug', label: 'Snug Fit (Auto)' },
  { value: 'custom', label: 'Custom Wall Thickness' },
] as const;

export function BlankControls({
  defaults,
  maxEngravingDepthMm,
  previewMode = 'master',
  onUpdateDefaults,
  onSetPreviewMode,
}: BlankControlsProps) {
  const isSnug = defaults.blankFitMode === 'snug';
  const effectiveWallMm = maxEngravingDepthMm + defaults.blankClearanceMm;
  const clearance = evaluateBlankClearance(defaults.blankWallThicknessMm, maxEngravingDepthMm);

  return (
    <>
      <SelectField
        id="set-blank-fit"
        label="Blank Sizing"
        value={defaults.blankFitMode}
        options={BLANK_SIZING_OPTIONS}
        onChange={(v) => onUpdateDefaults({ blankFitMode: v as BlankFitMode })}
      />

      {isSnug ? (
        <>
          <SliderField
            id="set-blank-clearance"
            label="Clearance Past Numbers"
            unit="mm"
            value={defaults.blankClearanceMm}
            min={0.05}
            max={2.0}
            step={0.05}
            onChange={(blankClearanceMm) =>
              onUpdateDefaults({ blankClearanceMm }, 'set:blankClearance')
            }
          />
          <p className="blank-summary" style={{ color: defaults.blankClearanceMm < 0.1 ? '#fde68a' : undefined }}>
            {`Effective wall: ${effectiveWallMm.toFixed(2)} mm (+${defaults.blankClearanceMm.toFixed(2)} mm past ${maxEngravingDepthMm.toFixed(2)} mm numbers)`}
          </p>
        </>
      ) : (
        <>
          <SliderField
            id="set-blank-wall"
            label="Blank Wall Thickness"
            unit="mm"
            value={defaults.blankWallThicknessMm}
            min={0.2}
            max={4.0}
            step={0.05}
            onChange={(blankWallThicknessMm) =>
              onUpdateDefaults({ blankWallThicknessMm }, 'set:blankWall')
            }
          />
          <div className="blank-clearance-row">
            <span style={{ color: clearance.color }}>{clearance.label}</span>
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => onUpdateDefaults({ blankFitMode: 'snug' })}
            >
              Switch to Snug Fit
            </button>
          </div>
        </>
      )}

      {onSetPreviewMode && (
        <div className="inline-actions">
          {previewMode !== 'xray' && (
            <button type="button" className="btn btn-xs" onClick={() => onSetPreviewMode('xray')}>
              X-Ray
            </button>
          )}
          {previewMode !== 'blank' && (
            <button type="button" className="btn btn-xs" onClick={() => onSetPreviewMode('blank')}>
              Insert Blank
            </button>
          )}
          {previewMode !== 'master' && (
            <button type="button" className="btn btn-xs" onClick={() => onSetPreviewMode('master')}>
              Back to Master
            </button>
          )}
        </div>
      )}
    </>
  );
}
