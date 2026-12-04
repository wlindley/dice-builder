import type { CSSProperties } from 'react';
import type { DiePreviewMode } from './types';

export const hudTopBarStyle: CSSProperties = {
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

export const hudGroupStyle: CSSProperties = {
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

export function hudButtonStyle(active = false): CSSProperties {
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

export function ProjectionSegmentedControl({
  orthographic,
  onSetOrthographic,
}: {
  readonly orthographic: boolean;
  readonly onSetOrthographic: (orthographic: boolean) => void;
}) {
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

export function PreviewModeSegmentedControl({
  previewMode,
  onSetPreviewMode,
}: {
  readonly previewMode: DiePreviewMode;
  readonly onSetPreviewMode: (mode: DiePreviewMode) => void;
}) {
  return (
    <div role="group" aria-label="Die preview mode" style={segmentedGroupStyle}>
      <button
        type="button"
        aria-pressed={previewMode === 'master'}
        title="Preview numbered master die"
        style={segmentButtonStyle(previewMode === 'master')}
        onClick={() => onSetPreviewMode('master')}
      >
        Master
      </button>
      <button
        type="button"
        aria-pressed={previewMode === 'blank'}
        title="Preview unnumbered inner insert blank"
        style={segmentButtonStyle(previewMode === 'blank')}
        onClick={() => onSetPreviewMode('blank')}
      >
        Insert Blank
      </button>
      <button
        type="button"
        aria-pressed={previewMode === 'xray'}
        title="Translucent master shell with solid insert blank inside to check clearance"
        style={segmentButtonStyle(previewMode === 'xray')}
        onClick={() => onSetPreviewMode('xray')}
      >
        X-Ray
      </button>
    </div>
  );
}
