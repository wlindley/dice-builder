import type { DieBuildResult } from '../../geometry';

/** Props for the interactive 3D viewport and face-normal inspector. */
export interface DiceViewportProps {
  readonly buildResult: DieBuildResult | null;
  readonly isBuilding: boolean;
  readonly buildError: string | null;
  readonly selectedFaceIndex: number | null;
  readonly onSelectFace: (faceIndex: number | null) => void;
  readonly orthographic: boolean;
  readonly onToggleOrthographic: () => void;
  readonly showGuides: boolean;
  readonly onToggleGuides: () => void;
}
