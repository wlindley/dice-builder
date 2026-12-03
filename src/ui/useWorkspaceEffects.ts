import { useEffect, useRef, useState } from 'react';
import type { DieBuildResult } from '../geometry';
import type { DiceProject } from '../project';
import { defaultShapeRegistry } from '../shapes';
import type { ProjectSession } from '../storage';
import {
  type GeometryClient,
  RequestCancelledError,
  WorkerGeometryClient,
} from '../worker';
import { stepFaceIndex } from './faceSummary';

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
  session: ProjectSession,
  onAppError: (msg: string) => void,
) {
  const [geometryClient, setGeometryClient] = useState<GeometryClient | null>(null);
  const [buildResult, setBuildResult] = useState<DieBuildResult | null>(null);
  const [isBuilding, setIsBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const buildSeqRef = useRef(0);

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
    }, 120);
    return () => window.clearTimeout(timer);
  }, [onAppError, project, session]);

  useEffect(() => {
    if (!geometryClient || !activeDieId) return;
    const seq = ++buildSeqRef.current;
    const timer = window.setTimeout(() => {
      setIsBuilding(true);
      setBuildError(null);
      geometryClient
        .buildDie(project, activeDieId, { quality: 'preview', orientation: 'canonical' })
        .then((result) => {
          if (buildSeqRef.current === seq) {
            setBuildResult(result);
            setIsBuilding(false);
          }
        })
        .catch((err: unknown) => {
          if (err instanceof RequestCancelledError || buildSeqRef.current !== seq) return;
          setIsBuilding(false);
          setBuildError(err instanceof Error ? err.message : String(err));
        });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [geometryClient, project, activeDieId]);

  return { geometryClient, buildResult, isBuilding, buildError };
}

export interface KeyboardShortcutsConfig {
  readonly shapeId: string;
  readonly selectedFaceIndex: number | null;
  readonly disabled: boolean;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onSave: (saveAs: boolean) => void;
  readonly onSelectFace: (faceIndex: number | null) => void;
}

export function useWorkspaceShortcuts(cfg: KeyboardShortcutsConfig): void {
  useEffect(() => {
    const faceCount = defaultShapeRegistry.byId(cfg.shapeId).faceCount;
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
        cfg.onSelectFace(stepFaceIndex(cfg.selectedFaceIndex, faceCount, e.key === 'ArrowRight' ? 1 : -1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cfg]);
}
