import {
  type DiceProject,
  type DieConfig,
  type FaceOverride,
  resolveFaceConfig,
} from '../../project';
import { getDieFaceDescriptors } from '../faceSummary';
import { FontSelectField, SelectField, SliderField } from './FieldControls';

export interface FaceInspectorProps {
  readonly project: DiceProject;
  readonly die: DieConfig;
  readonly faceIndex: number | null;
  readonly onUpdateFace: (faceIndex: number, patch: FaceOverride, coalesceKey?: string) => void;
  readonly onClearFace: (faceIndex: number) => void;
}

const CONTENT_KIND_OPTIONS = [
  { value: 'number', label: 'Default Number' },
  { value: 'text', label: 'Custom Text' },
  { value: 'blank', label: 'Blank' },
] as const;

const INDICATOR_MODE_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'Force On' },
  { value: 'off', label: 'Force Off' },
] as const;

export function FaceInspector(props: FaceInspectorProps) {
  const { project, die, faceIndex, onUpdateFace, onClearFace } = props;

  if (faceIndex === null) {
    return (
      <div className="empty-hint">
        Click any face on the 3D die or choose a face chip in the left navigator to edit face content and per-face overrides.
      </div>
    );
  }

  const descriptor = getDieFaceDescriptors(project, die.id).find((f) => f.faceIndex === faceIndex);
  const defaultText = descriptor?.defaultText ?? String(faceIndex + 1);
  const resolved = resolveFaceConfig(project, die.id, faceIndex, defaultText);
  const ov = die.faces[String(faceIndex)];
  const hasAnyOverride = ov !== undefined && Object.keys(ov).length > 0;

  const indicatorMode =
    ov?.showIndicator69 === undefined ? 'auto' : ov.showIndicator69 ? 'on' : 'off';

  const handleContentKind = (kind: 'number' | 'text' | 'blank') => {
    if (kind === 'number') {
      onUpdateFace(faceIndex, { content: undefined });
    } else if (kind === 'blank') {
      onUpdateFace(faceIndex, { content: { kind: 'blank' } });
    } else {
      const value = resolved.content.kind === 'text' ? resolved.content.value : defaultText;
      onUpdateFace(faceIndex, { content: { kind: 'text', value } });
    }
  };

  return (
    <>
      <div className="field-head">
        <h2 className="section-head" style={{ margin: 0 }}>
          Face {faceIndex + 1} ({defaultText})
        </h2>
        <button
          type="button"
          className="btn btn-xs"
          disabled={!hasAnyOverride}
          onClick={() => onClearFace(faceIndex)}
        >
          Reset Face Overrides
        </button>
      </div>

      <SelectField
        id="face-content-kind"
        label="Face Content"
        value={resolved.content.kind}
        options={CONTENT_KIND_OPTIONS}
        override={{ isOverridden: ov?.content !== undefined, onReset: () => onUpdateFace(faceIndex, { content: undefined }) }}
        onChange={(v) => handleContentKind(v as 'number' | 'text' | 'blank')}
      />
      {resolved.content.kind === 'text' && (
        <div className="field">
          <label className="field-head" htmlFor="face-custom-text">Custom Text</label>
          <input
            id="face-custom-text"
            className="input"
            type="text"
            value={resolved.content.value}
            onChange={(e) =>
              onUpdateFace(
                faceIndex,
                { content: { kind: 'text', value: e.target.value } },
                `face:${die.id}:${faceIndex}:customText`,
              )
            }
          />
        </div>
      )}

      <FontSelectField
        id="face-font"
        label="Font"
        fontRef={resolved.fontRef}
        override={{ isOverridden: ov?.fontRef !== undefined, onReset: () => onUpdateFace(faceIndex, { fontRef: undefined }) }}
        onChange={(fontRef) => onUpdateFace(faceIndex, { fontRef })}
      />
      <SliderField id="face-depth" label="Depth" unit="mm" value={resolved.depthMm} min={0.1} max={2.0} step={0.05} override={{ isOverridden: ov?.depthMm !== undefined, onReset: () => onUpdateFace(faceIndex, { depthMm: undefined }) }} onChange={(depthMm) => onUpdateFace(faceIndex, { depthMm }, `face:${die.id}:${faceIndex}:depth`)} />
      <SliderField id="face-draft" label="Draft Angle" unit="°" value={resolved.draftAngleDeg} min={0} max={30} step={0.5} override={{ isOverridden: ov?.draftAngleDeg !== undefined, onReset: () => onUpdateFace(faceIndex, { draftAngleDeg: undefined }) }} onChange={(draftAngleDeg) => onUpdateFace(faceIndex, { draftAngleDeg }, `face:${die.id}:${faceIndex}:draft`)} />
      <SliderField id="face-scale" label="Scale" value={resolved.scale} min={0.25} max={1.2} step={0.02} override={{ isOverridden: ov?.scale !== undefined, onReset: () => onUpdateFace(faceIndex, { scale: undefined }) }} onChange={(scale) => onUpdateFace(faceIndex, { scale }, `face:${die.id}:${faceIndex}:scale`)} />
      <SliderField id="face-offx" label="Offset X" unit="mm" value={resolved.offsetXMm} min={-5} max={5} step={0.05} override={{ isOverridden: ov?.offsetXMm !== undefined, onReset: () => onUpdateFace(faceIndex, { offsetXMm: undefined }) }} onChange={(offsetXMm) => onUpdateFace(faceIndex, { offsetXMm }, `face:${die.id}:${faceIndex}:offsetX`)} />
      <SliderField id="face-offy" label="Offset Y" unit="mm" value={resolved.offsetYMm} min={-5} max={5} step={0.05} override={{ isOverridden: ov?.offsetYMm !== undefined, onReset: () => onUpdateFace(faceIndex, { offsetYMm: undefined }) }} onChange={(offsetYMm) => onUpdateFace(faceIndex, { offsetYMm }, `face:${die.id}:${faceIndex}:offsetY`)} />
      <SliderField id="face-rot" label="Rotation" unit="°" value={resolved.rotationDeg} min={-180} max={180} step={1} override={{ isOverridden: ov?.rotationDeg !== undefined, onReset: () => onUpdateFace(faceIndex, { rotationDeg: undefined }) }} onChange={(rotationDeg) => onUpdateFace(faceIndex, { rotationDeg }, `face:${die.id}:${faceIndex}:rotation`)} />
      <SliderField id="face-spacing" label="Letter Spacing" unit="em" value={resolved.letterSpacingEm} min={-0.1} max={0.3} step={0.01} override={{ isOverridden: ov?.letterSpacingEm !== undefined, onReset: () => onUpdateFace(faceIndex, { letterSpacingEm: undefined }) }} onChange={(letterSpacingEm) => onUpdateFace(faceIndex, { letterSpacingEm }, `face:${die.id}:${faceIndex}:letterSpacing`)} />

      <SelectField
        id="face-ind-69"
        label="6/9 Indicator"
        value={indicatorMode}
        options={INDICATOR_MODE_OPTIONS}
        override={{ isOverridden: ov?.showIndicator69 !== undefined, onReset: () => onUpdateFace(faceIndex, { showIndicator69: undefined }) }}
        onChange={(v) =>
          onUpdateFace(faceIndex, {
            showIndicator69: v === 'auto' ? undefined : v === 'on',
          })
        }
      />
    </>
  );
}
