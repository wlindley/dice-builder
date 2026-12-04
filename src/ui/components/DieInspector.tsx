import { type DieConfig, type DiePatch, type DiceProject, resolveDieConfig } from '../../project';
import { type EdgeProfile, defaultShapeRegistry } from '../../shapes';
import type { IndicatorStyle } from '../../vector';
import { CollapsibleSection } from './CollapsibleSection';
import { DiePositionControls } from './DiePositionControls';
import { EdgeProfileControls } from './EdgeAndMasterControls';
import { FontSelectField, SelectField, SliderField } from './FieldControls';
import { PointCutControls } from './PointCutControls';
import { FinSupportControls } from './PrintPrepControls';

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

const EDGE_BADGES: Readonly<Record<EdgeProfile['kind'], string>> = {
  sharp: 'Sharp',
  chamfer: 'Chamfer',
  round: 'Round',
};

export function DieInspector({ project, die, onUpdateDie }: DieInspectorProps) {
  const shape = defaultShapeRegistry.byId(die.shapeId);
  const resolved = resolveDieConfig(project, die.id);
  const spec = shape.build(resolved.effectiveSizeMm, resolved.shapeParams, die.layoutPresetId);
  const ov = die.styleOverrides;
  const keyPrefix = `die:${die.id}`;

  return (
    <>
      <CollapsibleSection title={`${shape.displayName} Geometry`} defaultOpen={true}>
        <div className="field">
          <label className="field-head" htmlFor="die-label">Label</label>
          <input id="die-label" className="input" type="text" value={die.label} onChange={(e) => onUpdateDie({ label: e.target.value }, `${keyPrefix}:label`)} />
        </div>
        <SliderField id="die-size" label="Size" unit="mm" value={die.sizeMm} min={8} max={45} step={0.5} onChange={(sizeMm) => onUpdateDie({ sizeMm }, `${keyPrefix}:size`)} />
        <SelectField id="die-layout" label="Layout Preset" value={die.layoutPresetId} options={shape.layoutPresets.map((p) => ({ value: p.id, label: p.label }))} onChange={(layoutPresetId) => onUpdateDie({ layoutPresetId })} />
        {shape.parameterSpecs.map((paramSpec) => (
          <SliderField
            key={paramSpec.key}
            id={`die-param-${paramSpec.key}`}
            label={paramSpec.label}
            unit={paramSpec.unit || undefined}
            value={resolved.shapeParams[paramSpec.key] ?? paramSpec.defaultValue}
            min={paramSpec.min}
            max={paramSpec.max}
            step={paramSpec.step}
            onChange={(v) => onUpdateDie({ shapeParams: { ...die.shapeParams, [paramSpec.key]: v } }, `${keyPrefix}:param:${paramSpec.key}`)}
          />
        ))}
      </CollapsibleSection>

      <CollapsibleSection title="Typography & Placement" defaultOpen={true}>
        <FontSelectField
          id="die-font"
          label="Font"
          fontRef={resolved.fontRef}
          embeddedFonts={project.assets.fonts}
          override={{ isOverridden: ov.fontRef !== undefined, onReset: () => onUpdateDie({ styleOverrides: { fontRef: undefined } }) }}
          onChange={(fontRef) => onUpdateDie({ styleOverrides: { fontRef } })}
        />
        <SliderField
          id="die-depth" label="Engraving Depth" unit="mm" value={resolved.engravingDepthMm} min={0.1} max={2.0} step={0.05}
          override={{ isOverridden: ov.engravingDepthMm !== undefined, onReset: () => onUpdateDie({ styleOverrides: { engravingDepthMm: undefined } }) }}
          onChange={(engravingDepthMm) => onUpdateDie({ styleOverrides: { engravingDepthMm } }, `${keyPrefix}:depth`)}
        />
        <SliderField
          id="die-draft" label="Draft Angle" unit="°" value={resolved.draftAngleDeg} min={0} max={30} step={0.5}
          override={{ isOverridden: ov.draftAngleDeg !== undefined, onReset: () => onUpdateDie({ styleOverrides: { draftAngleDeg: undefined } }) }}
          onChange={(draftAngleDeg) => onUpdateDie({ styleOverrides: { draftAngleDeg } }, `${keyPrefix}:draft`)}
        />
        <SliderField
          id="die-scale" label="Font Scale" value={resolved.fontScale} min={0.3} max={1.0} step={0.02}
          override={{ isOverridden: ov.fontScale !== undefined, onReset: () => onUpdateDie({ styleOverrides: { fontScale: undefined } }) }}
          onChange={(fontScale) => onUpdateDie({ styleOverrides: { fontScale } }, `${keyPrefix}:scale`)}
        />
        <DiePositionControls dieId={die.id} resolved={resolved} overrides={ov} onUpdateDie={onUpdateDie} />
        <SelectField
          id="die-ind-style" label="6/9 Indicator Style" value={resolved.indicator69.style} options={INDICATOR_STYLE_OPTIONS}
          override={{ isOverridden: ov.indicator69?.style !== undefined, onReset: () => onUpdateDie({ styleOverrides: { indicator69: { style: undefined } } }) }}
          onChange={(v) => onUpdateDie({ styleOverrides: { indicator69: { style: v as IndicatorStyle } } })}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Edges & Point Cutting" defaultOpen={false} badge={EDGE_BADGES[resolved.edgeProfile.kind]}>
        <EdgeProfileControls
          idPrefix="die"
          edgeProfile={resolved.edgeProfile}
          coalescePrefix={keyPrefix}
          override={{ isOverridden: ov.edgeProfile !== undefined, onReset: () => onUpdateDie({ styleOverrides: { edgeProfile: undefined } }) }}
          onChange={(edgeProfile, key) => onUpdateDie({ styleOverrides: { edgeProfile } }, key)}
        />
        <PointCutControls
          idPrefix="die"
          pointCut={resolved.pointCut}
          coalescePrefix={keyPrefix}
          spec={spec}
          override={{ isOverridden: ov.pointCut !== undefined, onReset: () => onUpdateDie({ styleOverrides: { pointCut: undefined } }) }}
          onChange={(pointCut, key) => onUpdateDie({ styleOverrides: { pointCut } }, key)}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Print Prep (Supports & Raft)" defaultOpen={false} badge={resolved.finSupports.enabled ? 'On' : undefined}>
        <FinSupportControls
          idPrefix="die"
          finSupports={resolved.finSupports}
          coalescePrefix={keyPrefix}
          overrides={ov.finSupports ?? {}}
          onUpdate={(finSupports, key) => onUpdateDie({ styleOverrides: { finSupports } }, key)}
        />
      </CollapsibleSection>
    </>
  );
}
