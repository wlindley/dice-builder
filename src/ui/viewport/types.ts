import type { DieBuildResult } from '../../geometry';
import type { PointCutConfig } from '../../shapes';

/** Props for the interactive 3D viewport and face-normal inspector. */
export interface DiceViewportProps {
  readonly buildResult: DieBuildResult | null;
  readonly pointCut?: PointCutConfig;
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
