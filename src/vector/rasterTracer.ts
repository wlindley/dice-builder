import { Vec2, pointToSegmentDistance2D, signedArea2D } from '../math';

export interface RasterTraceOptions {
  readonly threshold: number;
  readonly invert: boolean;
  readonly simplifyTolerance?: number;
  readonly smoothingPasses?: number;
}

const MS_SEGMENTS: readonly (readonly number[])[] = [
  [], [3, 2], [2, 1], [3, 1], [1, 0], [1, 0, 3, 2], [2, 0], [3, 0],
  [0, 3], [0, 2], [0, 3, 2, 1], [0, 1], [1, 3], [1, 2], [2, 3], [],
];

function validateInputs(rgba: Uint8ClampedArray, width: number, height: number, options: RasterTraceOptions): void {
  if (!Number.isInteger(width) || width <= 0) throw new Error(`width must be a positive integer, got ${width}`);
  if (!Number.isInteger(height) || height <= 0) throw new Error(`height must be a positive integer, got ${height}`);
  if (rgba.length !== width * height * 4) {
    throw new Error(`Expected RGBA length ${width * height * 4}, got ${rgba.length}`);
  }
  if (!Number.isFinite(options.threshold) || options.threshold < 0 || options.threshold > 255) {
    throw new Error(`threshold must be in [0, 255], got ${options.threshold}`);
  }
  const tol = options.simplifyTolerance ?? 1.2;
  if (!Number.isFinite(tol) || tol < 0) throw new Error(`simplifyTolerance must be non-negative, got ${tol}`);
  const passes = options.smoothingPasses ?? 1;
  if (!Number.isInteger(passes) || passes < 0) {
    throw new Error(`smoothingPasses must be a non-negative integer, got ${passes}`);
  }
}

function buildPaddedMask(
  rgba: Uint8ClampedArray, width: number, height: number, threshold: number, invert: boolean,
): Uint8Array {
  const pw = width + 2;
  const mask = new Uint8Array(pw * (height + 2));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3]!;
      if (a === 0) continue;
      const lum = 0.299 * rgba[idx]! + 0.587 * rgba[idx + 1]! + 0.114 * rgba[idx + 2]!;
      const alpha = a / 255;
      const fg = invert ? lum * alpha > threshold : lum * alpha + 255 * (1 - alpha) < threshold;
      if (fg) mask[(y + 1) * pw + (x + 1)] = 1;
    }
  }
  return mask;
}

function edgeKey(cx: number, cy: number, edge: number, stride: number): number {
  const kx = edge === 1 ? 2 * cx + 1 : edge === 3 ? 2 * cx - 1 : 2 * cx;
  const ky = edge === 2 ? 2 * cy + 1 : edge === 0 ? 2 * cy - 1 : 2 * cy;
  return (ky + 1) * stride + (kx + 1);
}

function buildSegmentGraph(mask: Uint8Array, width: number, height: number): Map<number, number> {
  const pw = width + 2;
  const stride = 2 * width + 4;
  const nextMap = new Map<number, number>();
  for (let cy = 0; cy <= height; cy++) {
    for (let cx = 0; cx <= width; cx++) {
      const code =
        (mask[cy * pw + cx]! << 3) |
        (mask[cy * pw + cx + 1]! << 2) |
        (mask[(cy + 1) * pw + cx + 1]! << 1) |
        mask[(cy + 1) * pw + cx]!;
      const segs = MS_SEGMENTS[code]!;
      for (let i = 0; i < segs.length; i += 2) {
        nextMap.set(edgeKey(cx, cy, segs[i]!, stride), edgeKey(cx, cy, segs[i + 1]!, stride));
      }
    }
  }
  return nextMap;
}

function extractLoops(nextMap: Map<number, number>, stride: number): Vec2[][] {
  const visited = new Set<number>();
  const loops: Vec2[][] = [];
  for (const startKey of nextMap.keys()) {
    if (visited.has(startKey)) continue;
    const loop: Vec2[] = [];
    let curr: number | undefined = startKey;
    while (curr !== undefined && !visited.has(curr)) {
      visited.add(curr);
      const ky = Math.floor(curr / stride) - 1;
      const kx = (curr % stride) - 1;
      loop.push(new Vec2(kx * 0.5, ky * 0.5));
      curr = nextMap.get(curr);
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

function simplifyOpen(pts: readonly Vec2[], start: number, end: number, tol: number, out: Vec2[]): void {
  if (end <= start + 1) return;
  let maxDist = -1;
  let split = -1;
  const a = pts[start]!, b = pts[end]!;
  for (let i = start + 1; i < end; i++) {
    const d = pointToSegmentDistance2D(pts[i]!, a, b);
    if (d > maxDist) { maxDist = d; split = i; }
  }
  if (maxDist > tol && split !== -1) {
    simplifyOpen(pts, start, split, tol, out);
    out.push(pts[split]!);
    simplifyOpen(pts, split, end, tol, out);
  }
}

function simplifyClosed(ring: readonly Vec2[], tol: number): Vec2[] {
  if (tol <= 0 || ring.length <= 3) return [...ring];
  let farIdx = 1;
  let maxDist = -1;
  for (let i = 1; i < ring.length; i++) {
    const d = ring[0]!.distanceTo(ring[i]!);
    if (d > maxDist) { maxDist = d; farIdx = i; }
  }
  const res: Vec2[] = [ring[0]!];
  simplifyOpen(ring, 0, farIdx, tol, res);
  res.push(ring[farIdx]!);
  const secondHalf = [...ring.slice(farIdx), ring[0]!];
  simplifyOpen(secondHalf, 0, secondHalf.length - 1, tol, res);
  if (res.length > 3 && pointToSegmentDistance2D(res[0]!, res[res.length - 1]!, res[1]!) <= tol) {
    res.shift();
  }
  return res;
}

function chaikinPass(ring: readonly Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!;
    const b = ring[(i + 1) % ring.length]!;
    out.push(new Vec2(0.75 * a.x + 0.25 * b.x, 0.75 * a.y + 0.25 * b.y));
    out.push(new Vec2(0.25 * a.x + 0.75 * b.x, 0.25 * a.y + 0.75 * b.y));
  }
  return out;
}

function formatNum(v: number): string {
  const r = Number(v.toFixed(2));
  return r === 0 ? '0' : String(r);
}

/** Traces an RGBA pixel buffer into a clean, compact SVG string without DOM dependencies. */
export function traceRgbaToSvg(
  rgba: Uint8ClampedArray, width: number, height: number, options: RasterTraceOptions,
): string {
  validateInputs(rgba, width, height, options);
  const mask = buildPaddedMask(rgba, width, height, options.threshold, options.invert);
  const nextMap = buildSegmentGraph(mask, width, height);
  const tol = options.simplifyTolerance ?? 1.2;
  const passes = options.smoothingPasses ?? 1;
  const subpaths: string[] = [];

  for (const rawLoop of extractLoops(nextMap, 2 * width + 4)) {
    let ring = simplifyClosed(rawLoop, tol);
    for (let p = 0; p < passes && ring.length >= 3; p++) ring = chaikinPass(ring);
    if (ring.length >= 3 && Math.abs(signedArea2D(ring)) > 1e-6) {
      const cmds = ring.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${formatNum(pt.x)} ${formatNum(pt.y)}`);
      subpaths.push(`${cmds.join(' ')} Z`);
    }
  }
  const header = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">`;
  return subpaths.length === 0
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"/>`
    : `${header}<path fill-rule="evenodd" d="${subpaths.join(' ')}"/></svg>`;
}
