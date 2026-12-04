export type JsonRecord = Readonly<Record<string, unknown>>;

export function asRecord(value: unknown, path: string): JsonRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${path} must be a plain object`);
  }
  return value as JsonRecord;
}

export function asString(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${path} must be a string`);
  }
  return value;
}

export function asNonEmptyString(value: unknown, path: string): string {
  const str = asString(value, path);
  if (str.trim().length === 0) {
    throw new Error(`${path} must be a non-empty string`);
  }
  return str;
}

export function asNonEmptyStringArray(value: unknown, path: string): readonly string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${path} must be an array`);
  }
  return value.map((item, idx) => asNonEmptyString(item, `${path}[${idx}]`));
}

export function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    throw new Error(`${path} must be a boolean`);
  }
  return value;
}

export function asFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number`);
  }
  return value;
}

export function asPositiveNumber(value: unknown, path: string): number {
  const num = asFiniteNumber(value, path);
  if (num <= 0) {
    throw new Error(`${path} must be > 0, got ${num}`);
  }
  return num;
}

export function asNonNegativeNumber(value: unknown, path: string): number {
  const num = asFiniteNumber(value, path);
  if (num < 0) {
    throw new Error(`${path} must be >= 0, got ${num}`);
  }
  return num;
}

export function asRangeNumber(value: unknown, min: number, max: number, path: string): number {
  const num = asFiniteNumber(value, path);
  if (num < min || num > max) {
    throw new Error(`${path} must be within [${min}, ${max}], got ${num}`);
  }
  return num;
}

export function asEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    throw new Error(`${path} must be one of ${allowed.join(', ')}`);
  }
  return value as T;
}

export type FieldValidator = (value: unknown, path: string) => unknown;

export function pickValidatedFields(
  obj: JsonRecord,
  path: string,
  specs: ReadonlyArray<readonly [string, FieldValidator]>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, validate] of specs) {
    if (obj[key] !== undefined) {
      out[key] = validate(obj[key], `${path}.${key}`);
    }
  }
  return out;
}
