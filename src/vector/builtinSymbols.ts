import type opentype from 'opentype.js';
import { finalizeScaledArtwork } from './artworkNormalize';
import { commandsToPolygons } from './pathFlatten';
import { parseSvgPathD } from './svgPathParser';
import { transformCommands } from './svgTransform';
import type { CurveQuality, VectorArtwork2D } from './types';

export interface BuiltinSymbolMeta {
  readonly id: string;
  readonly displayName: string;
  readonly category: 'icon' | 'pips';
}

export const BUILTIN_SYMBOLS: readonly BuiltinSymbolMeta[] = Object.freeze([
  { id: 'star', displayName: 'Star', category: 'icon' },
  { id: 'diamond', displayName: 'Diamond', category: 'icon' },
  { id: 'heart', displayName: 'Heart', category: 'icon' },
  { id: 'crescent', displayName: 'Crescent', category: 'icon' },
  { id: 'crown', displayName: 'Crown', category: 'icon' },
  { id: 'sword', displayName: 'Sword', category: 'icon' },
  { id: 'skull', displayName: 'Skull', category: 'icon' },
  { id: 'crit-d20', displayName: 'Crit D20', category: 'icon' },
  { id: 'pips-1', displayName: 'Pips 1', category: 'pips' },
  { id: 'pips-2', displayName: 'Pips 2', category: 'pips' },
  { id: 'pips-3', displayName: 'Pips 3', category: 'pips' },
  { id: 'pips-4', displayName: 'Pips 4', category: 'pips' },
  { id: 'pips-5', displayName: 'Pips 5', category: 'pips' },
  { id: 'pips-6', displayName: 'Pips 6', category: 'pips' },
]);

const KAPPA = 0.5522847498307936;
const PIP_RADIUS = 10.5;

const ICON_PATHS: Readonly<Record<string, string>> = {
  diamond:
    'M 24 14 L 76 14 L 96 38 L 50 92 L 4 38 Z ' +
    'M 32 22 L 68 22 L 77 33 L 23 33 Z ' +
    'M 34 42 L 66 42 L 50 77 Z',
  heart:
    'M 50 88 C 20 68 6 48 6 30 C 6 15 18 6 32 6 C 42 6 47 12 50 19 ' +
    'C 53 12 58 6 68 6 C 82 6 94 15 94 30 C 94 48 80 68 50 88 Z',
  crescent:
    'M 62 6 C 28 6 8 24 8 50 C 8 76 28 94 62 94 ' +
    'C 40 82 32 68 32 50 C 32 32 40 18 62 6 Z',
  crown:
    'M 12 82 L 88 82 L 94 26 L 70 50 L 50 18 L 30 50 L 6 26 Z',
  sword:
    'M 50 4 L 59 18 L 59 66 L 82 66 L 82 74 L 56 74 L 56 87 L 62 92 ' +
    'L 50 98 L 38 92 L 44 87 L 44 74 L 18 74 L 18 66 L 41 66 L 41 18 Z',
  skull:
    'M 50 6 C 22 6 12 24 12 46 C 12 58 18 66 26 71 L 28 92 L 72 92 ' +
    'L 74 71 C 82 66 88 58 88 46 C 88 24 78 6 50 6 Z ' +
    'M 33 37 C 39 37 44 42 44 48 C 44 54 39 59 33 59 C 27 59 22 54 22 48 C 22 42 27 37 33 37 Z ' +
    'M 67 37 C 73 37 78 42 78 48 C 78 54 73 59 67 59 C 61 59 56 54 56 48 C 56 42 61 37 67 37 Z',
  'crit-d20':
    'M 50 4 L 89.8 27 L 89.8 73 L 50 96 L 10.2 73 L 10.2 27 Z ' +
    'M 44 16 L 19 30 L 25 54 Z ' +
    'M 56 16 L 81 30 L 75 54 Z ' +
    'M 28 73 L 72 73 L 50 86 Z',
};

const PIP_LAYOUTS: Readonly<Record<string, readonly (readonly [number, number])[]>> = {
  'pips-1': [[50, 50]],
  'pips-2': [[20, 20], [80, 80]],
  'pips-3': [[20, 20], [50, 50], [80, 80]],
  'pips-4': [[20, 20], [80, 20], [20, 80], [80, 80]],
  'pips-5': [[20, 20], [80, 20], [50, 50], [20, 80], [80, 80]],
  'pips-6': [[20, 20], [80, 20], [20, 50], [80, 50], [20, 80], [80, 80]],
};

function starCommands(): opentype.PathCommand[] {
  const cmds: opentype.PathCommand[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 48 : 20;
    const x = 50 + r * Math.cos(angle);
    const y = 50 + r * Math.sin(angle);
    cmds.push({ type: i === 0 ? 'M' : 'L', x, y });
  }
  cmds.push({ type: 'Z' });
  return cmds;
}

function circleCommands(cx: number, cy: number, r: number): opentype.PathCommand[] {
  const k = r * KAPPA;
  return [
    { type: 'M', x: cx + r, y: cy },
    { type: 'C', x1: cx + r, y1: cy + k, x2: cx + k, y2: cy + r, x: cx, y: cy + r },
    { type: 'C', x1: cx - k, y1: cy + r, x2: cx - r, y2: cy + k, x: cx - r, y: cy },
    { type: 'C', x1: cx - r, y1: cy - k, x2: cx - k, y2: cy - r, x: cx, y: cy - r },
    { type: 'C', x1: cx + k, y1: cy - r, x2: cx + r, y2: cy - k, x: cx + r, y: cy },
    { type: 'Z' },
  ];
}

function symbolCommands(symbolId: string): opentype.PathCommand[] {
  if (symbolId === 'star') return starCommands();
  const pathD = ICON_PATHS[symbolId];
  if (pathD) return parseSvgPathD(pathD);
  const pips = PIP_LAYOUTS[symbolId];
  if (pips) return pips.flatMap(([cx, cy]) => circleCommands(cx, cy, PIP_RADIUS));
  throw new Error(`Unknown built-in symbol '${symbolId}'`);
}

/** Looks up metadata for a built-in symbol by id, throwing if not found. */
export function findBuiltinSymbol(symbolId: string): BuiltinSymbolMeta {
  const found = BUILTIN_SYMBOLS.find((s) => s.id === symbolId);
  if (!found) throw new Error(`Unknown built-in symbol '${symbolId}'`);
  return found;
}

/** Builds centered, Y-up `VectorArtwork2D` for a built-in symbol scaled to `targetHeightMm`. */
export function buildBuiltinSymbolArtwork(
  symbolId: string,
  targetHeightMm: number,
  quality: CurveQuality,
): VectorArtwork2D {
  if (!Number.isFinite(targetHeightMm) || targetHeightMm <= 0) {
    throw new Error(`targetHeightMm must be a positive finite number, got ${targetHeightMm}`);
  }
  findBuiltinSymbol(symbolId);
  // Pre-scale 100-unit design space into target millimeters so curve flattening matches quality tolerances.
  const preScale = targetHeightMm / 100;
  const scaled = transformCommands(symbolCommands(symbolId), [preScale, 0, 0, preScale, 0, 0]);
  const polygons = commandsToPolygons(scaled, quality);
  return finalizeScaledArtwork(polygons, targetHeightMm, 'height');
}
