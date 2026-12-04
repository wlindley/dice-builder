import { type DieConfig, type DiePatch, type DiceProject, resolveDieConfig } from '../../project';
import { type PointCutConfig, defaultShapeRegistry } from '../../shapes';
import type { IndicatorStyle } from '../../vector';
import { DiePositionControls } from './DiePositionControls';
import { FontSelectField, SelectField, SliderField } from './FieldControls';

export interface DieInspectorProps {
  readonly project: DiceProject;
  readonly die: DieConfig;
  readonly onUpdateDie: (patch: DiePatch, coalesceKey?: string) => void;
}

const INDICATOR_STYLE_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'dot', label: 'Dot' },
  { value: 'underline', label: 'Underline' },
] as const;

const POINT_CUT_KIND_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'flat', label: 'Flat' },
] as const;

const POINT_CUT_SCOPE_OPTIONS = [
  { value: 'acute-tips-only', label: 'Acute tips only' },
  { value: 'all', label: 'All vertices' },
] as const;

export function DieInspector({ project, die, onUpdateDie }: DieInspectorProps) {
  const shape = defaultShapeRegistry.byId(die.shapeId);
  const resolved = resolveDieConfig(project, die.id);
  const ov = die.styleOverrides;
  const pointCut = resolved.pointCut;

  const updatePointCut = (kind: 'none' | 'flat', scope?: 'all' | 'acute-tips-only', cutDepthMm?: number, coalesceKey?: string) => {
    if (kind === 'none') {
      onUpdateDie({ styleOverrides: { pointCut: { kind: 'none' } } });
      return;
    }
    const prev = pointCut.kind === 'flat' ? pointCut : undefined;
    const next: PointCutConfig = {
      kind: 'flat',
      scope: scope ?? prev?.scope ?? 'acute-tips-only',
      cutDepthMm: cutDepthMm ?? prev?.cutDepthMm ?? 0.6,
    };
    onUpdateDie({ styleOverrides: { pointCut: next } }, coalesceKey);
  };

  return (
    <>
      <h2 className="section-head">{shape.displayName} Geometry</h2>
      <div className="field">
        <label className="field-head" htmlFor="die-label">Label</label>
        <input
          id="die-label"
          className="input"
          type="text"
          value={die.label}
          onChange={(e) => onUpdateDie({ label: e.target.value }, `die:${die.id}:label`)}
        />
      </div>
      <SliderField id="die-size" label="Size" unit="mm" value={die.sizeMm} min={8} max={45} step={0.5} onChange={(sizeMm) => onUpdateDie({ sizeMm }, `die:${die.id}:size`)} />
      <SelectField
        id="die-layout"
        label="Layout Preset"
        value={die.layoutPresetId}
        options={shape.layoutPresets.map((p) => ({ value: p.id, label: p.label }))}
        onChange={(layoutPresetId) => onUpdateDie({ layoutPresetId })}
      />
      {shape.parameterSpecs.map((spec) => (
        <SliderField
          key={spec.key}
          id={`die-param-${spec.key}`}
          label={spec.label}
          unit={spec.unit || undefined}
          value={resolved.shapeParams[spec.key] ?? spec.defaultValue}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          onChange={(v) => onUpdateDie({ shapeParams: { ...die.shapeParams, [spec.key]: v } }, `die:${die.id}:param:${spec.key}`)}
        />
      ))}

      <hr className="divider" />
      <h2 className="section-head">Die Style Overrides</h2>
      <FontSelectField
        id="die-font"
        label="Font"
        fontRef={resolved.fontRef}
        embeddedFonts={project.assets.fonts}
        override={{ isOverridden: ov.fontRef !== undefined, onReset: () => onUpdateDie({ styleOverrides: { fontRef: undefined } }) }}
        onChange={(fontRef) => onUpdateDie({ styleOverrides: { fontRef } })}
      />
      <SliderField
        id="die-depth"
        label="Engraving Depth"
        unit="mm"
        value={resolved.engravingDepthMm}
        min={0.1}
        max={2.0}
        step={0.05}
        override={{ isOverridden: ov.engravingDepthMm !== undefined, onReset: () => onUpdateDie({ styleOverrides: { engravingDepthMm: undefined } }) }}
        onChange={(engravingDepthMm) => onUpdateDie({ styleOverrides: { engravingDepthMm } }, `die:${die.id}:depth`)}
      />
      <SliderField
        id="die-draft"
        label="Draft Angle"
        unit="°"
        value={resolved.draftAngleDeg}
        min={0}
        max={30}
        step={0.5}
        override={{ isOverridden: ov.draftAngleDeg !== undefined, onReset: () => onUpdateDie({ styleOverrides: { draftAngleDeg: undefined } }) }}
        onChange={(draftAngleDeg) => onUpdateDie({ styleOverrides: { draftAngleDeg } }, `die:${die.id}:draft`)}
      />
      <SliderField
        id="die-scale"
        label="Font Scale"
        value={resolved.fontScale}
        min={0.3}
        max={1.0}
        step={0.02}
        override={{ isOverridden: ov.fontScale !== undefined, onReset: () => onUpdateDie({ styleOverrides: { fontScale: undefined } }) }}
        onChange={(fontScale) => onUpdateDie({ styleOverrides: { fontScale } }, `die:${die.id}:scale`)}
      />
      <DiePositionControls dieId={die.id} resolved={resolved} overrides={ov} onUpdateDie={onUpdateDie} />
      <SelectField
        id="die-ind-style"
        label="6/9 Indicator Style"
        value={resolved.indicator69.style}
        options={INDICATOR_STYLE_OPTIONS}
        override={{ isOverridden: ov.indicator69?.style !== undefined, onReset: () => onUpdateDie({ styleOverrides: { indicator69: { style: undefined } } }) }}
        onChange={(v) => onUpdateDie({ styleOverrides: { indicator69: { style: v as IndicatorStyle } } })}
      />
      <SelectField
        id="die-pc-kind"
        label="Point Cutting"
        value={pointCut.kind}
        options={POINT_CUT_KIND_OPTIONS}
        override={{ isOverridden: ov.pointCut !== undefined, onReset: () => onUpdateDie({ styleOverrides: { pointCut: undefined } }) }}
        onChange={(v) => updatePointCut(v as 'none' | 'flat')}
      />
      {pointCut.kind === 'flat' && (
        <>
          <SelectField
            id="die-pc-scope"
            label="Point Cut Scope"
            value={pointCut.scope}
            options={POINT_CUT_SCOPE_OPTIONS}
            onChange={(v) => updatePointCut('flat', v as 'all' | 'acute-tips-only')}
          />
          <SliderField
            id="die-pc-depth"
            label="Cut Depth"
            unit="mm"
            value={pointCut.cutDepthMm}
            min={0.1}
            max={2.0}
            step={0.05}
            onChange={(depth) => updatePointCut('flat', undefined, depth, `die:${die.id}:pcDepth`)}
          />
        </>
      )}
    </>
  );
}
