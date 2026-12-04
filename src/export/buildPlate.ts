import type { IndexedMesh } from '../geometry';
import { Vec3 } from '../math';
import {
  assertExportableMesh,
  assertManifoldEntry,
  computePositionsBounds,
} from './meshHelpers';
import type { NamedMeshEntry } from './types';

const DEFAULT_GAP_MM = 4;
const DEFAULT_MAX_PER_ROW = 5;

/** Layout options controlling XY spacing and row wrapping on a combined build plate. */
export interface BuildPlateOptions {
  readonly gapMm?: number;
  readonly maxPerRow?: number;
}

interface PlateRow {
  readonly entries: readonly NamedMeshEntry[];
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

function validateEntries(entries: readonly NamedMeshEntry[]): void {
  if (entries.length === 0) {
    throw new Error('Cannot arrange a build plate from an empty entry list');
  }
  for (const entry of entries) {
    assertManifoldEntry(entry);
    assertExportableMesh(entry.mesh);
  }
}

function buildRows(
  entries: readonly NamedMeshEntry[],
  gapMm: number,
  maxPerRow: number,
): readonly PlateRow[] {
  const rows: PlateRow[] = [];
  for (let start = 0; start < entries.length; start += maxPerRow) {
    const slice = entries.slice(start, start + maxPerRow);
    let width = gapMm * (slice.length - 1);
    let depth = 0;
    for (const entry of slice) {
      const size = entry.mesh.bounds.size;
      width += size.x;
      if (size.y > depth) depth = size.y;
    }
    rows.push({ entries: slice, width, depth });
  }
  return rows;
}

function computePlacements(rows: readonly PlateRow[], gapMm: number): readonly PlacedEntry[] {
  let totalDepth = gapMm * (rows.length - 1);
  for (const row of rows) {
    totalDepth += row.depth;
  }

  const placements: PlacedEntry[] = [];
  let cursorY = -totalDepth * 0.5;
  for (const row of rows) {
    const rowCenterY = cursorY + row.depth * 0.5;
    let cursorX = -row.width * 0.5;
    for (const entry of row.entries) {
      const bounds = entry.mesh.bounds;
      const size = bounds.size;
      // Align each die's bottom face onto z = 0 for standard Z-up slicer build plates.
      const dz = bounds.min.z === 0 ? 0 : -bounds.min.z;
      const dx = cursorX - bounds.min.x;
      const dy = rowCenterY - size.y * 0.5 - bounds.min.y;
      placements.push({ entry, offset: new Vec3(dx, dy, dz) });
      cursorX += size.x + gapMm;
    }
    cursorY += row.depth + gapMm;
  }
  return placements;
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
    const src = v * 3;
    const dst = (vertexOffset + v) * 3;
    positions[dst] = mesh.positions[src]! + dx;
    positions[dst + 1] = mesh.positions[src + 1]! + dy;
    positions[dst + 2] = mesh.positions[src + 2]! + dz;
  }
  const triIndexCount = mesh.triangleCount * 3;
  for (let t = 0; t < triIndexCount; t++) {
    const rawIdx = mesh.indices[t]!;
    if (rawIdx >= vertCount) {
      throw new Error(`Vertex index ${rawIdx} is out of bounds for "${fileName}"`);
    }
    indices[indexOffset + t] = rawIdx + vertexOffset;
  }
}

function mergePlacedMeshes(placements: readonly PlacedEntry[]): IndexedMesh {
  let totalFloats = 0;
  let totalTriangles = 0;
  let totalVolume = 0;
  for (const { entry } of placements) {
    totalFloats += entry.mesh.positions.length;
    totalTriangles += entry.mesh.triangleCount;
    totalVolume += entry.mesh.volumeMm3;
  }

  const positions = new Float32Array(totalFloats);
  const indices = new Uint32Array(totalTriangles * 3);
  let vertexOffset = 0;
  let indexOffset = 0;
  for (const placement of placements) {
    copyTranslatedMesh(placement, positions, indices, vertexOffset, indexOffset);
    vertexOffset += placement.entry.mesh.positions.length / 3;
    indexOffset += placement.entry.mesh.triangleCount * 3;
  }

  return {
    positions,
    indices,
    triangleCount: totalTriangles,
    volumeMm3: totalVolume,
    bounds: computePositionsBounds(positions),
  };
}

/**
 * Arranges all entries in centered XY rows resting flat on `z = 0` separated by `gapMm`,
 * returning a single merged `IndexedMesh` ready for STL/OBJ export.
 */
export function arrangeBuildPlateMesh(
  entries: readonly NamedMeshEntry[],
  options?: BuildPlateOptions,
): IndexedMesh {
  const { gapMm, maxPerRow } = resolveOptions(options);
  validateEntries(entries);
  const rows = buildRows(entries, gapMm, maxPerRow);
  const placements = computePlacements(rows, gapMm);
  return mergePlacedMeshes(placements);
}
