import { useEffect, useState } from 'react';
import {
  type DiceProject,
  type DieConfig,
  type EmbeddedSvgAsset,
  type FaceContent,
  type FaceOverride,
  resolveFaceConfig,
} from '../../project';
import { BUILTIN_SYMBOLS } from '../../vector';
import { getDieFaceDescriptors } from '../faceSummary';
import { CollapsibleSection } from './CollapsibleSection';
import { FaceSvgControls } from './FaceSvgControls';
import { FieldHeader, FontSelectField, SelectField, SliderField } from './FieldControls';

export interface FaceInspectorProps {
  readonly project: DiceProject;
  readonly die: DieConfig;
  readonly faceIndex: number | null;
  readonly onUpdateFace: (faceIndex: number, patch: FaceOverride, coalesceKey?: string) => void;
  readonly onClearFace: (faceIndex: number) => void;
  readonly onAddSvgForFace: (faceIndex: number, asset: EmbeddedSvgAsset) => void;
}

const CONTENT_KIND_OPTIONS = [
  { value: 'number', label: 'Default Number' },
  { value: 'text', label: 'Custom Text' },
  { value: 'symbol', label: 'Built-in Symbol' },
  { value: 'svg', label: 'SVG / Image' },
  { value: 'blank', label: 'Blank' },
] as const;

const INDICATOR_MODE_OPTIONS = [
  { value: 'auto', label: 'Auto' },
  { value: 'on', label: 'Force On' },
  { value: 'off', label: 'Force Off' },
] as const;

type FaceSliderKey = 'depthMm' | 'draftAngleDeg' | 'scale' | 'offsetXMm' | 'offsetYMm' | 'rotationDeg' | 'letterSpacingEm';

const FACE_SLIDERS: ReadonlyArray<{
  readonly key: FaceSliderKey;
  readonly id: string;
  readonly label: string;
  readonly unit?: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly coalesce: string;
}> = [
  { key: 'depthMm', id: 'face-depth', label: 'Depth', unit: 'mm', min: 0.1, max: 2.0, step: 0.05, coalesce: 'depth' },
  { key: 'draftAngleDeg', id: 'face-draft', label: 'Draft Angle', unit: '°', min: 0, max: 30, step: 0.5, coalesce: 'draft' },
  { key: 'scale', id: 'face-scale', label: 'Scale', min: 0.25, max: 1.2, step: 0.02, coalesce: 'scale' },
  { key: 'offsetXMm', id: 'face-offx', label: 'Offset X', unit: 'mm', min: -5, max: 5, step: 0.05, coalesce: 'offsetX' },
  { key: 'offsetYMm', id: 'face-offy', label: 'Offset Y', unit: 'mm', min: -5, max: 5, step: 0.05, coalesce: 'offsetY' },
  { key: 'rotationDeg', id: 'face-rot', label: 'Rotation', unit: '°', min: -180, max: 180, step: 1, coalesce: 'rotation' },
  { key: 'letterSpacingEm', id: 'face-spacing', label: 'Letter Spacing', unit: 'em', min: -0.1, max: 0.3, step: 0.01, coalesce: 'letterSpacing' },
];

const ICON_SYMBOLS = BUILTIN_SYMBOLS.filter((s) => s.category === 'icon');
const PIP_SYMBOLS = BUILTIN_SYMBOLS.filter((s) => s.category === 'pips');

