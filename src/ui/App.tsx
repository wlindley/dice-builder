import {
  addEmbeddedFontAsset,
  addEmbeddedSvgAsset,
  clearFaceOverride,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
} from '../project';
import { computeMaxEngravingDepthMm } from './blankClearance';
import { DiceNavigator } from './components/DiceNavigator';
import { DieInspector } from './components/DieInspector';
import { ExportDialog } from './components/ExportDialog';
import { FaceInspector } from './components/FaceInspector';
import { PrintabilityPanel } from './components/PrintabilityPanel';
import { SetInspector } from './components/SetInspector';
import { Toolbar, type WorkspaceViewMode } from './components/Toolbar';
import { type InspectorTab, useProjectController } from './useProjectController';
import { FaceContactSheet, SetPlatterViewport } from './views';
import { DiceViewport } from './viewport';

const TABS: ReadonlyArray<{ readonly id: InspectorTab; readonly label: string }> = [
  { id: 'set', label: 'Set' },
  { id: 'die', label: 'Die' },
  { id: 'face', label: 'Face' },
];

const VIEWPORT_LABELS: Readonly<Record<WorkspaceViewMode, string>> = {
  single: '3D Die Viewport',
  platter: '3D Set Platter Viewport',
  contact: '2D Face Contact Sheet',
};

export function App() {
  const c = useProjectController();
  const { project, activeDie } = c;

  return (
    <div className="app-shell">
      <Toolbar
        projectName={project.metadata.name}
        isDirty={c.isDirty}
        canUndo={c.canUndo}
        canRedo={c.canRedo}
        viewMode={c.viewMode}
        onChangeViewMode={c.setViewMode}
        onRenameProject={(name) => c.commitProject({ ...project, metadata: { ...project.metadata, name } }, 'project-name')}
        onNewProject={c.newProject}
        onOpenProject={() => void c.openProject()}
        onSaveProject={(saveAs) => void c.saveProject(saveAs)}
        onUndo={c.undo}
        onRedo={c.redo}
        onOpenExport={() => c.setExportOpen(true)}
      />

      {c.appError && (
        <div className="error-banner" role="alert">
          <span>{c.appError}</span>
          <button type="button" className="btn btn-xs" onClick={c.clearAppError}>Dismiss</button>
        </div>
      )}

      <main className="workspace">
        <DiceNavigator
          project={project}
          activeDieId={activeDie.id}
          selectedFaceIndex={c.selectedFaceIndex}
          analysisReport={c.analysisReport}
          onSelectDie={c.selectDie}
          onAddDie={c.addDie}
          onRemoveDie={c.removeDie}
          onSelectFace={c.selectFace}
        />

        <section className="viewport-stage" aria-label={VIEWPORT_LABELS[c.viewMode]}>
          {c.viewMode === 'single' && (
            <DiceViewport
              projectRevision={c.projectRevision}
              buildResult={c.buildResult}
              blankBuildResult={c.blankBuildResult}
              isBuilding={c.isBuilding}
              buildError={c.buildError}
              pointCut={c.activePointCut}
              analysisReport={c.analysisReport}
              previewMode={c.previewMode}
              onSetPreviewMode={c.setPreviewMode}
              showPrintPose={c.showPrintPose}
              onTogglePrintPose={c.togglePrintPose}
              selectedFaceIndex={c.selectedFaceIndex}
              selectedFaceLabel={c.selectedFaceLabel}
              onSelectFace={c.selectFace}
              orthographic={c.orthographic}
              onSetOrthographic={c.setOrthographic}
              showGuides={c.showGuides}
              onToggleGuides={c.toggleGuides}
            />
          )}
          {c.viewMode === 'platter' && (
            <SetPlatterViewport
              project={project}
              projectRevision={c.projectRevision}
              activeDieId={activeDie.id}
              geometryClient={c.geometryClient}
              previewMode={c.previewMode}
              onSetPreviewMode={c.setPreviewMode}
              showPrintPose={c.platterPrintPose}
              onTogglePrintPose={c.togglePlatterPrintPose}
              onSelectDie={c.selectDie}
              onOpenSingleDie={c.openSingleDie}
            />
          )}
          {c.viewMode === 'contact' && (
            <FaceContactSheet
              project={project}
              activeDieId={activeDie.id}
              analysisReport={c.analysisReport}
              selectedFaceIndex={c.selectedFaceIndex}
              onSelectFace={c.selectFace}
              onInspectFace3D={c.inspectFace3D}
            />
          )}
        </section>

        <aside className="sidebar-right" aria-label="Style and geometry inspector">
          <div className="inspector-tabs" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab.id} type="button" role="tab" aria-selected={c.inspectorTab === tab.id}
                className={`tab-btn${c.inspectorTab === tab.id ? ' active' : ''}`}
                onClick={() => c.setInspectorTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <PrintabilityPanel report={c.analysisReport} onJumpToFace={c.inspectFace3D} />
          <div className="inspector-body" role="tabpanel">
            {c.inspectorTab === 'set' && (
              <SetInspector
                defaults={project.defaults}
                embeddedFonts={project.assets.fonts}
                maxEngravingDepthMm={computeMaxEngravingDepthMm(project)}
                previewMode={c.previewMode}
                onSetPreviewMode={c.setPreviewMode}
                onUpdateDefaults={(patch, key) => c.commitProject(updateProjectDefaults(project, patch), key)}
                onUploadFont={(asset) => {
                  const { project: next, assetId } = addEmbeddedFontAsset(project, asset);
                  c.commitProject(updateProjectDefaults(next, { fontRef: { kind: 'embedded', assetId } }));
                }}
              />
            )}
            {c.inspectorTab === 'die' && (
              <DieInspector project={project} die={activeDie} onUpdateDie={(patch, key) => c.commitProject(updateDie(project, activeDie.id, patch), key)} />
            )}
            {c.inspectorTab === 'face' && (
              <FaceInspector
                project={project} die={activeDie} faceIndex={c.selectedFaceIndex}
                onUpdateFace={(idx, patch, key) => c.commitProject(updateFaceOverride(project, activeDie.id, idx, patch), key)}
                onClearFace={(idx) => c.commitProject(clearFaceOverride(project, activeDie.id, idx))}
                onAddSvgForFace={(idx, asset) => {
                  const { project: next, assetId } = addEmbeddedSvgAsset(project, asset);
                  c.commitProject(updateFaceOverride(next, activeDie.id, idx, { content: { kind: 'svg', assetId } }));
                }}
              />
            )}
          </div>
        </aside>
      </main>
      {c.geometryClient && (
        <ExportDialog open={c.exportOpen} project={project} activeDieId={activeDie.id} geometryClient={c.geometryClient} onClose={() => c.setExportOpen(false)} />
      )}
    </div>
  );
}
