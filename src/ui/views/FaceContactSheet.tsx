import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import type { FontResolver } from '../../geometry';
import type { DiceProject } from '../../project';
import { type FaceCardSvgData, buildFaceSheetCards } from './faceSheetSvg';
import { loadPreviewFontsForDie } from './previewFontLoader';

export interface FaceContactSheetProps {
  readonly project: DiceProject;
  readonly activeDieId: string;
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

function cardStyle(selected: boolean): CSSProperties {
  return {
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    border: selected ? '1px solid var(--accent)' : '1px solid var(--border)',
    background: selected
      ? 'color-mix(in srgb, var(--accent) 16%, var(--bg-elevated))'
      : 'var(--bg-elevated)',
    color: 'var(--text)',
    cursor: 'pointer',
    textAlign: 'left',
  };
}

function FaceCard({
  card,
  selected,
  onSelect,
  onInspect3D,
}: {
  readonly card: FaceCardSvgData;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly onInspect3D: () => void;
}) {
  const sw = card.strokeScale;
  return (
    <button
      type="button"
      className={`contact-sheet-card${selected ? ' active' : ''}`}
      aria-pressed={selected}
      style={cardStyle(selected)}
      onClick={onSelect}
      onDoubleClick={onInspect3D}
      title="Click to select face · Double-click to inspect in 3D"
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', fontSize: 12, fontWeight: 600 }}>
        <span>{card.displayLabel || `#${card.faceIndex + 1}`}</span>
        {card.hasOverride && (
          <span style={{ color: 'var(--accent)', fontWeight: 700 }} title="Face has custom override">
            *
          </span>
        )}
      </div>
      <svg
        viewBox={card.viewBox}
        style={{ width: '100%', aspectRatio: '1 / 1', display: 'block', background: '#0f172a', borderRadius: 6 }}
        aria-hidden="true"
      >
        <path
          d={card.boundaryPathD}
          fill="rgba(56, 189, 248, 0.09)"
          stroke="#38bdf8"
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        <circle
          cx={0}
          cy={0}
          r={card.inscribedRadiusMm}
          fill="none"
          stroke="#fbbf24"
          strokeOpacity={0.78}
          strokeWidth={sw * 0.85}
          strokeDasharray={`${sw * 2.8} ${sw * 2.2}`}
        />
        <g stroke="#94a3b8" strokeOpacity={0.68} strokeWidth={sw * 0.7}>
          <line x1={-card.crosshairArmMm} y1={0} x2={card.crosshairArmMm} y2={0} />
          <line x1={0} y1={-card.crosshairArmMm} x2={0} y2={card.crosshairArmMm} />
        </g>
        <g fill="#f1f5f9" fillRule="evenodd">
          {card.slotLayers.map((layer) => (
            <path
              key={layer.slotIndex}
              d={layer.pathD}
              transform={layer.transform || undefined}
            />
          ))}
        </g>
      </svg>
    </button>
  );
}

/** Interactive 2D SVG contact sheet displaying every face of the active die in numeric order. */
export function FaceContactSheet(props: FaceContactSheetProps) {
  const { project, activeDieId, selectedFaceIndex, onSelectFace, onInspectFace3D } = props;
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
    () => buildFaceSheetCards(project, activeDieId, fontResolver),
    [project, activeDieId, fontResolver],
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
          <FaceCard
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
