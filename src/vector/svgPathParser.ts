import type opentype from 'opentype.js';
import { arcToCubics } from './svgArc';

class PathScanner {
  private index = 0;
  private readonly src: string;

  public constructor(d: string) {
    this.src = d;
  }

  public skipDelimiters(): void {
    while (this.index < this.src.length) {
      const ch = this.src[this.index]!;
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ',') this.index++;
      else break;
    }
  }

  public get hasMore(): boolean {
    this.skipDelimiters();
    return this.index < this.src.length;
  }

  public peekCommand(): string | null {
    this.skipDelimiters();
    if (this.index >= this.src.length) return null;
    return /[a-zA-Z]/.test(this.src[this.index]!) ? this.src[this.index]! : null;
  }

  public consumeChar(): string {
    return this.src[this.index++]!;
  }

  public readFlag(): number {
    this.skipDelimiters();
    const ch = this.src[this.index];
    if (ch !== '0' && ch !== '1') throw new Error(`Invalid SVG arc flag at offset ${this.index}`);
    this.index++;
    return ch === '1' ? 1 : 0;
  }

  public readNumber(): number {
    this.skipDelimiters();
    const match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(this.src.slice(this.index));
    if (!match) throw new Error(`Expected number in SVG path at offset ${this.index}`);
    this.index += match[0].length;
    return Number(match[0]);
  }
}

interface CursorState {
  cx: number; cy: number; sx: number; sy: number; ctrlX: number; ctrlY: number; prevCmd: string;
}

function setCursor(st: CursorState, x: number, y: number, ctrlX = x, ctrlY = y): void {
  st.cx = x; st.cy = y; st.ctrlX = ctrlX; st.ctrlY = ctrlY;
}

function stepCurve(
  upper: string, ox: number, oy: number, s: PathScanner, st: CursorState, out: opentype.PathCommand[],
): void {
  if (upper === 'C' || upper === 'S') {
    const smooth = upper === 'S';
    const hasCubic = 'CcSs'.includes(st.prevCmd) && st.prevCmd !== '';
    const x1 = smooth ? (hasCubic ? 2 * st.cx - st.ctrlX : st.cx) : ox + s.readNumber();
    const y1 = smooth ? (hasCubic ? 2 * st.cy - st.ctrlY : st.cy) : oy + s.readNumber();
    const x2 = ox + s.readNumber(), y2 = oy + s.readNumber();
    const x = ox + s.readNumber(), y = oy + s.readNumber();
    out.push({ type: 'C', x1, y1, x2, y2, x, y });
    setCursor(st, x, y, x2, y2);
  } else {
    const smooth = upper === 'T';
    const hasQuad = 'QqTt'.includes(st.prevCmd) && st.prevCmd !== '';
    const x1 = smooth ? (hasQuad ? 2 * st.cx - st.ctrlX : st.cx) : ox + s.readNumber();
    const y1 = smooth ? (hasQuad ? 2 * st.cy - st.ctrlY : st.cy) : oy + s.readNumber();
    const x = ox + s.readNumber(), y = oy + s.readNumber();
    out.push({ type: 'Q', x1, y1, x, y });
    setCursor(st, x, y, x1, y1);
  }
}

function stepCommand(cmd: string, s: PathScanner, st: CursorState, out: opentype.PathCommand[]): void {
  const rel = cmd >= 'a' && cmd <= 'z';
  const upper = cmd.toUpperCase();
  const ox = rel ? st.cx : 0, oy = rel ? st.cy : 0;

  if (upper === 'Z') {
    out.push({ type: 'Z' });
    setCursor(st, st.sx, st.sy);
  } else if (upper === 'M' || upper === 'L') {
    const x = ox + s.readNumber(), y = oy + s.readNumber();
    out.push({ type: upper, x, y });
    if (upper === 'M') { st.sx = x; st.sy = y; }
    setCursor(st, x, y);
  } else if (upper === 'H' || upper === 'V') {
    const x = upper === 'H' ? ox + s.readNumber() : st.cx;
    const y = upper === 'V' ? oy + s.readNumber() : st.cy;
    out.push({ type: 'L', x, y });
    setCursor(st, x, y);
  } else if (upper === 'C' || upper === 'S' || upper === 'Q' || upper === 'T') {
    stepCurve(upper, ox, oy, s, st, out);
  } else if (upper === 'A') {
    const rx = s.readNumber(), ry = s.readNumber(), rot = s.readNumber();
    const f1 = s.readFlag(), f2 = s.readFlag();
    const x = ox + s.readNumber(), y = oy + s.readNumber();
    out.push(...arcToCubics(st.cx, st.cy, rx, ry, rot, f1, f2, x, y));
    setCursor(st, x, y);
  } else {
    throw new Error(`Unsupported SVG path command '${cmd}'`);
  }
  st.prevCmd = cmd;
}

/** Parses an SVG path `d` attribute string into `opentype.PathCommand[]` in SVG Y-down space. */
export function parseSvgPathD(d: string): opentype.PathCommand[] {
  const scanner = new PathScanner(d);
  const out: opentype.PathCommand[] = [];
  const state: CursorState = { cx: 0, cy: 0, sx: 0, sy: 0, ctrlX: 0, ctrlY: 0, prevCmd: '' };
  let activeCmd = '';
  while (scanner.hasMore) {
    const letter = scanner.peekCommand();
    if (letter !== null) {
      activeCmd = scanner.consumeChar();
      stepCommand(activeCmd, scanner, state, out);
      if (activeCmd === 'M') activeCmd = 'L';
      else if (activeCmd === 'm') activeCmd = 'l';
      else if (activeCmd === 'Z' || activeCmd === 'z') activeCmd = '';
    } else if (activeCmd) {
      stepCommand(activeCmd, scanner, state, out);
    } else {
      throw new Error(`Unexpected token in SVG path '${d.slice(0, 32)}'`);
    }
  }
  return out;
}