export function FaceInspector(props: FaceInspectorProps) {
  const { project, die, faceIndex, onUpdateFace, onClearFace, onAddSvgForFace } = props;
  const [pendingSvg, setPendingSvg] = useState(false);

  useEffect(() => {
    setPendingSvg(false);
  }, [die.id, faceIndex]);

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
  const activeKind: FaceContent['kind'] = pendingSvg && resolved.content.kind !== 'svg' ? 'svg' : resolved.content.kind;
  const indicatorMode = ov?.showIndicator69 === undefined ? 'auto' : ov.showIndicator69 ? 'on' : 'off';

  const handleContentKind = (kind: FaceContent['kind']) => {
    setPendingSvg(false);
    if (kind === 'number') onUpdateFace(faceIndex, { content: undefined });
    else if (kind === 'blank') onUpdateFace(faceIndex, { content: { kind: 'blank' } });
    else if (kind === 'text') {
      const value = resolved.content.kind === 'text' ? resolved.content.value : defaultText;
      onUpdateFace(faceIndex, { content: { kind: 'text', value } });
    } else if (kind === 'symbol') {
      const symbolId = resolved.content.kind === 'symbol' ? resolved.content.symbolId : BUILTIN_SYMBOLS[0]!.id;
      onUpdateFace(faceIndex, { content: { kind: 'symbol', symbolId } });
    } else {
      const firstSvgId = Object.keys(project.assets.svgs)[0];
      if (firstSvgId) onUpdateFace(faceIndex, { content: { kind: 'svg', assetId: firstSvgId } });
      else setPendingSvg(true);
    }
  };

  return (
    <>
      <div className="field-head">
        <h2 className="section-head" style={{ margin: 0 }}>Face {faceIndex + 1} ({defaultText})</h2>
        <button type="button" className="btn btn-xs" disabled={!hasAnyOverride} onClick={() => { setPendingSvg(false); onClearFace(faceIndex); }}>
          Reset Face Overrides
        </button>
      </div>

      <CollapsibleSection title="Face Content" defaultOpen={true}>
        <SelectField
          id="face-content-kind" label="Face Content" value={activeKind} options={CONTENT_KIND_OPTIONS}
          override={{ isOverridden: ov?.content !== undefined, onReset: () => { setPendingSvg(false); onUpdateFace(faceIndex, { content: undefined }); } }}
          onChange={(v) => handleContentKind(v as FaceContent['kind'])}
        />
        {activeKind === 'text' && resolved.content.kind === 'text' && (
          <div className="field">
            <label className="field-head" htmlFor="face-custom-text">Custom Text</label>
            <input id="face-custom-text" className="input" type="text" value={resolved.content.value} onChange={(e) => onUpdateFace(faceIndex, { content: { kind: 'text', value: e.target.value } }, `face:${die.id}:${faceIndex}:customText`)} />
          </div>
        )}
        {activeKind === 'symbol' && resolved.content.kind === 'symbol' && (
          <div className="field">
            <FieldHeader label="Built-in Symbol" htmlFor="face-symbol-select" />
            <select id="face-symbol-select" className="select" value={resolved.content.symbolId} onChange={(e) => onUpdateFace(faceIndex, { content: { kind: 'symbol', symbolId: e.target.value } })}>
              <optgroup label="Icons">{ICON_SYMBOLS.map((s) => <option key={s.id} value={s.id}>{s.displayName}</option>)}</optgroup>
              <optgroup label="Pips">{PIP_SYMBOLS.map((s) => <option key={s.id} value={s.id}>{s.displayName}</option>)}</optgroup>
            </select>
          </div>
        )}
        {activeKind === 'svg' && (
          <FaceSvgControls
            svgs={project.assets.svgs}
            selectedAssetId={resolved.content.kind === 'svg' ? resolved.content.assetId : null}
            onSelectAsset={(assetId) => { setPendingSvg(false); onUpdateFace(faceIndex, { content: { kind: 'svg', assetId } }); }}
            onImportSvg={(asset) => { setPendingSvg(false); onAddSvgForFace(faceIndex, asset); }}
          />
        )}
        {(activeKind === 'number' || activeKind === 'text') && (
          <SelectField
            id="face-ind-69" label="6/9 Indicator" value={indicatorMode} options={INDICATOR_MODE_OPTIONS}
            override={{ isOverridden: ov?.showIndicator69 !== undefined, onReset: () => onUpdateFace(faceIndex, { showIndicator69: undefined }) }}
            onChange={(v) => onUpdateFace(faceIndex, { showIndicator69: v === 'auto' ? undefined : v === 'on' })}
          />
        )}
      </CollapsibleSection>

      <CollapsibleSection title="Placement & Depth Overrides" defaultOpen={true}>
        <FontSelectField
          id="face-font" label="Font" fontRef={resolved.fontRef} embeddedFonts={project.assets.fonts}
          override={{ isOverridden: ov?.fontRef !== undefined, onReset: () => onUpdateFace(faceIndex, { fontRef: undefined }) }}
          onChange={(fontRef) => onUpdateFace(faceIndex, { fontRef })}
        />
        {FACE_SLIDERS.map((s) => (
          <SliderField
            key={s.key} id={s.id} label={s.label} unit={s.unit} value={resolved[s.key]} min={s.min} max={s.max} step={s.step}
            override={{ isOverridden: ov?.[s.key] !== undefined, onReset: () => onUpdateFace(faceIndex, { [s.key]: undefined }) }}
            onChange={(v) => onUpdateFace(faceIndex, { [s.key]: v }, `face:${die.id}:${faceIndex}:${s.coalesce}`)}
          />
        ))}
      </CollapsibleSection>
    </>
  );
}
