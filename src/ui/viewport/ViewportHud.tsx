import type { CSSProperties } from 'react';
import type { DieBuildResult } from '../../geometry';

export interface ViewportHudProps {
  readonly buildResult: DieBuildResult | null;
  readonly isBuilding: boolean;
  readonly buildError: string | null;
  readonly selectedFaceIndex: number | null;
  readonly orthographic: boolean;
  readonly showGuides: boolean;
  readonly onResetOrbit: () => void;
  readonly onClearFaceSnap: () => void;
  readonly onToggleOrthographic: () => void;
  readonly onToggleGuides: () => void;
}

const barStyle: CSSProperties = {
  position: 'absolute',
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

function StatusBadge({
  buildResult,
  isBuilding,
  buildError,
}: Pick<ViewportHudProps, 'buildResult' | 'isBuilding' | 'buildError'>) {
  const base: CSSProperties = {
    pointerEvents: 'auto',
    padding: '5px 10px',
    borderRadius: 6,
    backdropFilter: 'blur(6px)',
    border: '1px solid rgba(148, 163, 184, 0.24)',
    background: 'rgba(15, 23, 42, 0.82)',
    color: '#cbd5e1',
  };

  if (buildError) {
    return (
      <div
        role="alert"
        style={{
          ...base,
          background: 'rgba(127, 29, 29, 0.88)',
          borderColor: 'rgba(248, 113, 113, 0.5)',
          color: '#fee2e2',
        }}
      >
        Build failed: {buildError}
      </div>
    );
  }
  if (isBuilding) {
    return <div style={{ ...base, color: '#7dd3fc' }}>Building…</div>;
  }
  if (!buildResult) {
    return <div style={base}>Ready</div>;
  }

  const { validation, mesh } = buildResult;
  const label = validation.isManifold
    ? `Manifold ✓ · ${mesh.triangleCount.toLocaleString()} tris · ${mesh.volumeMm3.toFixed(1)} mm³`
    : `Non-Manifold ⚠ · ${mesh.triangleCount.toLocaleString()} tris · ${mesh.volumeMm3.toFixed(1)} mm³`;
  return (
    <div
      style={{
        ...base,
        color: validation.isManifold ? '#86efac' : '#fde68a',
      }}
    >
      {label}
    </div>
  );
}

/** Floating HUD overlay providing camera controls and mesh status. */
export function ViewportHud(props: ViewportHudProps) {
  const {
    buildResult,
    isBuilding,
    buildError,
    selectedFaceIndex,
    orthographic,
    showGuides,
    onResetOrbit,
    onClearFaceSnap,
    onToggleOrthographic,
    onToggleGuides,
  } = props;

  return (
    <>
      <div style={{ ...barStyle, top: 12 }}>
        <div style={groupStyle}>
          <button type="button" style={buttonStyle(false)} onClick={onResetOrbit}>
            Reset Orbit
          </button>
          <button
            type="button"
            aria-pressed={orthographic}
            style={buttonStyle(orthographic)}
            onClick={onToggleOrthographic}
          >
            {orthographic ? 'Ortho' : 'Persp'}
          </button>
          <button
            type="button"
            aria-pressed={showGuides}
            style={buttonStyle(showGuides)}
            onClick={onToggleGuides}
          >
            Guides
          </button>
          {selectedFaceIndex !== null && (
            <button type="button" style={buttonStyle(true)} onClick={onClearFaceSnap}>
              Clear Face Snap
            </button>
          )}
        </div>
        {selectedFaceIndex !== null && (
          <div
            style={{
              ...buttonStyle(true),
              pointerEvents: 'none',
              cursor: 'default',
            }}
          >
            Face #{selectedFaceIndex + 1}
          </div>
        )}
      </div>
      <div style={{ ...barStyle, bottom: 12 }}>
        <StatusBadge
          buildResult={buildResult}
          isBuilding={isBuilding}
          buildError={buildError}
        />
      </div>
    </>
  );
}
