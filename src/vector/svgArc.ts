import type opentype from 'opentype.js';

interface ArcParams {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  cosP: number;
  sinP: number;
  theta1: number;
  dTheta: number;
}

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  const len = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  if (len === 0) return 0;
  const cos = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / len));
  return (ux * vy - uy * vx < 0 ? -1 : 1) * Math.acos(cos);
}

function mapArcPt(f: ArcParams, px: number, py: number): { x: number; y: number } {
  return {
    x: f.cx + f.cosP * f.rx * px - f.sinP * f.ry * py,
    y: f.cy + f.sinP * f.rx * px + f.cosP * f.ry * py,
  };
}

function buildArcParams(
  x1: number, y1: number, rxIn: number, ryIn: number,
  phiDeg: number, largeArc: number, sweep: number, x2: number, y2: number,
): ArcParams {
  let rx = Math.abs(rxIn);
  let ry = Math.abs(ryIn);
  const phi = (phiDeg * Math.PI) / 180;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const x1p = cosP * (x1 - x2) * 0.5 + sinP * (y1 - y2) * 0.5;
  const y1p = -sinP * (x1 - x2) * 0.5 + cosP * (y1 - y2) * 0.5;
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  const num = Math.max(0, rx * rx * ry * ry - den);
  const coef = den === 0 ? 0 : (largeArc === sweep ? -1 : 1) * Math.sqrt(num / den);
  const cxp = coef * ((rx * y1p) / ry);
  const cyp = coef * (-(ry * x1p) / rx);
  const ux = (x1p - cxp) / rx;
  const uy = (y1p - cyp) / ry;
  const vx = (-x1p - cxp) / rx;
  const vy = (-y1p - cyp) / ry;
  let dTheta = vectorAngle(ux, uy, vx, vy);
  if (sweep === 0 && dTheta > 0) dTheta -= 2 * Math.PI;
  if (sweep === 1 && dTheta < 0) dTheta += 2 * Math.PI;
  return {
    cx: cosP * cxp - sinP * cyp + (x1 + x2) * 0.5,
    cy: sinP * cxp + cosP * cyp + (y1 + y2) * 0.5,
    rx, ry, cosP, sinP, theta1: vectorAngle(1, 0, ux, uy), dTheta,
  };
}

/** Converts an SVG elliptical arc command (`A/a`) into cubic Bezier `PathCommand` segments. */
export function arcToCubics(
  x1: number, y1: number, rxIn: number, ryIn: number,
  phiDeg: number, largeArc: number, sweep: number, x2: number, y2: number,
): opentype.PathCommand[] {
  if (x1 === x2 && y1 === y2) return [];
  if (rxIn === 0 || ryIn === 0) return [{ type: 'L', x: x2, y: y2 }];
  const f = buildArcParams(x1, y1, rxIn, ryIn, phiDeg, largeArc, sweep, x2, y2);
  const segs = Math.max(1, Math.ceil(Math.abs(f.dTheta) / (Math.PI * 0.5)));
  const delta = f.dTheta / segs;
  const alpha = (4 / 3) * Math.tan(delta * 0.25);
  const out: opentype.PathCommand[] = [];
  for (let i = 0; i < segs; i++) {
    const t1 = f.theta1 + i * delta;
    const t2 = t1 + delta;
    const p1 = mapArcPt(f, Math.cos(t1) - alpha * Math.sin(t1), Math.sin(t1) + alpha * Math.cos(t1));
    const p2 = mapArcPt(f, Math.cos(t2) + alpha * Math.sin(t2), Math.sin(t2) - alpha * Math.cos(t2));
    const end = i === segs - 1 ? { x: x2, y: y2 } : mapArcPt(f, Math.cos(t2), Math.sin(t2));
    out.push({ type: 'C', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x: end.x, y: end.y });
  }
  return out;
}
