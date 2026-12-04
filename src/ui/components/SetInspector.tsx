import type { DefaultsPatch, EmbeddedFontAsset, StyleConfig } from '../../project';
import type { PointCutConfig } from '../../shapes';
import type { IndicatorPlacement, IndicatorStyle } from '../../vector';
import {
  CheckboxField,
  FontSelectField,
  SelectField,
  SliderField,
} from './FieldControls';
import { FontUploadControl } from './FontUploadControl';

export interface SetInspectorProps {
  readonly defaults: StyleConfig;
  readonly embeddedFonts: Readonly<Record<string, EmbeddedFontAsset>>;
  readonly onUpdateDefaults: (patch: DefaultsPatch, coalesceKey?: string) => void;
  readonly onUploadFont: (asset: EmbeddedFontAsset) => void;
}

const INDICATOR_STYLE_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'dot', label: 'Dot' },
  { value: 'underline', label: 'Underline' },
] as const;

const INDICATOR_PLACEMENT_OPTIONS = [
  { value: 'below', label: 'Below' },
  { value: 'bottom-right', label: 'Bottom-Right' },
] as const;

const POINT_CUT_KIND_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'flat', label: 'Flat' },
] as const;

const POINT_CUT_SCOPE_OPTIONS = [
  { value: 'acute-tips-only', label: 'Acute tips only' },
  { value: 'all', label: 'All vertices' },
] as const;

export function SetInspector({
  defaults,
  embeddedFonts,
  onUpdateDefaults,
  onUploadFont,
}: SetInspectorProps) {
  const { indicator69, pointCut } = defaults;

  const updatePointCut = (
    kind: 'none' | 'flat',
    scope?: 'all' | 'acute-tips-only',
    cutDepthMm?: number,
    coalesceKey?: string,
  ) => {
    if (kind === 'none') {
      onUpdateDefaults({ pointCut: { kind: 'none' } });
      return;
    }
    const prev = pointCut.kind === 'flat' ? pointCut : undefined;
    const next: PointCutConfig = {
      kind: 'flat',
      scope: scope ?? prev?.scope ?? 'acute-tips-only',
      cutDepthMm: cutDepthMm ?? prev?.cutDepthMm ?? 0.6,
    };
    onUpdateDefaults({ pointCut: next }, coalesceKey);
  };

  return (
    <>
      <h2 className="section-head">Typography &amp; Engraving</h2>
      <FontSelectField
        id="set-font"
        label="Font"
        fontRef={defaults.fontRef}
        embeddedFonts={embeddedFonts}
        onChange={(fontRef) => onUpdateDefaults({ fontRef })}
      />
      <FontUploadControl onUploadFont={onUploadFont} />
      <SliderField id="set-depth" label="Engraving Depth" unit="mm" value={defaults.engravingDepthMm} min={0.1} max={2.0} step={0.05} onChange={(engravingDepthMm) => onUpdateDefaults({ engravingDepthMm }, 'set:depth')} />
      <SliderField id="set-draft" label="Draft Angle" unit="°" value={defaults.draftAngleDeg} min={0} max={30} step={0.5} onChange={(draftAngleDeg) => onUpdateDefaults({ draftAngleDeg }, 'set:draft')} />
      <SliderField id="set-scale" label="Font Scale" value={defaults.fontScale} min={0.3} max={1.0} step={0.02} onChange={(fontScale) => onUpdateDefaults({ fontScale }, 'set:scale')} />
      <SliderField id="set-two-digit" label="2-Digit Scale" value={defaults.twoDigitScale} min={0.5} max={1.0} step={0.02} onChange={(twoDigitScale) => onUpdateDefaults({ twoDigitScale }, 'set:twoDigitScale')} />
      <SliderField id="set-spacing" label="Letter Spacing" unit="em" value={defaults.letterSpacingEm} min={-0.1} max={0.3} step={0.01} onChange={(letterSpacingEm) => onUpdateDefaults({ letterSpacingEm }, 'set:letterSpacing')} />
      <SliderField id="set-global-scale" label="Global Scale / Shrinkage" unit="×" value={defaults.globalScaleFactor} min={0.85} max={1.3} step={0.005} onChange={(globalScaleFactor) => onUpdateDefaults({ globalScaleFactor }, 'set:globalScale')} />

      <hr className="divider" />
      <h2 className="section-head">6 / 9 Indicator</h2>
      <SelectField
        id="set-ind-style"
        label="Style"
        value={indicator69.style}
        options={INDICATOR_STYLE_OPTIONS}
        onChange={(v) => onUpdateDefaults({ indicator69: { style: v as IndicatorStyle } })}
      />
      <SelectField
        id="set-ind-place"
        label="Placement"
        value={indicator69.placement}
        options={INDICATOR_PLACEMENT_OPTIONS}
        onChange={(v) => onUpdateDefaults({ indicator69: { placement: v as IndicatorPlacement } })}
      />
      <SliderField id="set-ind-size" label="Indicator Size" unit="mm" value={indicator69.sizeMm} min={0.2} max={2.5} step={0.05} onChange={(sizeMm) => onUpdateDefaults({ indicator69: { sizeMm } }, 'set:indSize')} />
      <SliderField id="set-ind-width" label="Underline Width" unit="mm" value={indicator69.widthMm} min={0.8} max={6.0} step={0.1} onChange={(widthMm) => onUpdateDefaults({ indicator69: { widthMm } }, 'set:indWidth')} />
      <SliderField id="set-ind-offset" label="Indicator Offset" unit="mm" value={indicator69.offsetMm} min={0} max={2.5} step={0.05} onChange={(offsetMm) => onUpdateDefaults({ indicator69: { offsetMm } }, 'set:indOffset')} />
      <CheckboxField
        id="set-ind-d6d8"
        label="Apply to 6 on d6/d8"
        checked={indicator69.applyToD6D8}
        onChange={(applyToD6D8) => onUpdateDefaults({ indicator69: { applyToD6D8 } })}
      />

      <hr className="divider" />
      <h2 className="section-head">Point Cutting</h2>
      <SelectField
        id="set-pc-kind"
        label="Kind"
        value={pointCut.kind}
        options={POINT_CUT_KIND_OPTIONS}
        onChange={(v) => updatePointCut(v as 'none' | 'flat')}
      />
      {pointCut.kind === 'flat' && (
        <>
          <SelectField
            id="set-pc-scope"
            label="Scope"
            value={pointCut.scope}
            options={POINT_CUT_SCOPE_OPTIONS}
            onChange={(v) => updatePointCut('flat', v as 'all' | 'acute-tips-only')}
          />
          <SliderField
            id="set-pc-depth"
            label="Cut Depth"
            unit="mm"
            value={pointCut.cutDepthMm}
            min={0.1}
            max={2.0}
            step={0.05}
            onChange={(depth) => updatePointCut('flat', undefined, depth, 'set:pcDepth')}
          />
        </>
      )}
    </>
  );
}
