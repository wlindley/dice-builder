import { type DiceProject, resolveDieConfig } from '../project';

export type BlankClearanceTone = 'ok' | 'warn' | 'collision';

export interface BlankClearanceSummary {
  readonly clearanceMm: number;
  readonly tone: BlankClearanceTone;
  readonly color: string;
  readonly collides: boolean;
  readonly label: string;
}

const SNUG_MARGIN_MM = 0.2;
const SAFE_CLEARANCE_MM = 0.1;

/** Computes the deepest engraving across project defaults, die overrides, and face overrides. */
export function computeMaxEngravingDepthMm(project: DiceProject): number {
  let maxDepth = project.defaults.engravingDepthMm;
  for (const die of project.dice) {
    if (die.styleOverrides.engravingDepthMm !== undefined) {
      maxDepth = Math.max(maxDepth, die.styleOverrides.engravingDepthMm);
    }
    for (const face of Object.values(die.faces)) {
      if (face.depthMm !== undefined) {
        maxDepth = Math.max(maxDepth, face.depthMm);
      }
    }
  }
  return maxDepth;
}

/** Evaluates blank wall clearance past the deepest engraving and formats the status readout. */
export function evaluateBlankClearance(
  blankWallThicknessMm: number,
  maxEngravingDepthMm: number,
): BlankClearanceSummary {
  // Round to 1e-6 mm so decimal slider steps (e.g. 0.9 - 0.8) do not misclassify as < 0.1.
  const clearanceMm = Math.round((blankWallThicknessMm - maxEngravingDepthMm) * 1e6) / 1e6;
  const formatted =
    Math.abs(clearanceMm) < 1e-6
      ? '0.00'
      : clearanceMm > 0
        ? `+${clearanceMm.toFixed(2)}`
        : clearanceMm.toFixed(2);

  if (clearanceMm >= SAFE_CLEARANCE_MM) {
    return {
      clearanceMm,
      tone: 'ok',
      color: '#86efac',
      collides: false,
      label: `Clearance past numbers: ${formatted} mm`,
    };
  }
  if (clearanceMm > 0) {
    return {
      clearanceMm,
      tone: 'warn',
      color: '#fde68a',
      collides: false,
      label: `Clearance past numbers: ${formatted} mm`,
    };
  }
  return {
    clearanceMm,
    tone: 'collision',
    color: '#fca5a5',
    collides: true,
    label: `Clearance past numbers: ${formatted} mm ⚠ collides with numbers`,
  };
}

/** Computes the snug blank wall thickness (+0.2 mm past the deepest engraving). */
export function computeSnugBlankWallMm(maxEngravingDepthMm: number): number {
  return Number((maxEngravingDepthMm + SNUG_MARGIN_MM).toFixed(2));
}

/** Resolves whether fin supports are enabled on the active die (defaulting false if missing). */
export function resolveActiveDieFinSupportDefault(
  project: DiceProject,
  activeDieId: string,
): boolean {
  if (!project.dice.some((die) => die.id === activeDieId)) {
    return false;
  }
  return resolveDieConfig(project, activeDieId).finSupports.enabled;
}
