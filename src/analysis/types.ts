import type { Vec2 } from '../math';
import type { FontRef } from '../project';
import type { ParsedFont } from '../vector';

/** Severity level of a resin printability analysis finding. */
export type IssueSeverity = 'error' | 'warning';

/** Categorized printability failure or risk code. */
export type IssueCode =
  | 'SAFE_MARGIN'
  | 'THIN_WALL'
  | 'THIN_STROKE'
  | 'FRAGILE_ISLAND'
  | 'BLANK_FIT';

/** Single printability error or warning reported for a die or face. */
export interface PrintabilityIssue {
  readonly severity: IssueSeverity;
  readonly code: IssueCode;
  readonly dieId: string;
  readonly faceIndex?: number;
  readonly message: string;
  readonly measuredMm: number;
  readonly thresholdMm: number;
}

/** Per-face printability metrics and safe-margin boundary summary. */
export interface FaceAnalysisSummary {
  readonly faceIndex: number;
  readonly safeMarginPolygon2D: readonly Vec2[];
  readonly minEdgeDistanceMm: number | null;
  readonly issues: readonly PrintabilityIssue[];
}

/** Aggregated printability analysis report for a single die. */
export interface DieAnalysisReport {
  readonly dieId: string;
  readonly faces: readonly FaceAnalysisSummary[];
  readonly issues: readonly PrintabilityIssue[];
  readonly errorCount: number;
  readonly warningCount: number;
  readonly maxEngravingDepthMm: number;
  readonly blankClearanceMm: number;
}

/** Dependency-injected font lookup resolving FontRef to a ParsedFont. */
export type AnalysisFontResolver = (fontRef: FontRef) => ParsedFont;
