import type opentype from 'opentype.js';
import { parseSvgPathD } from './svgPathParser';

const KAPPA = 0.5522847498307936;

function numAttr(attrs: Record<string, string>, key: string, fallback = 0): number {
  const raw = attrs[key];
  if (raw === undefined) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function ellipseCommands(cx: number, cy: number, rx: number, ry: number): opentype.PathCommand[] {
  if (rx <= 0 || ry <= 0) return [];
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return [
    { type: 'M', x: cx + rx, y: cy },
    { type: 'C', x1: cx + rx, y1: cy + ky, x2: cx + kx, y2: cy + ry, x: cx, y: cy + ry },
    { type: 'C', x1: cx - kx, y1: cy + ry, x2: cx - rx, y2: cy + ky, x: cx - rx, y: cy },
    { type: 'C', x1: cx - rx, y1: cy - ky, x2: cx - kx, y2: cy - ry, x: cx, y: cy - ry },
    { type: 'C', x1: cx + kx, y1: cy - ry, x2: cx + rx, y2: cy - ky, x: cx + rx, y: cy },
    { type: 'Z' },
  ];
}

function rectCommands(attrs: Record<string, string>): opentype.PathCommand[] {
  const x = numAttr(attrs, 'x');
  const y = numAttr(attrs, 'y');
  const w = numAttr(attrs, 'width');
  const h = numAttr(attrs, 'height');
  if (w <= 0 || h <= 0) return [];
  let rx = numAttr(attrs, 'rx', -1);
  let ry = numAttr(attrs, 'ry', -1);
  if (rx < 0 && ry < 0) {
    return [
      { type: 'M', x, y },
      { type: 'L', x: x + w, y },
      { type: 'L', x: x + w, y: y + h },
      { type: 'L', x, y: y + h },
      { type: 'Z' },
    ];
  }
  rx = Math.min(w * 0.5, rx < 0 ? ry : rx);
  ry = Math.min(h * 0.5, ry < 0 ? rx : ry);
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return [
    { type: 'M', x: x + rx, y },
    { type: 'L', x: x + w - rx, y },
    { type: 'C', x1: x + w - rx + kx, y1: y, x2: x + w, y2: y + ry - ky, x: x + w, y: y + ry },
    { type: 'L', x: x + w, y: y + h - ry },
    { type: 'C', x1: x + w, y1: y + h - ry + ky, x2: x + w - rx + kx, y2: y + h, x: x + w - rx, y: y + h },
    { type: 'L', x: x + rx, y: y + h },
    { type: 'C', x1: x + rx - kx, y1: y + h, x2: x, y2: y + h - ry + ky, x: x, y: y + h - ry },
    { type: 'L', x, y: y + ry },
    { type: 'C', x1: x, y1: y + ry - ky, x2: x + rx - kx, y2: y, x: x + rx, y: y },
    { type: 'Z' },
  ];
}

function polyPointsCommands(pointsAttr: string | undefined): opentype.PathCommand[] {
  if (!pointsAttr) return [];
  const matches = pointsAttr.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g);
  if (!matches || matches.length < 6) return [];
  const out: opentype.PathCommand[] = [];
  for (let i = 0; i + 1 < matches.length; i += 2) {
    out.push({ type: i === 0 ? 'M' : 'L', x: Number(matches[i]!), y: Number(matches[i + 1]!) });
  }
  out.push({ type: 'Z' });
  return out;
}

/** Converts an SVG shape element (`path`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`) into `PathCommand[]`. */
export function svgShapeToCommands(tag: string, attrs: Record<string, string>): opentype.PathCommand[] {
  if (tag === 'path') return attrs['d'] ? parseSvgPathD(attrs['d']) : [];
  if (tag === 'rect') return rectCommands(attrs);
  if (tag === 'circle') {
    const r = numAttr(attrs, 'r');
    return ellipseCommands(numAttr(attrs, 'cx'), numAttr(attrs, 'cy'), r, r);
  }
  if (tag === 'ellipse') {
    return ellipseCommands(numAttr(attrs, 'cx'), numAttr(attrs, 'cy'), numAttr(attrs, 'rx'), numAttr(attrs, 'ry'));
  }
  if (tag === 'polygon' || tag === 'polyline') return polyPointsCommands(attrs['points']);
  return [];
}
