import { useEffect, useState } from 'react';
import { type DieAnalysisReport, analyzeDiePrintability } from '../analysis';
import type { DiceProject } from '../project';
import { loadPreviewFontsForDie } from './views/previewFontLoader';

const ANALYSIS_DEBOUNCE_MS = 150;

/** Debounced live printability and mold-safety analyzer hook for the active die. */
export function useDieAnalysis(
  project: DiceProject,
  activeDieId: string,
): DieAnalysisReport | null {
  const [report, setReport] = useState<DieAnalysisReport | null>(null);

  useEffect(() => {
    if (!activeDieId || !project.dice.some((d) => d.id === activeDieId)) {
      setReport(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void loadPreviewFontsForDie(project, activeDieId)
        .then((resolveFont) => {
          if (cancelled) return;
          const next = analyzeDiePrintability(project, activeDieId, resolveFont);
          if (!cancelled) setReport(next);
        })
        .catch(() => {
          if (!cancelled) setReport(null);
        });
    }, ANALYSIS_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [project, activeDieId]);

  return report;
}
