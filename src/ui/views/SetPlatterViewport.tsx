import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { type DiceProject, resolveDieConfig } from '../../project';
import { type GeometryClient, RequestCancelledError } from '../../worker';
import { type PlatterDieEntry, SetPlatterRuntime } from './setPlatterRuntime';

export interface SetPlatterViewportProps {
  readonly project: DiceProject;
  readonly activeDieId: string;
  readonly geometryClient: GeometryClient | null;
  readonly onSelectDie: (dieId: string) => void;
  readonly onOpenSingleDie: (dieId: string) => void;
}

const OVERLAY_TOP_STYLE: CSSProperties = {
  position: 'absolute', top: 12, left: 12, right: 12,
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none',
};

const OVERLAY_BOTTOM_STYLE: CSSProperties = {
  position: 'absolute', bottom: 12, left: 12, right: 12,
  display: 'flex', alignItems: 'center', justifyContent: 'space-between', pointerEvents: 'none',
};

const RESET_BTN_STYLE: CSSProperties = {
  pointerEvents: 'auto', appearance: 'none',
  border: '1px solid rgba(148, 163, 184, 0.28)', background: 'rgba(15, 23, 42, 0.78)',
  color: '#e2e8f0', borderRadius: 6, padding: '5px 10px', fontSize: 12,
  fontWeight: 500, cursor: 'pointer', backdropFilter: 'blur(6px)',
};

const STATUS_PILL_STYLE: CSSProperties = {
  background: 'rgba(15, 23, 42, 0.78)', border: '1px solid rgba(148, 163, 184, 0.28)',
  color: '#e2e8f0', borderRadius: 999, padding: '4px 10px', fontSize: 11,
  backdropFilter: 'blur(6px)',
};

interface SequentialBuildParams {
  readonly project: DiceProject;
  readonly geometryClient: GeometryClient;
  readonly runtime: SetPlatterRuntime;
  readonly shouldReframe: boolean;
  readonly getActiveDieId: () => string;
  readonly isCancelled: () => boolean;
  readonly onStep: (index: number | null) => void;
  readonly onComplete: (total: number) => void;
  readonly onError: (message: string) => void;
}

async function runSequentialPlatterBuild(params: SequentialBuildParams): Promise<void> {
  const { project, geometryClient, runtime, shouldReframe, isCancelled } = params;
  const total = project.dice.length;
  const built: PlatterDieEntry[] = [];
  for (let i = 0; i < total; i++) {
    if (isCancelled()) return;
    const die = project.dice[i]!;
    params.onStep(i + 1);
    try {
      const result = await geometryClient.buildDie(project, die.id, {
        quality: 'preview',
        orientation: 'canonical',
      });
      if (isCancelled()) return;
      const pointCut = resolveDieConfig(project, die.id).pointCut;
      built.push({ dieId: die.id, result, pointCut });
      runtime.syncPlatter(built, params.getActiveDieId(), shouldReframe && i === total - 1);
    } catch (err: unknown) {
      if (isCancelled() || err instanceof RequestCancelledError) return;
      params.onError(err instanceof Error ? err.message : String(err));
      params.onStep(null);
      return;
    }
  }
  if (!isCancelled()) {
    params.onComplete(total);
    params.onStep(null);
  }
}

function formatStatusText(
  total: number,
  buildingIndex: number | null,
  buildError: string | null,
): string {
  if (buildError) return `Platter build error: ${buildError}`;
  if (buildingIndex !== null) return `Building set ${buildingIndex}/${total}…`;
  const noun = total === 1 ? 'die' : 'dice';
  return `${total} ${noun} on platter · Click to select · Double-click to edit`;
}

/** Multi-die 3D platter viewport displaying the entire DiceProject set side-by-side. */
export function SetPlatterViewport(props: SetPlatterViewportProps) {
  const { project, activeDieId, geometryClient, onSelectDie, onOpenSingleDie } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const runtimeRef = useRef<SetPlatterRuntime | null>(null);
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
    if (!geometryClient || project.dice.length === 0) {
      runtime.syncPlatter([], latestRef.current.activeDieId, false);
      setBuildingIndex(null);
      return;
    }
    const shouldReframe = lastFramedCountRef.current !== project.dice.length;
    void runSequentialPlatterBuild({
      project,
      geometryClient,
      runtime,
      shouldReframe,
      getActiveDieId: () => latestRef.current.activeDieId,
      isCancelled: () => cancelled,
      onStep: setBuildingIndex,
      onComplete: (total) => { lastFramedCountRef.current = total; },
      onError: setBuildError,
    });
    return () => {
      cancelled = true;
    };
  }, [project, geometryClient]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <div style={OVERLAY_TOP_STYLE}>
        <button type="button" style={RESET_BTN_STYLE} onClick={() => runtimeRef.current?.framePlatter()}>
          Reset View
        </button>
      </div>
      <div style={OVERLAY_BOTTOM_STYLE}>
        <div style={STATUS_PILL_STYLE} role="status">
          {formatStatusText(project.dice.length, buildingIndex, buildError)}
        </div>
      </div>
    </div>
  );
}
