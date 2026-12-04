import type { EdgeProfile, PointCutConfig, ShapeId } from '../shapes';
import type { Indicator69Config } from '../vector';
import type { ProjectAssets, ProjectMetadata } from './assetTypes';

export type { EmbeddedFontAsset, EmbeddedSvgAsset, ProjectAssets, ProjectMetadata } from './assetTypes';

/** Current serialized project schema version. */
export const SCHEMA_VERSION = 1 as const;

/** Strategy for sizing insert-blank wall inset relative to master engravings. */
export type BlankFitMode = 'snug' | 'custom';

/** Support attachment kind under the lowest die tip in print orientation. */
export type BottomTipSupportKind = 'tapered-pin' | 'none';

/** Reference to either a bundled font or an embedded project font asset. */
export type FontRef =
  | { readonly kind: 'bundled'; readonly id: string }
  | { readonly kind: 'embedded'; readonly assetId: string };

/** Content assigned to an individual die face. */
export type FaceContent =
  | { readonly kind: 'number' }
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'symbol'; readonly symbolId: string }
  | { readonly kind: 'svg'; readonly assetId: string }
  | { readonly kind: 'blank' };

/** Fin support parameters for resin SLA printing of sharp corners/edges. */
export interface FinSupportConfig {
  readonly enabled: boolean;
  readonly finDepthMm: number;
  readonly finThicknessMm: number;
  readonly tipClearanceMm: number;
  readonly bottomTipSupport: BottomTipSupportKind;
  readonly tipContactDiameterMm: number;
  readonly tipBaseDiameterMm: number;
  readonly baseRaftEnabled: boolean;
  readonly baseRaftThicknessMm: number;
  readonly baseRaftMarginMm: number;
}

/** Resin printability validation thresholds in millimeters. */
export interface PrintabilityThresholds {
  readonly minFeatureWidthMm: number;
  readonly minSafeMarginMm: number;
  readonly minWallThicknessMm: number;
}

/** Set-level default styling and manufacturing parameters. */
export interface StyleConfig {
  readonly fontRef: FontRef;
  readonly engravingDepthMm: number;
  readonly draftAngleDeg: number;
  readonly fontScale: number;
  readonly twoDigitScale: number;
  readonly letterSpacingEm: number;
  readonly offsetXMm: number;
  readonly offsetYMm: number;
  readonly rotationDeg: number;
  readonly indicator69: Indicator69Config;
  readonly edgeProfile: EdgeProfile;
  readonly pointCut: PointCutConfig;
  readonly globalScaleFactor: number;
  readonly blankFitMode: BlankFitMode;
  readonly blankClearanceMm: number;
  readonly blankWallThicknessMm: number;
  readonly finSupports: FinSupportConfig;
  readonly printability: PrintabilityThresholds;
}

/** Die-level partial overrides layered on top of project defaults. */
export interface PartialStyleOverrides {
  readonly fontRef?: FontRef;
  readonly engravingDepthMm?: number;
  readonly draftAngleDeg?: number;
  readonly fontScale?: number;
  readonly twoDigitScale?: number;
  readonly letterSpacingEm?: number;
  readonly offsetXMm?: number;
  readonly offsetYMm?: number;
  readonly rotationDeg?: number;
  readonly indicator69?: Readonly<Partial<Indicator69Config>>;
  readonly edgeProfile?: EdgeProfile;
  readonly pointCut?: PointCutConfig;
  readonly finSupports?: Readonly<Partial<FinSupportConfig>>;
}

/** Per-face overrides layered on top of resolved die styling. */
export interface FaceOverride {
  readonly content?: FaceContent;
  readonly fontRef?: FontRef;
  readonly depthMm?: number;
  readonly draftAngleDeg?: number;
  readonly scale?: number;
  readonly offsetXMm?: number;
  readonly offsetYMm?: number;
  readonly rotationDeg?: number;
  readonly letterSpacingEm?: number;
  readonly showIndicator69?: boolean;
}

/** Configuration for a single die within a project. */
export interface DieConfig {
  readonly id: string;
  readonly label: string;
  readonly shapeId: ShapeId;
  readonly sizeMm: number;
  readonly shapeParams: Readonly<Record<string, number>>;
  readonly layoutPresetId: string;
  readonly styleOverrides: PartialStyleOverrides;
  /** Stringified faceIndex keys guarantee deterministic canonical JSON keys. */
  readonly faces: Readonly<Record<string, FaceOverride>>;
}

/** Root serializable dice set project document. */
export interface DiceProject {
  readonly schemaVersion: 1;
  readonly metadata: ProjectMetadata;
  readonly assets: ProjectAssets;
  readonly defaults: StyleConfig;
  readonly dice: readonly DieConfig[];
}

/** Dynamically computed effective configuration for a single die. */
export interface ResolvedDieConfig {
  readonly id: string;
  readonly label: string;
  readonly shapeId: ShapeId;
  readonly baseSizeMm: number;
  readonly effectiveSizeMm: number;
  readonly shapeParams: Readonly<Record<string, number>>;
  readonly layoutPresetId: string;
  readonly hasSixAndNine: boolean;
  readonly fontRef: FontRef;
  readonly engravingDepthMm: number;
  readonly draftAngleDeg: number;
  readonly fontScale: number;
  readonly twoDigitScale: number;
  readonly letterSpacingEm: number;
  readonly offsetXMm: number;
  readonly offsetYMm: number;
  readonly rotationDeg: number;
  readonly indicator69: Indicator69Config;
  readonly edgeProfile: EdgeProfile;
  readonly pointCut: PointCutConfig;
  readonly globalScaleFactor: number;
  readonly blankFitMode: BlankFitMode;
  readonly blankClearanceMm: number;
  readonly blankWallThicknessMm: number;
  readonly effectiveBlankWallThicknessMm: number;
  readonly finSupports: FinSupportConfig;
  readonly printability: PrintabilityThresholds;
}

/** Dynamically computed effective configuration for a single die face. */
export interface ResolvedFaceConfig {
  readonly faceIndex: number;
  readonly content: FaceContent;
  readonly text: string;
  readonly fontRef: FontRef;
  readonly depthMm: number;
  readonly draftAngleDeg: number;
  readonly scale: number;
  readonly twoDigitScale: number;
  readonly letterSpacingEm: number;
  readonly offsetXMm: number;
  readonly offsetYMm: number;
  readonly rotationDeg: number;
  readonly indicator69: Indicator69Config;
  readonly showIndicator69: boolean;
}
