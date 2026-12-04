import type { IndexedMesh } from '../geometry';
import { type BoundingBox3D, Vec3 } from '../math';
import { assertExportableMesh, assertManifoldEntry, computePositionsBounds } from './meshHelpers';
import type { NamedMeshEntry } from './types';

const DEFAULT_GAP_MM = 4;
const DEFAULT_MAX_PER_ROW = 5;

/** Layout options controlling XY spacing and row wrapping on a combined build plate. */
export interface BuildPlateOptions {
  readonly gapMm?: number;
  readonly maxPerRow?: number;
}

/** Positioned bounding-box item for shared build-plate and 3D platter layout. */
export interface BuildPlateItem {
  readonly id: string;
  readonly bounds: BoundingBox3D;
}

interface PlateRow {
  readonly items: readonly BuildPlateItem[];
  readonly width: number;
  readonly depth: number;
}

interface PlacedEntry {
  readonly entry: NamedMeshEntry;
  readonly offset: Vec3;
}

function resolveOptions(options?: BuildPlateOptions): { gapMm: number; maxPerRow: number } {
  const gapMm = options?.gapMm ?? DEFAULT_GAP_MM;
  const maxPerRow = options?.maxPerRow ?? DEFAULT_MAX_PER_ROW;
  if (!Number.isFinite(gapMm) || gapMm < 0) {
    throw new Error(`Build-plate gapMm must be a finite number >= 0, got ${gapMm}`);
  }
  if (!Number.isInteger(maxPerRow) || maxPerRow < 1) {
    throw new Error(`Build-plate maxPerRow must be an integer >= 1, got ${maxPerRow}`);
  }
  return { gapMm, maxPerRow };
}

function validateItems(items: readonly BuildPlateItem[]): void {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) throw new Error(`Duplicate build-plate item id "${item.id}"`);
    seen.add(item.id);
  }
}

function buildRows(items: readonly BuildPlateItem[], gapMm: number, maxPerRow: number): readonly PlateRow[] {
  const rows: PlateRow[] = [];
  for (let start = 0; start < items.length; start += maxPerRow) {
    const slice = items.slice(start, start + maxPerRow);
    let width = gapMm * (slice.length - 1);
    let depth = 0;
    for (const item of slice) {
      width += item.bounds.size.x;
      if (item.bounds.size.y > depth) depth = item.bounds.size.y;
    }
    rows.push({ items: slice, width, depth });
  }
  return rows;
}

/**
 * Computes per-item translation offsets arranging items into centered XY rows resting flat on `z = 0`.
 * Shared between 3D Set Platter preview and Combined Build-Plate mesh export.
 */
export function computeBuildPlateOffsets(
  items: readonly BuildPlateItem[],
  options?: BuildPlateOptions,
): ReadonlyMap<string, Vec3> {
  const { gapMm, maxPerRow } = resolveOptions(options);
  validateItems(items);
  const offsets = new Map<string, Vec3>();
  if (items.length === 0) return offsets;

  const rows = buildRows(items, gapMm, maxPerRow);
  let totalDepth = gapMm * (rows.length - 1);
  for (const row of rows) totalDepth += row.depth;

  let cursorY = -totalDepth * 0.5;
  for (const row of rows) {
    const rowCenterY = cursorY + row.depth * 0.5;
    let cursorX = -row.width * 0.5;
    for (const item of row.items) {
      const { bounds } = item;
      const size = bounds.size;
      // Align each die's bottom face onto z = 0 for standard Z-up slicer build plates.
      const dz = bounds.min.z === 0 ? 0 : -bounds.min.z;
      offsets.set(item.id, new Vec3(cursorX - bounds.min.x, rowCenterY - size.y * 0.5 - bounds.min.y, dz));
      cursorX += size.x + gapMm;
    }
    cursorY += row.depth + gapMm;
  }
  return offsets;
}

function copyTranslatedMesh(
  placement: PlacedEntry,
  positions: Float32Array,
  indices: Uint32Array,
  vertexOffset: number,
  indexOffset: number,
): void {
  const { mesh, fileName } = placement.entry;
  const { x: dx, y: dy, z: dz } = placement.offset;
  const vertCount = mesh.positions.length / 3;
  for (let v = 0; v < vertCount; v++) {
    const src = v * 3, dst = (vertexOffset + v) * 3;
    positions[dst] = mesh.positions[src]! + dx;
    positions[dst + 1] = mesh.positions[src + 1]! + dy;
    positions[dst + 2] = mesh.positions[src + 2]! + dz;
  }
  const triIndexCount = mesh.triangleCount * 3;
  for (let t = 0; t < triIndexCount; t++) {
    const rawIdx = mesh.indices[t]!;
    if (rawIdx >= vertCount) throw new Error(`Vertex index ${rawIdx} is out of bounds for "${fileName}"`);
    indices[indexOffset + t] = rawIdx + vertexOffset;
  }
}

function mergePlacedMeshes(placements: readonly PlacedEntry[]): IndexedMesh {
  let totalFloats = 0, totalTriangles = 0, totalVolume = 0;
  for (const { entry } of placements) {
    totalFloats += entry.mesh.positions.length;
    totalTriangles += entry.mesh.triangleCount;
    totalVolume += entry.mesh.volumeMm3;
  }
  const positions = new Float32Array(totalFloats);
  const indices = new Uint32Array(totalTriangles * 3);
  let vertexOffset = 0, indexOffset = 0;
  for (const placement of placements) {
    copyTranslatedMesh(placement, positions, indices, vertexOffset, indexOffset);
    vertexOffset += placement.entry.mesh.positions.length / 3;
    indexOffset += placement.entry.mesh.triangleCount * 3;
  }
  return { positions, indices, triangleCount: totalTriangles, volumeMm3: totalVolume, bounds: computePositionsBounds(positions) };
}

/** Arranges all entries in centered XY rows resting flat on `z = 0` separated by `gapMm`. */
export function arrangeBuildPlateMesh(
  entries: readonly NamedMeshEntry[],
  options?: BuildPlateOptions,
): IndexedMesh {
  if (entries.length === 0) throw new Error('Cannot arrange a build plate from an empty entry list');
  for (const entry of entries) {
    assertManifoldEntry(entry);
    assertExportableMesh(entry.mesh);
  }
  const offsets = computeBuildPlateOffsets(
    entries.map((entry, idx) => ({ id: String(idx), bounds: entry.mesh.bounds })),
    options,
  );
  return mergePlacedMeshes(entries.map((entry, idx) => ({ entry, offset: offsets.get(String(idx))! })));
}
