import type { ChangeEvent } from 'react';
import type { FontRef } from '../../project';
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
        <span>
          {label}
          {unit ? ` (${unit})` : ''}
        </span>
        {override && (
          <span className={override.isOverridden ? 'badge-overridden' : 'badge-inherited'}>
            {override.isOverridden ? 'Override' : '(inherited)'}
          </span>
        )}
      </label>
      {override?.isOverridden && (
        <button type="button" className="btn btn-xs" onClick={override.onReset}>
          Reset
        </button>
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
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={handleInput}
        />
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
      <select
        id={id}
        className="select"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export interface FontSelectFieldProps {
  readonly id: string;
  readonly label: string;
  readonly fontRef: FontRef;
  readonly override?: OverrideMeta;
  readonly onChange: (fontRef: FontRef) => void;
}

export function FontSelectField({ id, label, fontRef, override, onChange }: FontSelectFieldProps) {
  const options: SelectOption[] = BUNDLED_FONTS.map((font) => ({
    value: font.id,
    label: `${font.displayName} (${font.category})`,
  }));
  const currentVal = fontRef.kind === 'bundled' ? fontRef.id : `embedded:${fontRef.assetId}`;
  if (fontRef.kind === 'embedded') {
    options.unshift({ value: currentVal, label: `Embedded (${fontRef.assetId})` });
  }
  return (
    <SelectField
      id={id}
      label={label}
      value={currentVal}
      options={options}
      override={override}
      onChange={(next) => {
        if (!next.startsWith('embedded:')) {
          onChange({ kind: 'bundled', id: next });
        }
      }}
    />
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
