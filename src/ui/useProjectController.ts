import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type DiceProject, ProjectHistory, addDieToProject, createDieConfig, createExtendedMasterSetProject,
  createSingleDieProject, createStandardSetProject, removeDieFromProject, resolveDieConfig,
} from '../project';
import { type ShapeId, defaultShapeRegistry } from '../shapes';
import { BrowserProjectFilePort, IndexedDbAutoSavePort, ProjectSession } from '../storage';
import type { NewTemplateKind, WorkspaceViewMode } from './components/Toolbar';
import { createUniqueDieId, getDieFaceDescriptors } from './faceSummary';
import { useDieAnalysis } from './useDieAnalysis';
import { type PreviewMode, useWorkerPreview, useWorkspaceShortcuts } from './useWorkspaceEffects';

export type InspectorTab = 'set' | 'die' | 'face';

const TEMPLATE_BUILDERS: Readonly<Record<NewTemplateKind, () => DiceProject>> = {
  set: createStandardSetProject,
  extended: createExtendedMasterSetProject,
  d20: () => createSingleDieProject('d20-icosa'),
  d6: () => createSingleDieProject('d6-cube'),
};

export function useProjectController() {
  const [history, setHistory] = useState<ProjectHistory>(() => new ProjectHistory(createStandardSetProject()));
  const [session] = useState(() => new ProjectSession(new BrowserProjectFilePort(), new IndexedDbAutoSavePort(), history.current));
  const [activeDieId, setActiveDieId] = useState<string>(history.current.dice[0]?.id ?? 'd4-tetra');
  const [selectedFaceIndex, setSelectedFaceIndex] = useState<number | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('set');
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('single');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('master');
  const [showPrintPose, setShowPrintPose] = useState(false);
  const [platterPrintPose, setPlatterPrintPose] = useState(true);
  const [orthographic, setOrthographic] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  const [exportOpen, setExportOpen] = useState(false);
  const [appError, setAppError] = useState<string | null>(null);
  const [saveRevision, setSaveRevision] = useState(0);
  const [projectRevision, setProjectRevision] = useState(0);
  const userEditedRef = useRef(false);

  const project = history.current;
  const activeDie = project.dice.find((d) => d.id === activeDieId) ?? project.dice[0]!;
  const isDirty = saveRevision >= 0 && session.isDirty(project);
  const faceDescriptors = getDieFaceDescriptors(project, activeDie.id);
  const activePointCut = resolveDieConfig(project, activeDie.id).pointCut;
  const selectedFaceLabel = selectedFaceIndex === null
    ? null
    : (faceDescriptors.find((f) => f.faceIndex === selectedFaceIndex)?.displayLabel ?? null);

  const preview = useWorkerPreview(
    project, activeDie.id, previewMode, showPrintPose, session, setAppError, viewMode === 'single',
  );
  const analysisReport = useDieAnalysis(project, activeDie.id);

  const resetLoadedProject = useCallback((next: DiceProject, isUserEdit: boolean) => {
    if (isUserEdit) {
      userEditedRef.current = true;
      setAppError(null);
    }
    setHistory(new ProjectHistory(next));
    setActiveDieId(next.dice[0]?.id ?? '');
    setSelectedFaceIndex(null);
    setPreviewMode('master');
    setShowPrintPose(false);
    setPlatterPrintPose(true);
    setInspectorTab('set');
    setProjectRevision((r) => r + 1);
  }, []);

  useEffect(() => {
    let active = true;
    void session.restoreAutoSave().then((restored) => {
      if (active && restored && !userEditedRef.current) resetLoadedProject(restored, false);
    });
    return () => { active = false; };
  }, [resetLoadedProject, session]);

  const commitProject = useCallback((next: DiceProject, coalesceKey?: string) => {
    userEditedRef.current = true;
    setHistory((prev) => prev.push(next, coalesceKey));
  }, []);

  const replaceProject = useCallback((next: DiceProject) => resetLoadedProject(next, true), [resetLoadedProject]);

  const selectDie = useCallback((dieId: string) => {
    setActiveDieId(dieId);
    setSelectedFaceIndex(null);
  }, []);

  const selectFace = useCallback((faceIndex: number | null) => {
    setSelectedFaceIndex(faceIndex);
    if (faceIndex !== null) {
      setShowPrintPose(false);
      setOrthographic(true);
      setInspectorTab('face');
    }
  }, []);

  const togglePrintPose = useCallback(() => {
    setShowPrintPose((prev) => {
      const next = !prev;
      if (next) setSelectedFaceIndex(null);
      return next;
    });
  }, []);
  const togglePlatterPrintPose = useCallback(() => setPlatterPrintPose((prev) => !prev), []);

  const openSingleDie = useCallback((dieId: string) => {
    selectDie(dieId);
    setViewMode('single');
  }, [selectDie]);

  const inspectFace3D = useCallback((faceIndex: number) => {
    selectFace(faceIndex);
    setViewMode('single');
  }, [selectFace]);

  const addDie = useCallback((shapeId: ShapeId) => {
    const id = createUniqueDieId(project, shapeId);
    const die = createDieConfig(shapeId, defaultShapeRegistry, id);
    commitProject(addDieToProject(project, die));
    setActiveDieId(id);
    setSelectedFaceIndex(null);
  }, [commitProject, project]);

  const removeDie = useCallback((dieId: string) => {
    if (project.dice.length <= 1) return;
    const next = removeDieFromProject(project, dieId);
    commitProject(next);
    if (activeDieId === dieId) {
      setActiveDieId(next.dice[0]?.id ?? '');
      setSelectedFaceIndex(null);
    }
  }, [activeDieId, commitProject, project]);

  const newProject = useCallback((kind: NewTemplateKind) => replaceProject(TEMPLATE_BUILDERS[kind]()), [replaceProject]);

  const openProject = useCallback(async () => {
    try {
      const opened = await session.openProject();
      if (opened) { replaceProject(opened); setSaveRevision((n) => n + 1); }
    } catch (err: unknown) { setAppError(err instanceof Error ? err.message : String(err)); }
  }, [replaceProject, session]);

  const saveProject = useCallback(async (saveAs: boolean) => {
    try {
      const saved = await session.saveProject(project, saveAs);
      if (saved) setSaveRevision((n) => n + 1);
    } catch (err: unknown) { setAppError(err instanceof Error ? err.message : String(err)); }
  }, [project, session]);

  const undo = useCallback(() => setHistory((h) => h.undo()), []);
  const redo = useCallback(() => setHistory((h) => h.redo()), []);

  useWorkspaceShortcuts({
    orderedFaceIndices: faceDescriptors.map((f) => f.faceIndex),
    selectedFaceIndex,
    disabled: exportOpen,
    onUndo: undo,
    onRedo: redo,
    onSave: (saveAs) => void saveProject(saveAs),
    onSelectFace: selectFace,
  });

  return {
    project, activeDie, activeDieId, activePointCut, selectedFaceIndex, selectedFaceLabel,
    inspectorTab, setInspectorTab, viewMode, setViewMode, projectRevision,
    previewMode, setPreviewMode, showPrintPose, togglePrintPose, platterPrintPose, togglePlatterPrintPose, analysisReport,
    orthographic, setOrthographic, showGuides, toggleGuides: () => setShowGuides((v) => !v),
    exportOpen, setExportOpen, ...preview,
    appError, clearAppError: () => setAppError(null),
    isDirty, canUndo: history.canUndo, canRedo: history.canRedo,
    commitProject, selectDie, selectFace, openSingleDie, inspectFace3D,
    addDie, removeDie, newProject, openProject, saveProject, undo, redo,
  };
}
