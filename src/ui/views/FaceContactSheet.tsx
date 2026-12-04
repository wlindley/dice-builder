import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import type { DieAnalysisReport } from '../../analysis';
import type { FontResolver } from '../../geometry';
import type { DiceProject } from '../../project';
import { defaultShapeRegistry } from '../../shapes';
import { FaceSheetCard } from './FaceSheetCard';
import { buildFaceSheetCards } from './faceSheetSvg';
import { loadPreviewFontsForDie } from './previewFontLoader';

export interface FaceContactSheetProps {
  readonly project: DiceProject;
  readonly activeDieId: string;
  readonly analysisReport?: DieAnalysisReport | null;
  readonly selectedFaceIndex: number | null;
  readonly onSelectFace: (faceIndex: number) => void;
  readonly onInspectFace3D: (faceIndex: number) => void;
}

const SHEET_STYLE: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  height: '100%',
  overflowY: 'auto',
  padding: 14,
  gap: 12,
};

const HEADER_STYLE: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  flexWrap: 'wrap',
};

/** Interactive 2D SVG contact sheet displaying every face of the active die in numeric order. */
export function FaceContactSheet(props: FaceContactSheetProps) {
  const {
    project,
    activeDieId,
    analysisReport,
    selectedFaceIndex,
    onSelectFace,
    onInspectFace3D,
  } = props;
  const [fontResolver, setFontResolver] = useState<FontResolver | null>(null);
  const [fontError, setFontError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFontError(null);
    loadPreviewFontsForDie(project, activeDieId)
      .then((resolver) => {
        if (!cancelled) setFontResolver(() => resolver);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFontError(err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [project, activeDieId]);

  const activeDie = project.dice.find((d) => d.id === activeDieId);
  const cards = useMemo(
    () =>
      buildFaceSheetCards(
        project,
        activeDieId,
        fontResolver,
        defaultShapeRegistry,
        analysisReport,
      ),
    [project, activeDieId, fontResolver, analysisReport],
  );

  return (
    <div className="contact-sheet" style={SHEET_STYLE}>
      <div style={HEADER_STYLE}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>
          {activeDie ? `${activeDie.label} · ${cards.length} faces` : 'No active die'}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
          {fontError
            ? `Font warning: ${fontError}`
            : 'Click to select · Double-click to inspect in 3D'}
        </div>
      </div>
      <div className="contact-sheet-grid">
        {cards.map((card) => (
          <FaceSheetCard
            key={card.faceIndex}
            card={card}
            selected={selectedFaceIndex === card.faceIndex}
            onSelect={() => onSelectFace(card.faceIndex)}
            onInspect3D={() => onInspectFace3D(card.faceIndex)}
          />
        ))}
      </div>
    </div>
  );
}
