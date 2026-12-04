import type opentype from 'opentype.js';

/** 2D affine matrix `[a, b, c, d, e, f]` mapping `(x, y) -> (a*x + c*y + e, b*x + d*y + f)`. */
export type AffineMatrix2D = readonly [number, number, number, number, number, number];

export const IDENTITY_MATRIX: AffineMatrix2D = [1, 0, 0, 1, 0, 0];

export function multiplyMatrix(m1: AffineMatrix2D, m2: AffineMatrix2D): AffineMatrix2D {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyPoint(m: AffineMatrix2D, x: number, y: number): { x: number; y: number } {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

function parseRotate(args: readonly number[]): AffineMatrix2D {
  const rad = ((args[0] ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rot: AffineMatrix2D = [cos, sin, -sin, cos, 0, 0];
  if (args.length < 3) {
    return rot;
  }
  const cx = args[1] ?? 0;
  const cy = args[2] ?? 0;
  return multiplyMatrix(
    multiplyMatrix([1, 0, 0, 1, cx, cy], rot),
    [1, 0, 0, 1, -cx, -cy],
  );
}

function transformOpToMatrix(name: string, args: readonly number[]): AffineMatrix2D {
  switch (name) {
    case 'matrix':
      return args.length >= 6
        ? [args[0]!, args[1]!, args[2]!, args[3]!, args[4]!, args[5]!]
        : IDENTITY_MATRIX;
    case 'translate':
      return [1, 0, 0, 1, args[0] ?? 0, args[1] ?? 0];
    case 'scale': {
      const sx = args[0] ?? 1;
      return [sx, 0, 0, args[1] ?? sx, 0, 0];
    }
    case 'rotate':
      return parseRotate(args);
    case 'skewx':
      return [1, 0, Math.tan(((args[0] ?? 0) * Math.PI) / 180), 1, 0, 0];
    case 'skewy':
      return [1, Math.tan(((args[0] ?? 0) * Math.PI) / 180), 0, 1, 0, 0];
    default:
      return IDENTITY_MATRIX;
  }
}

/** Parses an SVG `transform` attribute string into a single combined 2D affine matrix. */
export function parseSvgTransform(attr: string | undefined): AffineMatrix2D {
  if (!attr) {
    return IDENTITY_MATRIX;
  }
  let current = IDENTITY_MATRIX;
  const regex = /([a-zA-Z]+)\s*\(([^)]*)\)/g;
  let match = regex.exec(attr);
  while (match !== null) {
    const fn = match[1]!.toLowerCase();
    const nums = match[2]!
      .trim()
      .split(/[\s,]+/)
      .filter((s) => s.length > 0)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    current = multiplyMatrix(current, transformOpToMatrix(fn, nums));
    match = regex.exec(attr);
  }
  return current;
}

/** Transforms every point and Bezier control point of a command list by `m`. */
export function transformCommands(
  commands: readonly opentype.PathCommand[],
  m: AffineMatrix2D,
): opentype.PathCommand[] {
  return commands.map((cmd) => {
    if (cmd.type === 'M' || cmd.type === 'L') {
      const p = applyPoint(m, cmd.x, cmd.y);
      return { type: cmd.type, x: p.x, y: p.y };
    }
    if (cmd.type === 'Q') {
      const p1 = applyPoint(m, cmd.x1, cmd.y1);
      const p = applyPoint(m, cmd.x, cmd.y);
      return { type: 'Q', x1: p1.x, y1: p1.y, x: p.x, y: p.y };
    }
    if (cmd.type === 'C') {
      const p1 = applyPoint(m, cmd.x1, cmd.y1);
      const p2 = applyPoint(m, cmd.x2, cmd.y2);
      const p = applyPoint(m, cmd.x, cmd.y);
      return { type: 'C', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, x: p.x, y: p.y };
    }
    return { type: 'Z' };
  });
}
