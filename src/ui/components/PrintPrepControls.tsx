import type { BottomTipSupportKind, FinSupportConfig } from '../../project';
import {
  CheckboxField,
  FieldHeader,
  type OverrideMeta,
  SelectField,
  SliderField,
} from './FieldControls';

const BOTTOM_TIP_OPTIONS = [
  { value: 'tapered-pin', label: 'Tapered Pin' },
  { value: 'none', label: 'None' },
] as const;

export interface FinSupportControlsProps {
  readonly idPrefix: string;
  readonly finSupports: FinSupportConfig;
  readonly coalescePrefix: string;
  readonly overrides?: Readonly<Partial<FinSupportConfig>>;
  readonly onUpdate: (patch: Partial<FinSupportConfig>, coalesceKey?: string) => void;
}

const RESET_ALL_FIN_PATCH: Partial<FinSupportConfig> = {
  enabled: undefined,
  finThicknessMm: undefined,
  finDepthMm: undefined,
  tipClearanceMm: undefined,
  bottomTipSupport: undefined,
  tipContactDiameterMm: undefined,
  tipBaseDiameterMm: undefined,
  baseRaftEnabled: undefined,
  baseRaftThicknessMm: undefined,
  baseRaftMarginMm: undefined,
};

export function FinSupportControls({
  idPrefix,
  finSupports,
  coalescePrefix,
  overrides,
  onUpdate,
}: FinSupportControlsProps) {
  const hasAnyOverride = Boolean(
    overrides && Object.values(overrides).some((value) => value !== undefined),
  );
  const fieldMeta = (key: keyof FinSupportConfig): OverrideMeta | undefined =>
    overrides
      ? { isOverridden: overrides[key] !== undefined, onReset: () => onUpdate({ [key]: undefined }) }
      : undefined;

  return (
    <>
      {overrides && (
        <FieldHeader
          label="Print Supports"
          htmlFor={`${idPrefix}-fin-enabled`}
          override={{ isOverridden: hasAnyOverride, onReset: () => onUpdate(RESET_ALL_FIN_PATCH) }}
        />
      )}
      <CheckboxField
        id={`${idPrefix}-fin-enabled`}
        label="Enable Print Supports"
        checked={finSupports.enabled}
        onChange={(enabled) => onUpdate({ enabled })}
      />
      {finSupports.enabled && (
        <>
          <SliderField
            id={`${idPrefix}-fin-thick`} label="Fin Thickness" unit="mm"
            value={finSupports.finThicknessMm} min={0.2} max={1.0} step={0.05}
            override={fieldMeta('finThicknessMm')}
            onChange={(finThicknessMm) => onUpdate({ finThicknessMm }, `${coalescePrefix}:finThick`)}
          />
          <SliderField
            id={`${idPrefix}-fin-depth`} label="Fin Base Height" unit="mm"
            value={finSupports.finDepthMm} min={0} max={4.0} step={0.1}
            override={fieldMeta('finDepthMm')}
            onChange={(finDepthMm) => onUpdate({ finDepthMm }, `${coalescePrefix}:finDepth`)}
          />
          <SliderField
            id={`${idPrefix}-fin-clear`} label="Tip Clearance" unit="mm"
            value={finSupports.tipClearanceMm} min={0} max={3.0} step={0.1}
            override={fieldMeta('tipClearanceMm')}
            onChange={(tipClearanceMm) => onUpdate({ tipClearanceMm }, `${coalescePrefix}:finClear`)}
          />
          <SelectField
            id={`${idPrefix}-bottom-tip`} label="Bottom Tip Support"
            value={finSupports.bottomTipSupport} options={BOTTOM_TIP_OPTIONS}
            override={fieldMeta('bottomTipSupport')}
            onChange={(v) => onUpdate({ bottomTipSupport: v as BottomTipSupportKind })}
          />
          {finSupports.bottomTipSupport === 'tapered-pin' && (
            <>
              <SliderField
                id={`${idPrefix}-tip-contact`} label="Tip Contact Ø" unit="mm"
                value={finSupports.tipContactDiameterMm} min={0.25} max={1.0} step={0.05}
                override={fieldMeta('tipContactDiameterMm')}
                onChange={(tipContactDiameterMm) => onUpdate({ tipContactDiameterMm }, `${coalescePrefix}:tipContact`)}
              />
              <SliderField
                id={`${idPrefix}-tip-base`} label="Tip Base Ø" unit="mm"
                value={finSupports.tipBaseDiameterMm} min={0.8} max={3.0} step={0.1}
                override={fieldMeta('tipBaseDiameterMm')}
                onChange={(tipBaseDiameterMm) => onUpdate({ tipBaseDiameterMm }, `${coalescePrefix}:tipBase`)}
              />
            </>
          )}
          <CheckboxField
            id={`${idPrefix}-raft-enabled`}
            label="Base Raft Pad"
            checked={finSupports.baseRaftEnabled}
            onChange={(baseRaftEnabled) => onUpdate({ baseRaftEnabled })}
          />
          {finSupports.baseRaftEnabled && (
            <>
              <SliderField
                id={`${idPrefix}-raft-thick`} label="Raft Thickness" unit="mm"
                value={finSupports.baseRaftThicknessMm} min={0.3} max={1.2} step={0.05}
                override={fieldMeta('baseRaftThicknessMm')}
                onChange={(baseRaftThicknessMm) => onUpdate({ baseRaftThicknessMm }, `${coalescePrefix}:raftThick`)}
              />
              <SliderField
                id={`${idPrefix}-raft-margin`} label="Raft Margin" unit="mm"
                value={finSupports.baseRaftMarginMm} min={0.4} max={3.0} step={0.1}
                override={fieldMeta('baseRaftMarginMm')}
                onChange={(baseRaftMarginMm) => onUpdate({ baseRaftMarginMm }, `${coalescePrefix}:raftMargin`)}
              />
            </>
          )}
        </>
      )}
    </>
  );
}
