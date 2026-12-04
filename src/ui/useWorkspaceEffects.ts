import { useEffect, useRef, useState } from 'react';
import type { DieBuildResult } from '../geometry';
import { type DiceProject, resolveDieConfig } from '../project';
import type { ProjectSession } from '../storage';
import {
  type GeometryClient,
  RequestCancelledError,
  WorkerGeometryClient,
} from '../worker';
import { stepOrderedFaceIndex } from './faceSummary';
import { CoalescingPreviewScheduler } from './previewScheduler';

export type PreviewMode = 'master' | 'blank' | 'xray';

export interface PreviewJob {
  readonly project: DiceProject;
  readonly dieId: string;
  readonly previewMode: PreviewMode;
  readonly showPrintPose: boolean;
}

export interface PreviewBuildOutput {
  readonly master: DieBuildResult;
  readonly blank: DieBuildResult | null;
}

const AUTOSAVE_DEBOUNCE_MS = 400;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** Runs a preview geometry job, building both master and blank sequentially for X-Ray mode. */
export async function runPreviewBuildJob(
  geometryClient: GeometryClient,
  job: PreviewJob,
): Promise<PreviewBuildOutput> {
  const resolvedDie = resolveDieConfig(job.project, job.dieId);
  const orientation = job.showPrintPose ? 'print' : 'canonical';
  if (job.previewMode === 'xray') {
    const master = await geometryClient.buildDie(job.project, job.dieId, {
      quality: 'preview',
      mode: 'master',
      orientation,
      includeFinSupports: resolvedDie.finSupports.enabled,
    });
    const blank = await geometryClient.buildDie(job.project, job.dieId, {
      quality: 'preview',
      mode: 'blank',
      orientation,
      includeFinSupports: false,
    });
    return { master, blank };
  }
  const master = await geometryClient.buildDie(job.project, job.dieId, {
    quality: 'preview',
    mode: job.previewMode,
    orientation,
    includeFinSupports: resolvedDie.finSupports.enabled,
  });
  return { master, blank: null };
}

export function useWorkerPreview(
  project: DiceProject,
  activeDieId: string,
  previewMode: PreviewMode,
  showPrintPose: boolean,
  session: ProjectSession,
  onAppError: (msg: string) => void,
  enabled: boolean,
) {
  const [geometryClient, setGeometryClient] = useState<GeometryClient | null>(null);
  const [buildResult, setBuildResult] = useState<DieBuildResult | null>(null);
  const [blankBuildResult, setBlankBuildResult] = useState<DieBuildResult | null>(null);
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const schedulerRef = useRef<CoalescingPreviewScheduler<PreviewJob, PreviewBuildOutput> | null>(null);

  useEffect(() => {
    const client = new WorkerGeometryClient({ baseUrl: import.meta.env.BASE_URL });
    setGeometryClient(client);
    return () => {
      client.dispose();
      setGeometryClient(null);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void session.autoSave(project).catch((err: unknown) => {
        onAppError(err instanceof Error ? err.message : String(err));
      });
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [onAppError, project, session]);

  useEffect(() => {
    if (!geometryClient) return;
    const scheduler = new CoalescingPreviewScheduler<PreviewJob, PreviewBuildOutput>({
      run: (job) => runPreviewBuildJob(geometryClient, job),
      onStart: () => {
        setIsBuilding(true);
        setBuildError(null);
      },
      onResult: (result) => {
        setBuildResult(result.master);
        setBlankBuildResult(result.blank);
      },
      onError: (err) => {
        if (err instanceof RequestCancelledError) return;
        setBuildError(err instanceof Error ? err.message : String(err));
      },
      onIdle: () => setIsBuilding(false),
    });
    schedulerRef.current = scheduler;
    return () => {
      scheduler.dispose();
      schedulerRef.current = null;
    };
  }, [geometryClient]);

  useEffect(() => {
    if (!enabled || !geometryClient || !activeDieId || !schedulerRef.current) return;
    schedulerRef.current.enqueue({ project, dieId: activeDieId, previewMode, showPrintPose });
  }, [enabled, geometryClient, project, activeDieId, previewMode, showPrintPose]);

  return { geometryClient, buildResult, blankBuildResult, isBuilding, buildError };
}

export interface KeyboardShortcutsConfig {
  readonly orderedFaceIndices: readonly number[];
  readonly selectedFaceIndex: number | null;
  readonly disabled: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onSave: (saveAs: boolean) => void;
  readonly onSelectFace: (faceIndex: number | null) => void;
}

export function useWorkspaceShortcuts(cfg: KeyboardShortcutsConfig): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (cfg.disabled) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) cfg.onRedo();
        else cfg.onUndo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        cfg.onRedo();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        cfg.onSave(e.shiftKey);
      } else if (!mod && !isEditableElement(e.target) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        cfg.onSelectFace(
          stepOrderedFaceIndex(cfg.selectedFaceIndex, cfg.orderedFaceIndices, e.key === 'ArrowRight' ? 1 : -1),
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cfg]);
}
