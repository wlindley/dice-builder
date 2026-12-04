import type { CSSProperties } from 'react';
import type { FaceCardSvgData } from './faceSheetSvg';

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

function issuePillStyle(hasError: boolean): CSSProperties {
  return {
    fontSize: 10,
    fontWeight: 700,
    lineHeight: 1.3,
    padding: '1px 5px',
    borderRadius: 999,
    border: hasError ? '1px solid rgba(220, 38, 38, 0.55)' : '1px solid rgba(245, 158, 11, 0.55)',
    background: hasError ? 'rgba(220, 38, 38, 0.2)' : 'rgba(245, 158, 11, 0.2)',
    color: hasError ? '#fca5a5' : '#fcd34d',
  };
}

function formatIssueBadge(errorCount: number, warningCount: number): string {
  const parts: string[] = [];
  if (errorCount > 0) parts.push(`${errorCount}E`);
  if (warningCount > 0) parts.push(`${warningCount}W`);
  return parts.join(' ');
}

/** Single 2D SVG face card displaying face guides, safe-margin overlay, artwork, and issue pill. */
export function FaceSheetCard({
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
  const hasIssues = card.errorCount > 0 || card.warningCount > 0;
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
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          fontSize: 12,
          fontWeight: 600,
          gap: 6,
        }}
      >
        <span>{card.displayLabel || `#${card.faceIndex + 1}`}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {hasIssues && (
            <span
              style={issuePillStyle(card.errorCount > 0)}
              title={`${card.errorCount} error(s), ${card.warningCount} warning(s)`}
            >
              {formatIssueBadge(card.errorCount, card.warningCount)}
            </span>
          )}
          {card.hasOverride && (
            <span style={{ color: 'var(--accent)', fontWeight: 700 }} title="Face has custom override">
              *
            </span>
          )}
        </span>
      </div>
      <svg
        viewBox={card.viewBox}
        style={{
          width: '100%',
          aspectRatio: '1 / 1',
          display: 'block',
          background: '#0f172a',
          borderRadius: 6,
        }}
        aria-hidden="true"
      >
        <path
          d={card.boundaryPathD}
          fill="rgba(0, 102, 255, 0.10)"
          stroke="#0066ff"
          strokeWidth={sw}
          strokeLinejoin="round"
        />
        {card.safeMarginPathD && (
          <path
            d={card.safeMarginPathD}
            fill="none"
            stroke={card.hasMarginIssue ? '#dc2626' : '#16a34a'}
            strokeOpacity={0.95}
            strokeWidth={sw * 0.85}
            strokeDasharray={`${sw * 2.4} ${sw * 1.8}`}
            strokeLinejoin="round"
          />
        )}
        <circle
          cx={0}
          cy={0}
          r={card.inscribedRadiusMm}
          fill="none"
          stroke="#ea580c"
          strokeOpacity={0.9}
          strokeWidth={sw * 0.85}
          strokeDasharray={`${sw * 2.8} ${sw * 2.2}`}
        />
        <g stroke="#0f766e" strokeOpacity={0.9} strokeWidth={sw * 0.7}>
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
