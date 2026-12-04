import {
  clearFaceOverride,
  updateDie,
  updateFaceOverride,
  updateProjectDefaults,
} from '../project';
import { DiceNavigator } from './components/DiceNavigator';
import { DieInspector } from './components/DieInspector';
import { ExportDialog } from './components/ExportDialog';
import { FaceInspector } from './components/FaceInspector';
import { SetInspector } from './components/SetInspector';
import { Toolbar } from './components/Toolbar';
import { type InspectorTab, useProjectController } from './useProjectController';
import { DiceViewport } from './viewport';

const TABS: ReadonlyArray<{ readonly id: InspectorTab; readonly label: string }> = [
  { id: 'set', label: 'Set' },
  { id: 'die', label: 'Die' },
  { id: 'face', label: 'Face' },
];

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
        onRenameProject={(name) =>
          c.commitProject({ ...project, metadata: { ...project.metadata, name } }, 'project-name')
        }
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
          <button type="button" className="btn btn-xs" onClick={c.clearAppError}>
            Dismiss
          </button>
        </div>
      )}

      <main className="workspace">
        <DiceNavigator
          project={project}
          activeDieId={activeDie.id}
          selectedFaceIndex={c.selectedFaceIndex}
          onSelectDie={c.selectDie}
          onAddDie={c.addDie}
          onRemoveDie={c.removeDie}
          onSelectFace={c.selectFace}
        />

        <section className="viewport-stage" aria-label="3D Die Viewport">
          <DiceViewport
            buildResult={c.buildResult}
            isBuilding={c.isBuilding}
            buildError={c.buildError}
            pointCut={c.activePointCut}
            selectedFaceIndex={c.selectedFaceIndex}
            selectedFaceLabel={c.selectedFaceLabel}
            onSelectFace={c.selectFace}
            orthographic={c.orthographic}
            onSetOrthographic={c.setOrthographic}
            showGuides={c.showGuides}
            onToggleGuides={c.toggleGuides}
          />
        </section>

        <aside className="sidebar-right" aria-label="Style and geometry inspector">
          <div className="inspector-tabs" role="tablist">
            {TABS.map((tab) => {
              const active = c.inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`tab-btn${active ? ' active' : ''}`}
                  onClick={() => c.setInspectorTab(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="inspector-body" role="tabpanel">
            {c.inspectorTab === 'set' && (
              <SetInspector
                defaults={project.defaults}
                onUpdateDefaults={(patch, coalesceKey) =>
                  c.commitProject(updateProjectDefaults(project, patch), coalesceKey)
                }
              />
            )}
            {c.inspectorTab === 'die' && (
              <DieInspector
                project={project}
                die={activeDie}
                onUpdateDie={(patch, coalesceKey) =>
                  c.commitProject(updateDie(project, activeDie.id, patch), coalesceKey)
                }
              />
            )}
            {c.inspectorTab === 'face' && (
              <FaceInspector
                project={project}
                die={activeDie}
                faceIndex={c.selectedFaceIndex}
                onUpdateFace={(faceIdx, patch, coalesceKey) =>
                  c.commitProject(updateFaceOverride(project, activeDie.id, faceIdx, patch), coalesceKey)
                }
                onClearFace={(faceIdx) =>
                  c.commitProject(clearFaceOverride(project, activeDie.id, faceIdx))
                }
              />
            )}
          </div>
        </aside>
      </main>

      {c.geometryClient && (
        <ExportDialog
          open={c.exportOpen}
          project={project}
          activeDieId={activeDie.id}
          geometryClient={c.geometryClient}
          onClose={() => c.setExportOpen(false)}
        />
      )}
    </div>
  );
}
