import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { DiceProject } from '../../project';
import type { GeometryClient } from '../../worker';
import type { DiePreviewMode } from '../viewport/types';
import {
  PreviewModeSegmentedControl,
  hudButtonStyle,
  hudGroupStyle,
  hudTopBarStyle,
} from '../viewport/ViewportHudControls';
import { runSequentialPlatterBuild } from './setPlatterBuild';
import { SetPlatterRuntime } from './setPlatterRuntime';

export interface SetPlatterViewportProps {
  readonly project: DiceProject;
  readonly projectRevision: number;
  readonly activeDieId: string;
  readonly geometryClient: GeometryClient | null;
  readonly previewMode: DiePreviewMode;
  readonly onSetPreviewMode: (mode: DiePreviewMode) => void;
  readonly showPrintPose: boolean;
  readonly onTogglePrintPose: () => void;
  readonly onSelectDie: (dieId: string) => void;
  readonly onOpenSingleDie: (dieId: string) => void;
}

const OVERLAY_BOTTOM_STYLE: CSSProperties = {
  position: 'absolute', bottom: 12, left: 12, right: 12,
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none',
};

const STATUS_PILL_STYLE: CSSProperties = {
  background: 'rgba(15, 23, 42, 0.78)', border: '1px solid rgba(148, 163, 184, 0.28)',
  color: '#e2e8f0', borderRadius: 999, padding: '4px 10px', fontSize: 11,
  backdropFilter: 'blur(6px)',
};

function formatStatusText(
  total: number,
  showPrintPose: boolean,
  buildingIndex: number | null,
  buildError: string | null,
): string {
  if (buildError) return `Platter build error: ${buildError}`;
  if (buildingIndex !== null) return `Building set ${buildingIndex}/${total}…`;
  const noun = total === 1 ? 'die' : 'dice';
  return showPrintPose
    ? `${total} ${noun} · Build Plate Pose (matches Combined Build Plate export) · Click to select · Double-click to edit`
    : `${total} ${noun} on platter · Click to select · Double-click to edit`;
}

/** Multi-die 3D platter viewport displaying the entire DiceProject set side-by-side. */
export function SetPlatterViewport(props: SetPlatterViewportProps) {
  const {
    project, projectRevision, activeDieId, geometryClient,
    previewMode, onSetPreviewMode, showPrintPose, onTogglePrintPose,
    onSelectDie, onOpenSingleDie,
  } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<SetPlatterRuntime | null>(null);
  const lastRevisionRef = useRef<number | null>(null);
  const lastFramedCountRef = useRef<number | null>(null);
  const latestRef = useRef({ activeDieId, onSelectDie, onOpenSingleDie });
  latestRef.current = { activeDieId, onSelectDie, onOpenSingleDie };

  const [buildingIndex, setBuildingIndex] = useState<number | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const runtime = new SetPlatterRuntime(container, {
      onSelectDie: (id) => latestRef.current.onSelectDie(id),
      onOpenSingleDie: (id) => latestRef.current.onOpenSingleDie(id),
    });
    runtimeRef.current = runtime;
    return () => {
      runtime.dispose();
      runtimeRef.current = null;
    };
  }, []);

  useEffect(() => {
    runtimeRef.current?.updateSelectionRing(activeDieId);
  }, [activeDieId]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    let cancelled = false;
    setBuildError(null);
    const revisionChanged = lastRevisionRef.current !== projectRevision;
    if (revisionChanged) {
      lastRevisionRef.current = projectRevision;
      lastFramedCountRef.current = null;
      runtime.syncPlatter([], latestRef.current.activeDieId, false);
    }
    if (!geometryClient || project.dice.length === 0) {
      runtime.syncPlatter([], latestRef.current.activeDieId, false);
      lastFramedCountRef.current = 0;
      setBuildingIndex(null);
      return;
    }
    const shouldReframe = revisionChanged || lastFramedCountRef.current !== project.dice.length;
    void runSequentialPlatterBuild({
      project, geometryClient, runtime, previewMode, showPrintPose, shouldReframe,
      getActiveDieId: () => latestRef.current.activeDieId,
      isCancelled: () => cancelled,
      onStep: setBuildingIndex,
      onComplete: (total) => { lastFramedCountRef.current = total; },
      onError: setBuildError,
    });
    return () => { cancelled = true; };
  }, [project, projectRevision, geometryClient, previewMode, showPrintPose]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <div style={hudTopBarStyle}>
        <div style={hudGroupStyle}>
          <button type="button" style={hudButtonStyle(false)} onClick={() => runtimeRef.current?.framePlatter()}>
            Reset View
          </button>
          <PreviewModeSegmentedControl previewMode={previewMode} onSetPreviewMode={onSetPreviewMode} />
          <button
            type="button"
            aria-pressed={showPrintPose}
            title="Preview vertex-down resin print orientation and bumper/fin supports"
            style={hudButtonStyle(showPrintPose)}
            onClick={onTogglePrintPose}
          >
            Print Pose
          </button>
        </div>
      </div>
      <div style={OVERLAY_BOTTOM_STYLE}>
        <div style={STATUS_PILL_STYLE} role="status">
          {formatStatusText(project.dice.length, showPrintPose, buildingIndex, buildError)}
        </div>
      </div>
    </div>
  );
}
