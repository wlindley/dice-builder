import type { DieAnalysisReport } from '../../analysis';
import type { DieBuildResult } from '../../geometry';
import type { DiePreviewMode } from './types';
import { ViewportBottomBar } from './ViewportBottomBar';
import {
  PreviewModeSegmentedControl,
  ProjectionSegmentedControl,
  hudButtonStyle,
  hudGroupStyle,
  hudTopBarStyle,
} from './ViewportHudControls';

export interface ViewportHudProps {
  readonly buildResult: DieBuildResult | null;
  readonly analysisReport?: DieAnalysisReport | null;
  readonly previewMode?: DiePreviewMode;
  readonly onSetPreviewMode?: (mode: DiePreviewMode) => void;
  readonly showPrintPose?: boolean;
  readonly onTogglePrintPose?: () => void;
  readonly isBuilding: boolean;
  readonly buildError: string | null;
  readonly selectedFaceIndex: number | null;
  readonly selectedFaceLabel?: string | null;
  readonly orthographic: boolean;
  readonly showGuides: boolean;
  readonly onResetOrbit: () => void;
  readonly onClearFaceSnap: () => void;
  readonly onSetOrthographic: (orthographic: boolean) => void;
  readonly onToggleGuides: () => void;
}

/** Floating HUD overlay providing camera controls, preview toggles, face badge, and mesh status. */
export function ViewportHud(props: ViewportHudProps) {
  const {
    buildResult,
    analysisReport,
    previewMode = 'master',
    onSetPreviewMode,
    showPrintPose = false,
    onTogglePrintPose,
    isBuilding,
    buildError,
    selectedFaceIndex,
    selectedFaceLabel,
    orthographic,
    showGuides,
    onResetOrbit,
    onClearFaceSnap,
    onSetOrthographic,
    onToggleGuides,
  } = props;

  const faceBadgeText =
    selectedFaceIndex === null
      ? null
      : selectedFaceLabel
        ? `Face: ${selectedFaceLabel}`
        : `Face #${selectedFaceIndex + 1}`;

  return (
    <>
      <div style={hudTopBarStyle}>
        <div style={hudGroupStyle}>
          <button type="button" style={hudButtonStyle(false)} onClick={onResetOrbit}>
            Reset Orbit
          </button>
          <ProjectionSegmentedControl
            orthographic={orthographic}
            onSetOrthographic={onSetOrthographic}
          />
          {onSetPreviewMode && (
            <PreviewModeSegmentedControl
              previewMode={previewMode}
              onSetPreviewMode={onSetPreviewMode}
            />
          )}
          {onTogglePrintPose && (
            <button
              type="button"
              aria-pressed={showPrintPose}
              title="Preview vertex-down resin print orientation and bumper/fin supports"
              style={hudButtonStyle(showPrintPose)}
              onClick={onTogglePrintPose}
            >
              Print Pose
            </button>
          )}
          <button
            type="button"
            aria-pressed={showGuides}
            title="Show face boundary, inscribed circle, and center crosshair on the selected face"
            style={hudButtonStyle(showGuides)}
            onClick={onToggleGuides}
          >
            Face Guides
          </button>
          {selectedFaceIndex !== null && (
            <button type="button" style={hudButtonStyle(true)} onClick={onClearFaceSnap}>
              Clear Face Snap
            </button>
          )}
        </div>
        {faceBadgeText && (
          <div style={{ ...hudButtonStyle(true), pointerEvents: 'none', cursor: 'default' }}>
            {faceBadgeText}
          </div>
        )}
      </div>
      <ViewportBottomBar
        buildResult={buildResult}
        analysisReport={analysisReport}
        isBuilding={isBuilding}
        buildError={buildError}
        selectedFaceIndex={selectedFaceIndex}
        showGuides={showGuides && !showPrintPose}
      />
    </>
  );
}
