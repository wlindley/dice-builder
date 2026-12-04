import { useState } from 'react';
import type { DieAnalysisReport, PrintabilityIssue } from '../../analysis';

export interface PrintabilityPanelProps {
  readonly report: DieAnalysisReport | null;
  readonly onJumpToFace: (faceIndex: number) => void;
}

function summarizeReport(report: DieAnalysisReport | null): {
  readonly text: string;
  readonly tone: 'muted' | 'ok' | 'warn' | 'error';
} {
  if (!report) return { text: 'Mold Safety: Analyzing…', tone: 'muted' };
  if (report.errorCount === 0 && report.warningCount === 0) {
    return { text: 'Mold Safety: All Clear ✓', tone: 'ok' };
  }
  const tone = report.errorCount > 0 ? 'error' : 'warn';
  return { text: `${report.errorCount} errors · ${report.warningCount} warnings`, tone };
}

function IssueRow({
  issue,
  onJumpToFace,
}: {
  readonly issue: PrintabilityIssue;
  readonly onJumpToFace: (faceIndex: number) => void;
}) {
  const cls = issue.severity === 'error' ? 'issue-item issue-error' : 'issue-item issue-warn';
  return (
    <li className={cls}>
      <span className="issue-dot" aria-hidden="true" />
      <div className="issue-body">
        <span className="issue-code">{issue.code}</span>
        <span>{issue.message}</span>
      </div>
      {issue.faceIndex !== undefined && (
        <button
          type="button"
          className="btn btn-xs"
          title={`Snap 3D view to Face #${issue.faceIndex + 1}`}
          onClick={() => onJumpToFace(issue.faceIndex!)}
        >
          Face #{issue.faceIndex + 1} →
        </button>
      )}
    </li>
  );
}

export function PrintabilityPanel({ report, onJumpToFace }: PrintabilityPanelProps) {
  const [collapsed, setCollapsed] = useState(false);
  const summary = summarizeReport(report);
  const issues = report?.issues ?? [];

  return (
    <section className="printability-panel" aria-label="Mold safety and printability">
      <button
        type="button"
        className={`printability-toggle tone-${summary.tone}`}
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((v) => !v)}
      >
        <span>{summary.text}</span>
        <span aria-hidden="true">{collapsed ? '▸' : '▾'}</span>
      </button>
      {!collapsed && report && (
        issues.length === 0 ? (
          <p className="printability-clear-note">All faces and walls meet printability thresholds.</p>
        ) : (
          <ul className="issue-list">
            {issues.map((issue, idx) => (
              <IssueRow
                key={`${issue.code}-${issue.faceIndex ?? 'die'}-${idx}`}
                issue={issue}
                onJumpToFace={onJumpToFace}
              />
            ))}
          </ul>
        )
      )}
    </section>
  );
}
