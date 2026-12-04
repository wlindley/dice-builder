import type { PointCutConfig, PointCutScope, PolyhedronSpec } from '../../shapes';
import {
  buildPointCutScopeOptions,
  formatVertexAnglesHint,
  setPointCutKind,
  setPointCutScope,
  summarizeVertexGroups,
  togglePointCutGroup,
} from '../pointCutControlsLogic';
import { CheckboxField, type OverrideMeta, SelectField, SliderField } from './FieldControls';

const POINT_CUT_KIND_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'flat', label: 'Flat' },
] as const;

const MUTED_NOTE_STYLE = { margin: 0, fontSize: '11px', color: 'var(--text-muted)' } as const;

export interface PointCutControlsProps {
  readonly idPrefix: string;
  readonly pointCut: PointCutConfig;
  readonly coalescePrefix: string;
  readonly override?: OverrideMeta;
  readonly spec?: PolyhedronSpec;
  readonly onChange: (pointCut: PointCutConfig, coalesceKey?: string) => void;
}

export function PointCutControls({
  idPrefix,
  pointCut,
  coalescePrefix,
  override,
  spec,
  onChange,
}: PointCutControlsProps) {
  if (spec?.allowPointCut === false) {
    return <p style={MUTED_NOTE_STYLE}>Point cutting does not apply to d2 Coin rims.</p>;
  }

  const scopeOptions = buildPointCutScopeOptions(pointCut, spec);
  const angleHint = spec ? formatVertexAnglesHint(spec.vertices) : null;
  const vertexGroups = spec ? summarizeVertexGroups(spec.vertices) : [];

  return (
    <>
      <SelectField
        id={`${idPrefix}-pc-kind`}
        label="Point Cutting"
        value={pointCut.kind}
        options={POINT_CUT_KIND_OPTIONS}
        override={override}
        onChange={(v) => onChange(setPointCutKind(pointCut, v as PointCutConfig['kind']))}
      />
      {pointCut.kind === 'flat' && (
        <>
          <SelectField
            id={`${idPrefix}-pc-scope`}
            label="Scope"
            value={pointCut.scope}
            options={scopeOptions}
            onChange={(v) => onChange(setPointCutScope(pointCut, v as PointCutScope))}
          />
          {pointCut.scope === 'by-angle' && (
            <>
              <SliderField
                id={`${idPrefix}-pc-angle`}
                label="Max Vertex Angle"
                unit="°"
                value={pointCut.maxApexAngleDeg ?? 90}
                min={35}
                max={135}
                step={1}
                onChange={(maxApexAngleDeg) =>
                  onChange({ ...pointCut, maxApexAngleDeg }, `${coalescePrefix}:pcAngle`)
                }
              />
              {angleHint && <p style={MUTED_NOTE_STYLE}>{angleHint}</p>}
            </>
          )}
          {pointCut.scope === 'by-group' && spec && (
            <div className="field">
              <span className="field-label">Vertex Groups</span>
              {vertexGroups.map((entry) => (
                <CheckboxField
                  key={entry.group}
                  id={`${idPrefix}-pc-group-${entry.group}`}
                  label={`${entry.group} (${entry.count} · ${entry.angleDeg}°)`}
                  checked={Boolean(pointCut.groups?.includes(entry.group))}
                  onChange={() => onChange(togglePointCutGroup(pointCut, entry.group))}
                />
              ))}
            </div>
          )}
          <SliderField
            id={`${idPrefix}-pc-depth`}
            label="Cut Depth"
            unit="mm"
            value={pointCut.cutDepthMm}
            min={0.1}
            max={6.0}
            step={0.05}
            onChange={(cutDepthMm) =>
              onChange({ ...pointCut, cutDepthMm }, `${coalescePrefix}:pcDepth`)
            }
          />
        </>
      )}
    </>
  );
}
