import { BoundingBox3D, Vec3 } from '../../math';

/** Maps a Z-up Combined Build Plate offset `(ox, oy, oz)` into Three.js Y-up under -90° X rotation. */
export function mapBuildPlateOffsetToYUp(offset: Vec3): Vec3 {
  return new Vec3(offset.x, offset.z, -offset.y);
}

/** Transforms a Z-up print-pose bounding box by -90° around X into Three.js Y-up space. */
export function rotateBoundsPrintToYUp(bounds: BoundingBox3D): BoundingBox3D {
  return new BoundingBox3D(
    new Vec3(bounds.min.x, bounds.min.z, -bounds.max.y),
    new Vec3(bounds.max.x, bounds.max.z, -bounds.min.y),
  );
}

export interface PlatterLayoutItem {
  readonly id: string;
  readonly bounds: BoundingBox3D;
}

interface RowMetrics {
  readonly items: readonly PlatterLayoutItem[];
  readonly widthMm: number;
  readonly depthMm: number;
}

function validateLayoutArgs(
  items: readonly PlatterLayoutItem[],
  gapMm: number,
  maxPerRow: number,
): void {
  if (!Number.isFinite(gapMm) || gapMm < 0) {
    throw new Error(`gapMm must be finite and >= 0, got ${gapMm}`);
  }
  if (!Number.isInteger(maxPerRow) || maxPerRow < 1) {
    throw new Error(`maxPerRow must be a positive integer, got ${maxPerRow}`);
  }
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) {
      throw new Error(`Duplicate platter item id "${item.id}"`);
    }
    seen.add(item.id);
  }
}

function buildRows(
  items: readonly PlatterLayoutItem[],
  gapMm: number,
  maxPerRow: number,
): readonly RowMetrics[] {
  const rows: RowMetrics[] = [];
  for (let start = 0; start < items.length; start += maxPerRow) {
    const slice = items.slice(start, start + maxPerRow);
    let widthSum = 0;
    let maxDepth = 0;
    for (const item of slice) {
      const size = item.bounds.size;
      widthSum += size.x;
      if (size.z > maxDepth) {
        maxDepth = size.z;
      }
    }
    rows.push({
      items: slice,
      widthMm: widthSum + gapMm * (slice.length - 1),
      depthMm: maxDepth,
    });
  }
  return rows;
}

function placeRowItems(
  row: RowMetrics,
  rowCenterZ: number,
  gapMm: number,
  out: Map<string, Vec3>,
): void {
  let cursorX = -row.widthMm * 0.5;
  for (const item of row.items) {
    const size = item.bounds.size;
    const center = item.bounds.center;
    const targetCenterX = cursorX + size.x * 0.5;
    // Subtract bounds.center on X/Z so even asymmetric dice align cleanly in the row.
    const tx = targetCenterX - center.x;
    const ty = item.bounds.min.y === 0 ? 0 : -item.bounds.min.y;
    const tz = rowCenterZ - center.z;
    out.set(item.id, new Vec3(tx, ty, tz));
    cursorX += size.x + gapMm;
  }
}

/**
 * Arranges dice meshes in centered XZ rows resting on the y = 0 platter plane.
 * Each returned Vec3 is the mesh translation offset relative to its local bounds.
 */
export function computePlatterPositions(
  items: readonly PlatterLayoutItem[],
  gapMm = 8,
  maxPerRow = 5,
): ReadonlyMap<string, Vec3> {
  validateLayoutArgs(items, gapMm, maxPerRow);
  const positions = new Map<string, Vec3>();
  if (items.length === 0) {
    return positions;
  }

  const rows = buildRows(items, gapMm, maxPerRow);
  const totalDepth =
    rows.reduce((sum, row) => sum + row.depthMm, 0) + gapMm * (rows.length - 1);
  let cursorZ = -totalDepth * 0.5;

  for (const row of rows) {
    const rowCenterZ = cursorZ + row.depthMm * 0.5;
    placeRowItems(row, rowCenterZ, gapMm, positions);
    cursorZ += row.depthMm + gapMm;
  }
  return positions;
}
