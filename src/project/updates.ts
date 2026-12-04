import type {
  BlankFitMode,
  DiceProject,
  DieConfig,
  FaceOverride,
  PartialStyleOverrides,
  PrintabilityThresholds,
  StyleConfig,
} from './types';

/** Patch payload for updating set-level style defaults. */
export interface DefaultsPatch extends PartialStyleOverrides {
  readonly globalScaleFactor?: number;
  readonly blankFitMode?: BlankFitMode;
  readonly blankClearanceMm?: number;
  readonly blankWallThicknessMm?: number;
  readonly printability?: Readonly<Partial<PrintabilityThresholds>>;
}

/** Patch payload for updating a single die configuration. */
export type DiePatch = Partial<Omit<DieConfig, 'id'>>;

/** Finds a die by id or throws an explicit error. */
export function findDieOrThrow(project: DiceProject, dieId: string): DieConfig {
  const die = project.dice.find((entry) => entry.id === dieId);
  if (!die) {
    throw new Error(`Die "${dieId}" not found in project`);
  }
  return die;
}

/** Validates that a faceIndex is a non-negative integer. */
export function assertValidFaceIndex(faceIndex: number): void {
  if (!Number.isInteger(faceIndex) || faceIndex < 0) {
    throw new Error(`Invalid faceIndex (${faceIndex}): must be an integer >= 0`);
  }
}

function pruneUndefined<T extends object>(record: T): T {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as T;
}

function mapDieById(
  project: DiceProject,
  dieId: string,
  transform: (die: DieConfig) => DieConfig,
): DiceProject {
  findDieOrThrow(project, dieId);
  return {
    ...project,
    dice: project.dice.map((die) => (die.id === dieId ? transform(die) : die)),
  };
}

function mergeStyleOverrides(
  current: PartialStyleOverrides,
  patch: PartialStyleOverrides,
): PartialStyleOverrides {
  const indicator69 = patch.indicator69
    ? pruneUndefined({ ...current.indicator69, ...patch.indicator69 })
    : current.indicator69;
  const finSupports = patch.finSupports
    ? pruneUndefined({ ...current.finSupports, ...patch.finSupports })
    : current.finSupports;
  return pruneUndefined({ ...current, ...patch, indicator69, finSupports });
}

/** Returns a new project with patched set-level style defaults. */
export function updateProjectDefaults(
  project: DiceProject,
  patch: DefaultsPatch,
): DiceProject {
  const current = project.defaults;
  const nextDefaults: StyleConfig = {
    ...current,
    ...patch,
    indicator69: { ...current.indicator69, ...patch.indicator69 },
    finSupports: { ...current.finSupports, ...patch.finSupports },
    printability: { ...current.printability, ...patch.printability },
  };
  return { ...project, defaults: nextDefaults };
}

/** Returns a new project with a single die's properties or overrides updated. */
export function updateDie(project: DiceProject, dieId: string, patch: DiePatch): DiceProject {
  return mapDieById(project, dieId, (die) => ({
    ...die,
    ...patch,
    styleOverrides: patch.styleOverrides
      ? mergeStyleOverrides(die.styleOverrides, patch.styleOverrides)
      : die.styleOverrides,
  }));
}

/** Returns a new project with a single face override merged for the given die. */
export function updateFaceOverride(
  project: DiceProject,
  dieId: string,
  faceIndex: number,
  patch: FaceOverride,
): DiceProject {
  assertValidFaceIndex(faceIndex);
  const key = String(faceIndex);
  return mapDieById(project, dieId, (die) => {
    const merged = pruneUndefined({ ...die.faces[key], ...patch });
    return { ...die, faces: { ...die.faces, [key]: merged } };
  });
}

/** Returns a new project with the specified face override removed. */
export function clearFaceOverride(
  project: DiceProject,
  dieId: string,
  faceIndex: number,
): DiceProject {
  assertValidFaceIndex(faceIndex);
  const key = String(faceIndex);
  return mapDieById(project, dieId, (die) => {
    const { [key]: _removed, ...remaining } = die.faces;
    return { ...die, faces: remaining };
  });
}

/** Returns a new project with an additional die appended. */
export function addDieToProject(project: DiceProject, die: DieConfig): DiceProject {
  if (project.dice.some((entry) => entry.id === die.id)) {
    throw new Error(`Duplicate die id "${die.id}" in project`);
  }
  return { ...project, dice: [...project.dice, die] };
}

/** Returns a new project with the specified die removed. */
export function removeDieFromProject(project: DiceProject, dieId: string): DiceProject {
  findDieOrThrow(project, dieId);
  return { ...project, dice: project.dice.filter((entry) => entry.id !== dieId) };
}
