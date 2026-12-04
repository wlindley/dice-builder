import type { ChangeEvent } from 'react';
import type { EmbeddedFontAsset, FontRef } from '../../project';
import { BUNDLED_FONTS } from '../../vector';

export interface OverrideMeta {
  readonly isOverridden: boolean;
  readonly onReset: () => void;
}

interface FieldHeaderProps {
  readonly label: string;
  readonly htmlFor: string;
  readonly unit?: string;
  readonly override?: OverrideMeta;
}

export function FieldHeader({ label, htmlFor, unit, override }: FieldHeaderProps) {
  return (
    <div className="field-head">
      <label className="field-label" htmlFor={htmlFor}>
        <span>{label}{unit ? ` (${unit})` : ''}</span>
        {override && (
          <span className={override.isOverridden ? 'badge-overridden' : 'badge-inherited'}>
            {override.isOverridden ? 'Override' : '(inherited)'}
          </span>
        )}
      </label>
      {override?.isOverridden && (
        <button type="button" className="btn btn-xs" onClick={override.onReset}>Reset</button>
      )}
    </div>
  );
}

export interface SliderFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit?: string;
  readonly override?: OverrideMeta;
  readonly onChange: (value: number) => void;
}

export function SliderField(props: SliderFieldProps) {
  const { id, label, value, min, max, step, unit, override, onChange } = props;

  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    const parsed = Number(event.target.value);
    if (Number.isFinite(parsed)) {
      onChange(Math.min(max, Math.max(min, parsed)));
    }
  };

  return (
    <div className="field">
      <FieldHeader label={label} htmlFor={id} unit={unit} override={override} />
      <div className="slider-row">
        <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={handleInput} />
        <input
          aria-label={`${label} numeric value`}
          className="input"
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number(value.toFixed(4))}
          onChange={handleInput}
        />
      </div>
    </div>
  );
}

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

export interface SelectFieldProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly SelectOption[];
  readonly override?: OverrideMeta;
  readonly onChange: (value: string) => void;
}

export function SelectField({ id, label, value, options, override, onChange }: SelectFieldProps) {
  return (
    <div className="field">
      <FieldHeader label={label} htmlFor={id} override={override} />
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

export interface FontSelectFieldProps {
  readonly id: string;
  readonly label: string;
  readonly fontRef: FontRef;
  readonly embeddedFonts?: Readonly<Record<string, EmbeddedFontAsset>>;
  readonly override?: OverrideMeta;
  readonly onChange: (fontRef: FontRef) => void;
}

const EMBEDDED_PREFIX = 'embedded:';

export function FontSelectField(props: FontSelectFieldProps) {
  const { id, label, fontRef, embeddedFonts, override, onChange } = props;
  const currentVal = fontRef.kind === 'bundled' ? fontRef.id : `${EMBEDDED_PREFIX}${fontRef.assetId}`;
  const uploaded = Object.entries(embeddedFonts ?? {}).sort(([, a], [, b]) =>
    a.familyName.localeCompare(b.familyName),
  );
  const missingEmbedded =
    fontRef.kind === 'embedded' && !(fontRef.assetId in (embeddedFonts ?? {}));

  const handleSelect = (next: string) => {
    onChange(
      next.startsWith(EMBEDDED_PREFIX)
        ? { kind: 'embedded', assetId: next.slice(EMBEDDED_PREFIX.length) }
        : { kind: 'bundled', id: next },
    );
  };

  return (
    <div className="field">
      <FieldHeader label={label} htmlFor={id} override={override} />
      <select id={id} className="select" value={currentVal} onChange={(e) => handleSelect(e.target.value)}>
        {(uploaded.length > 0 || missingEmbedded) && (
          <optgroup label="Uploaded Fonts">
            {missingEmbedded && fontRef.kind === 'embedded' && (
              <option value={currentVal}>{`Embedded (${fontRef.assetId})`}</option>
            )}
            {uploaded.map(([assetId, asset]) => (
              <option key={assetId} value={`${EMBEDDED_PREFIX}${assetId}`}>
                {asset.familyName} ({asset.format.toUpperCase()})
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Bundled Fonts">
          {BUNDLED_FONTS.map((f) => (
            <option key={f.id} value={f.id}>{f.displayName} ({f.category})</option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}

export interface CheckboxFieldProps {
  readonly id: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}

export function CheckboxField({ id, label, checked, onChange }: CheckboxFieldProps) {
  return (
    <label className="checkbox-row" htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
