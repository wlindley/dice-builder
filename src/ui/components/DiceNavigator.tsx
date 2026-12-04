import { useState } from 'react';
import type { DieAnalysisReport, PrintabilityIssue } from '../../analysis';
import { type DiceProject, resolveDieConfig } from '../../project';
import { type ShapeId, defaultShapeRegistry } from '../../shapes';
import { getDieFaceDescriptors, stepOrderedFaceIndex } from '../faceSummary';

export interface DiceNavigatorProps {
  readonly project: DiceProject;
  readonly activeDieId: string;
  readonly selectedFaceIndex: number | null;
  readonly analysisReport?: DieAnalysisReport | null;
  readonly onSelectDie: (dieId: string) => void;
  readonly onAddDie: (shapeId: ShapeId) => void;
  readonly onRemoveDie: (dieId: string) => void;
  readonly onSelectFace: (faceIndex: number | null) => void;
}

function buildFaceIssueMap(
  report: DieAnalysisReport | null | undefined,
  activeDieId: string,
): ReadonlyMap<number, readonly PrintabilityIssue[]> {
  if (!report || report.dieId !== activeDieId) return new Map();
  return new Map(report.faces.map((f) => [f.faceIndex, f.issues]));
}

export function DiceNavigator(props: DiceNavigatorProps) {
  const {
    project,
    activeDieId,
    selectedFaceIndex,
    analysisReport,
    onSelectDie,
    onAddDie,
    onRemoveDie,
    onSelectFace,
  } = props;
  const shapes = defaultShapeRegistry.all;
  const [newShapeId, setNewShapeId] = useState<ShapeId>(shapes[0]?.id ?? 'd20-icosa');
  const faces = getDieFaceDescriptors(project, activeDieId);
  const orderedFaceIndices = faces.map((f) => f.faceIndex);
  const faceIssues = buildFaceIssueMap(analysisReport, activeDieId);
  const canRemove = project.dice.length > 1;

  return (
    <aside className="sidebar-left" aria-label="Dice and face navigator">
      <section>
        <h2 className="section-head">Dice in Set ({project.dice.length})</h2>
        <div className="die-list">
          {project.dice.map((die) => {
            const resolved = resolveDieConfig(project, die.id);
            const active = die.id === activeDieId;
            return (
              <div className="die-row" key={die.id}>
                <button
                  type="button"
                  className={`die-item${active ? ' active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onSelectDie(die.id)}
                >
                  <span>{die.label || die.id}</span>
                  <span className="die-meta">{resolved.effectiveSizeMm.toFixed(1)} mm</span>
                </button>
                <button
                  type="button"
                  className="btn btn-xs"
                  disabled={!canRemove}
                  aria-label={`Remove ${die.label || die.id}`}
                  title={canRemove ? 'Remove die' : 'At least one die is required'}
                  onClick={() => onRemoveDie(die.id)}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>

        <div className="add-die-row">
          <select aria-label="Shape to add" className="select" value={newShapeId} onChange={(e) => setNewShapeId(e.target.value)}>
            {shapes.map((shape) => (
              <option key={shape.id} value={shape.id}>{shape.displayName}</option>
            ))}
          </select>
          <button type="button" className="btn" onClick={() => onAddDie(newShapeId)}>+ Add Die</button>
        </div>
      </section>

      <hr className="divider" />

      <section>
        <h2 className="section-head">Faces (1..{faces.length})</h2>
        <div className="face-nav-actions">
          <button type="button" className="btn btn-xs" disabled={faces.length === 0} onClick={() => onSelectFace(stepOrderedFaceIndex(selectedFaceIndex, orderedFaceIndices, -1))}>← Prev</button>
          <button type="button" className="btn btn-xs" disabled={faces.length === 0} onClick={() => onSelectFace(stepOrderedFaceIndex(selectedFaceIndex, orderedFaceIndices, 1))}>Next →</button>
          <button type="button" className="btn btn-xs" disabled={selectedFaceIndex === null} onClick={() => onSelectFace(null)}>Free Orbit</button>
        </div>

        <div className="face-grid">
          {faces.map((face) => {
            const active = selectedFaceIndex === face.faceIndex;
            const issues = faceIssues.get(face.faceIndex) ?? [];
            const hasError = issues.some((i) => i.severity === 'error');
            const hasWarn = !hasError && issues.length > 0;
            const statusClass = hasError ? ' face-chip-error' : hasWarn ? ' face-chip-warn' : '';
            const issueHint = issues.length > 0 ? ` · ${issues.length} ${issues.length === 1 ? 'issue' : 'issues'}` : '';
            return (
              <button
                key={face.faceIndex}
                type="button"
                className={`face-chip${active ? ' active' : ''}${statusClass}`}
                aria-pressed={active}
                title={`Face ${face.faceIndex + 1}: ${face.displayLabel}${face.hasOverride ? ' (overridden)' : ''}${issueHint}`}
                onClick={() => onSelectFace(face.faceIndex)}
              >
                {face.displayLabel}
                {face.hasOverride ? '*' : ''}
                {issues.length > 0 && <span className="face-chip-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
