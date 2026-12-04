import type { CSSProperties } from 'react';
import type { DieBuildResult } from '../../geometry';

export interface ViewportBottomBarProps {
  readonly buildResult: DieBuildResult | null;
  readonly isBuilding: boolean;
  readonly buildError: string | null;
  readonly selectedFaceIndex: number | null;
  readonly showGuides: boolean;
}

const pillBase: CSSProperties = {
  pointerEvents: 'auto',
  padding: '5px 10px',
  borderRadius: 6,
  backdropFilter: 'blur(6px)',
  border: '1px solid rgba(148, 163, 184, 0.24)',
  background: 'rgba(15, 23, 42, 0.82)',
  color: '#cbd5e1',
};

const swatchStyle = (color: string): CSSProperties => ({
  display: 'inline-block',
  width: 8,
  height: 8,
  borderRadius: 2,
  background: color,
  flexShrink: 0,
});

function StatusBadge({
  buildResult,
  isBuilding,
  buildError,
}: Pick<ViewportBottomBarProps, 'buildResult' | 'isBuilding' | 'buildError'>) {
  if (buildError) {
    return (
      <div
        role="alert"
        style={{
          ...pillBase,
          background: 'rgba(127, 29, 29, 0.88)',
          borderColor: 'rgba(248, 113, 113, 0.5)',
          color: '#fee2e2',
        }}
      >
        Build failed: {buildError}
      </div>
    );
  }
  if (isBuilding) return <div style={{ ...pillBase, color: '#7dd3fc' }}>Building…</div>;
  if (!buildResult) return <div style={pillBase}>Ready</div>;

  const { validation, mesh } = buildResult;
  const stats = `${mesh.triangleCount.toLocaleString()} tris · ${mesh.volumeMm3.toFixed(1)} mm³`;
  const label = validation.isManifold ? `Manifold ✓ · ${stats}` : `Non-Manifold ⚠ · ${stats}`;
  return (
    <div style={{ ...pillBase, color: validation.isManifold ? '#86efac' : '#fde68a' }}>
      {label}
    </div>
  );
}

function GuideLegend({
  buildResult,
  selectedFaceIndex,
}: Pick<ViewportBottomBarProps, 'buildResult' | 'selectedFaceIndex'>) {
  const face =
    selectedFaceIndex !== null
      ? buildResult?.spec.faces.find((f) => f.faceIndex === selectedFaceIndex)
      : undefined;

  if (!face) {
    return (
      <div style={{ ...pillBase, color: '#94a3b8' }}>
        Face Guides: select a face to show edge, inscribed circle &amp; center
      </div>
    );
  }

  return (
    <div style={{ ...pillBase, display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span style={swatchStyle('#0066ff')} />
        Face edge
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span style={swatchStyle('#ea580c')} />
        Inscribed Ø {(face.inscribedRadiusMm * 2).toFixed(1)} mm
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span style={swatchStyle('#0f766e')} />
        Center axes
      </span>
    </div>
  );
}

/** Bottom HUD row displaying mesh validation stats and optional Face Guides legend. */
export function ViewportBottomBar(props: ViewportBottomBarProps) {
  const { buildResult, isBuilding, buildError, selectedFaceIndex, showGuides } = props;
  return (
    <div
      style={{
        position: 'absolute',
        left: 12,
        right: 12,
        bottom: 12,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        pointerEvents: 'none',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: 12,
      }}
    >
      <StatusBadge buildResult={buildResult} isBuilding={isBuilding} buildError={buildError} />
      {showGuides && (
        <GuideLegend buildResult={buildResult} selectedFaceIndex={selectedFaceIndex} />
      )}
    </div>
  );
}
