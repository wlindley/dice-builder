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

export type PreviewMode = 'master' | 'blank';

interface PreviewJob {
  readonly project: DiceProject;
  readonly dieId: string;
  readonly previewMode: PreviewMode;
  readonly showPrintPose: boolean;
}

const AUTOSAVE_DEBOUNCE_MS = 400;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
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
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const schedulerRef = useRef<CoalescingPreviewScheduler<PreviewJob, DieBuildResult> | null>(null);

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
    const scheduler = new CoalescingPreviewScheduler<PreviewJob, DieBuildResult>({
      run: (job) => {
        const resolvedDie = resolveDieConfig(job.project, job.dieId);
        return geometryClient.buildDie(job.project, job.dieId, {
          quality: 'preview',
          mode: job.previewMode,
          orientation: job.showPrintPose ? 'print' : 'canonical',
          includeFinSupports: resolvedDie.finSupports.enabled,
        });
      },
      onStart: () => {
        setIsBuilding(true);
        setBuildError(null);
      },
      onResult: (result) => setBuildResult(result),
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

  return { geometryClient, buildResult, isBuilding, buildError };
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
