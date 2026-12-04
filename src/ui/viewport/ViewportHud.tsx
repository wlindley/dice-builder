import type { CSSProperties } from 'react';
import type { DieBuildResult } from '../../geometry';
import { ViewportBottomBar } from './ViewportBottomBar';

export interface ViewportHudProps {
  readonly buildResult: DieBuildResult | null;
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

const topBarStyle: CSSProperties = {
  position: 'absolute',
  top: 12,
  left: 12,
  right: 12,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  pointerEvents: 'none',
  fontFamily: 'system-ui, -apple-system, sans-serif',
  fontSize: 12,
};

const groupStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  flexWrap: 'wrap',
  pointerEvents: 'auto',
};

const segmentedGroupStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  borderRadius: 6,
  overflow: 'hidden',
  border: '1px solid rgba(148, 163, 184, 0.32)',
  background: 'rgba(15, 23, 42, 0.78)',
  backdropFilter: 'blur(6px)',
};

function buttonStyle(active = false): CSSProperties {
  return {
    appearance: 'none',
    border: active ? '1px solid rgba(56, 189, 248, 0.7)' : '1px solid rgba(148, 163, 184, 0.28)',
    background: active ? 'rgba(14, 116, 144, 0.72)' : 'rgba(15, 23, 42, 0.78)',
    color: active ? '#e0f2fe' : '#e2e8f0',
    borderRadius: 6,
    padding: '5px 10px',
    fontSize: 12,
    fontWeight: 500,
    cursor: 'pointer',
    backdropFilter: 'blur(6px)',
  };
}

function segmentButtonStyle(active: boolean): CSSProperties {
  return {
    appearance: 'none',
    border: 'none',
    background: active ? '#0ea5e9' : 'transparent',
    color: active ? '#f8fafc' : '#94a3b8',
    padding: '5px 10px',
    fontSize: 12,
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
  };
}

function ProjectionSegmentedControl({
  orthographic,
  onSetOrthographic,
}: Pick<ViewportHudProps, 'orthographic' | 'onSetOrthographic'>) {
  return (
    <div role="group" aria-label="Camera projection" style={segmentedGroupStyle}>
      <button
        type="button"
        aria-pressed={!orthographic}
        style={segmentButtonStyle(!orthographic)}
        onClick={() => onSetOrthographic(false)}
      >
        Perspective
      </button>
      <button
        type="button"
        aria-pressed={orthographic}
        style={segmentButtonStyle(orthographic)}
        onClick={() => onSetOrthographic(true)}
      >
        Orthographic
      </button>
    </div>
  );
}

/** Floating HUD overlay providing camera controls, face badge, and mesh status. */
export function ViewportHud(props: ViewportHudProps) {
  const {
    buildResult,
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
      <div style={topBarStyle}>
        <div style={groupStyle}>
          <button type="button" style={buttonStyle(false)} onClick={onResetOrbit}>
            Reset Orbit
          </button>
          <ProjectionSegmentedControl
            orthographic={orthographic}
            onSetOrthographic={onSetOrthographic}
          />
          <button
            type="button"
            aria-pressed={showGuides}
            title="Show face boundary, inscribed circle, and center crosshair on the selected face"
            style={buttonStyle(showGuides)}
            onClick={onToggleGuides}
          >
            Face Guides
          </button>
          {selectedFaceIndex !== null && (
            <button type="button" style={buttonStyle(true)} onClick={onClearFaceSnap}>
              Clear Face Snap
            </button>
          )}
        </div>
        {faceBadgeText && (
          <div style={{ ...buttonStyle(true), pointerEvents: 'none', cursor: 'default' }}>
            {faceBadgeText}
          </div>
        )}
      </div>
      <ViewportBottomBar
        buildResult={buildResult}
        isBuilding={isBuilding}
        buildError={buildError}
        selectedFaceIndex={selectedFaceIndex}
        showGuides={showGuides}
      />
    </>
  );
}
