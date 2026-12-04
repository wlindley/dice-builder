import type { FinSupportConfig } from '../../project';
import type { EdgeProfile } from '../../shapes';
import {
  CheckboxField,
  FieldHeader,
  type OverrideMeta,
  SelectField,
  SliderField,
} from './FieldControls';

const EDGE_PROFILE_OPTIONS = [
  { value: 'sharp', label: 'Sharp' },
  { value: 'chamfer', label: 'Chamfer' },
  { value: 'round', label: 'Round' },
] as const;

export interface EdgeProfileControlsProps {
  readonly idPrefix: string;
  readonly edgeProfile: EdgeProfile;
  readonly coalescePrefix: string;
  readonly override?: OverrideMeta;
  readonly onChange: (edgeProfile: EdgeProfile, coalesceKey?: string) => void;
}

function buildEdgeProfile(kind: EdgeProfile['kind'], current: EdgeProfile): EdgeProfile {
  if (kind === 'sharp') return { kind: 'sharp' };
  if (kind === 'chamfer') {
    const widthMm = current.kind === 'chamfer' ? current.widthMm : current.kind === 'round' ? current.radiusMm : 0.4;
    return { kind: 'chamfer', widthMm };
  }
  const radiusMm = current.kind === 'round' ? current.radiusMm : current.kind === 'chamfer' ? current.widthMm : 0.4;
  const segments = current.kind === 'round' ? current.segments : 8;
  return { kind: 'round', radiusMm, segments };
}

export function EdgeProfileControls({
  idPrefix,
  edgeProfile,
  coalescePrefix,
  override,
  onChange,
}: EdgeProfileControlsProps) {
  return (
    <>
      <SelectField id={`${idPrefix}-edge-kind`} label="Edge Profile" value={edgeProfile.kind} options={EDGE_PROFILE_OPTIONS} override={override} onChange={(v) => onChange(buildEdgeProfile(v as EdgeProfile['kind'], edgeProfile))} />
      {edgeProfile.kind === 'chamfer' && (
        <SliderField id={`${idPrefix}-edge-chamfer`} label="Chamfer Width" unit="mm" value={edgeProfile.widthMm} min={0.1} max={2.0} step={0.05} onChange={(widthMm) => onChange({ kind: 'chamfer', widthMm }, `${coalescePrefix}:chamferWidth`)} />
      )}
      {edgeProfile.kind === 'round' && (
        <>
          <SliderField id={`${idPrefix}-edge-radius`} label="Round Radius" unit="mm" value={edgeProfile.radiusMm} min={0.1} max={2.0} step={0.05} onChange={(radiusMm) => onChange({ ...edgeProfile, radiusMm }, `${coalescePrefix}:roundRadius`)} />
          <SliderField id={`${idPrefix}-edge-segments`} label="Round Segments" value={edgeProfile.segments} min={4} max={16} step={1} onChange={(v) => onChange({ ...edgeProfile, segments: Math.round(v) }, `${coalescePrefix}:roundSegs`)} />
        </>
      )}
    </>
  );
}

export interface FinSupportControlsProps {
  readonly idPrefix: string;
  readonly finSupports: FinSupportConfig;
  readonly coalescePrefix: string;
  readonly overrides?: Readonly<Partial<FinSupportConfig>>;
  readonly onUpdate: (patch: Partial<FinSupportConfig>, coalesceKey?: string) => void;
}

export function FinSupportControls({
  idPrefix,
  finSupports,
  coalescePrefix,
  overrides,
  onUpdate,
}: FinSupportControlsProps) {
  const hasAnyOverride = Boolean(
    overrides &&
      (overrides.enabled !== undefined ||
        overrides.finThicknessMm !== undefined ||
        overrides.finDepthMm !== undefined ||
        overrides.tipClearanceMm !== undefined),
  );
  const resetAll = () =>
    onUpdate({
      enabled: undefined,
      finThicknessMm: undefined,
      finDepthMm: undefined,
      tipClearanceMm: undefined,
    });
  const sliderMeta = (key: keyof FinSupportConfig): OverrideMeta | undefined =>
    overrides ? { isOverridden: overrides[key] !== undefined, onReset: () => onUpdate({ [key]: undefined }) } : undefined;

  return (
    <>
      {overrides && (
        <FieldHeader
          label="Bumper / Fin Supports"
          htmlFor={`${idPrefix}-fin-enabled`}
          override={{ isOverridden: hasAnyOverride, onReset: resetAll }}
        />
      )}
      <CheckboxField
        id={`${idPrefix}-fin-enabled`}
        label="Enable Bumper / Fin Supports"
        checked={finSupports.enabled}
        onChange={(enabled) => onUpdate({ enabled })}
      />
      {finSupports.enabled && (
        <>
          <SliderField id={`${idPrefix}-fin-thick`} label="Fin Thickness" unit="mm" value={finSupports.finThicknessMm} min={0.2} max={1.0} step={0.05} override={sliderMeta('finThicknessMm')} onChange={(finThicknessMm) => onUpdate({ finThicknessMm }, `${coalescePrefix}:finThick`)} />
          <SliderField id={`${idPrefix}-fin-depth`} label="Fin Base Height" unit="mm" value={finSupports.finDepthMm} min={0} max={4.0} step={0.1} override={sliderMeta('finDepthMm')} onChange={(finDepthMm) => onUpdate({ finDepthMm }, `${coalescePrefix}:finDepth`)} />
          <SliderField id={`${idPrefix}-fin-clear`} label="Tip Clearance" unit="mm" value={finSupports.tipClearanceMm} min={0} max={3.0} step={0.1} override={sliderMeta('tipClearanceMm')} onChange={(tipClearanceMm) => onUpdate({ tipClearanceMm }, `${coalescePrefix}:finClear`)} />
        </>
      )}
    </>
  );
}
