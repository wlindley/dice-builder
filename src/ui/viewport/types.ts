import type { DieAnalysisReport } from '../../analysis';
import type { DieBuildResult } from '../../geometry';
import type { PointCutConfig } from '../../shapes';

/** Preview geometry mode for the 3D viewport: engraved master, unnumbered blank, or X-Ray clearance. */
export type DiePreviewMode = 'master' | 'blank' | 'xray';

/** Props for the interactive 3D viewport and face-normal inspector. */
export interface DiceViewportProps {
  readonly buildResult: DieBuildResult | null;
  readonly blankBuildResult?: DieBuildResult | null;
  readonly projectRevision?: number;
  readonly pointCut?: PointCutConfig;
  readonly analysisReport?: DieAnalysisReport | null;
  readonly previewMode?: DiePreviewMode;
  readonly onSetPreviewMode?: (mode: DiePreviewMode) => void;
  readonly showPrintPose?: boolean;
  readonly onTogglePrintPose?: () => void;
  readonly isBuilding: boolean;
  readonly buildError: string | null;
  readonly selectedFaceIndex: number | null;
  readonly selectedFaceLabel?: string | null;
  readonly onSelectFace: (faceIndex: number | null) => void;
  readonly orthographic: boolean;
  readonly onSetOrthographic: (orthographic: boolean) => void;
  readonly showGuides: boolean;
  readonly onToggleGuides: () => void;
}
