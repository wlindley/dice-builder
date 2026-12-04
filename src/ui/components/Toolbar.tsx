import { useEffect, useState } from 'react';

export type NewTemplateKind = 'set' | 'extended' | 'd20' | 'd6';
export type WorkspaceViewMode = 'single' | 'platter' | 'contact';

const VIEW_MODES: ReadonlyArray<{ readonly id: WorkspaceViewMode; readonly label: string }> = [
  { id: 'single', label: 'Single Die' },
  { id: 'platter', label: 'Set Platter' },
  { id: 'contact', label: 'Contact Sheet' },
];

export interface ToolbarProps {
  readonly projectName: string;
  readonly isDirty: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly viewMode: WorkspaceViewMode;
  readonly onChangeViewMode: (mode: WorkspaceViewMode) => void;
  readonly onRenameProject: (name: string) => void;
  readonly onNewProject: (kind: NewTemplateKind) => void;
  readonly onOpenProject: () => void;
  readonly onSaveProject: (saveAs: boolean) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onOpenExport: () => void;
}

export function Toolbar(props: ToolbarProps) {
  const {
    projectName, isDirty, canUndo, canRedo, viewMode, onChangeViewMode,
    onRenameProject, onNewProject, onOpenProject, onSaveProject, onUndo, onRedo, onOpenExport,
  } = props;
  const [draftName, setDraftName] = useState(projectName);

  useEffect(() => {
    setDraftName(projectName);
  }, [projectName]);

  const handleNameChange = (value: string) => {
    setDraftName(value);
    const trimmed = value.trim();
    if (trimmed.length > 0) onRenameProject(trimmed);
  };

  const handleNameBlur = () => {
    if (draftName.trim().length === 0) setDraftName(projectName);
  };

  return (
    <header className="toolbar">
      <div className="toolbar-title-wrap">
        <input
          aria-label="Project name"
          className="toolbar-title"
          type="text"
          value={draftName}
          onChange={(e) => handleNameChange(e.target.value)}
          onBlur={handleNameBlur}
        />
        {isDirty && (
          <span className="dirty-dot" title="Unsaved changes" aria-label="Unsaved changes">
            •
          </span>
        )}
      </div>

      <span className="toolbar-sep" aria-hidden="true" />

      <select
        aria-label="New project"
        className="select"
        style={{ width: 'auto' }}
        value=""
        onChange={(e) => {
          const val = e.target.value as NewTemplateKind | '';
          if (val) onNewProject(val);
        }}
      >
        <option value="">New…</option>
        <option value="set">7-Piece Set</option>
        <option value="extended">Extended Master Set (10)</option>
        <option value="d20">Single d20</option>
        <option value="d6">Single d6</option>
      </select>

      <button type="button" className="btn" onClick={onOpenProject}>Open</button>
      <button type="button" className="btn" onClick={() => onSaveProject(false)}>Save</button>
      <button type="button" className="btn" onClick={() => onSaveProject(true)}>Save As</button>

      <span className="toolbar-sep" aria-hidden="true" />

      <button type="button" className="btn" disabled={!canUndo} onClick={onUndo} title="Undo (Ctrl/Cmd+Z)">
        Undo
      </button>
      <button type="button" className="btn" disabled={!canRedo} onClick={onRedo} title="Redo (Ctrl/Cmd+Shift+Z)">
        Redo
      </button>

      <span className="toolbar-sep" aria-hidden="true" />

      <div className="segmented" role="group" aria-label="View mode">
        {VIEW_MODES.map((mode) => {
          const active = viewMode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              className={`segmented-btn${active ? ' active' : ''}`}
              aria-pressed={active}
              onClick={() => onChangeViewMode(mode.id)}
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      <div className="toolbar-spacer" />

      <button type="button" className="btn btn-primary" onClick={onOpenExport}>
        Export 3D…
      </button>
    </header>
  );
}
