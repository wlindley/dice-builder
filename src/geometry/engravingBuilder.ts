import type { CrossSection, Manifold, ManifoldToplevel, SimplePolygon } from 'manifold-3d';
import type { Vec2 } from '../math';
import type { CurveQuality, VectorArtwork2D } from '../vector';

const SURFACE_CLEARANCE_MM = 0.05;
const SLICE_OVERLAP_MM = 0.004;
const SIMPLIFY_EPSILON_MM = 1e-4;
const DEG_TO_RAD = Math.PI / 180;

const DRAFT_SLICE_COUNTS: Readonly<Record<CurveQuality, number>> = {
  preview: 4,
  export: 10,
};

const OFFSET_SEGMENTS: Readonly<Record<CurveQuality, number>> = {
  preview: 8,
  export: 16,
};

function toManifoldRing(ring: readonly Vec2[]): SimplePolygon {
  return ring.map((pt) => [pt.x, pt.y]);
}

function artworkToContours(artwork: VectorArtwork2D): SimplePolygon[] {
  const contours: SimplePolygon[] = [];
  for (const poly of artwork.polygons) {
    contours.push(toManifoldRing(poly.outer));
    for (const hole of poly.holes) {
      contours.push(toManifoldRing(hole));
    }
  }
  return contours;
}

function extrudeSection(section: CrossSection, height: number, zBottom: number): Manifold {
  const raw = section.extrude(height);
  try {
    return raw.translate([0, 0, zBottom]);
  } finally {
    raw.delete();
  }
}

function deleteAllManifolds(manifolds: readonly Manifold[]): void {
  for (const m of manifolds) {
    m.delete();
  }
}

function assertValidCutter(cutter: Manifold): Manifold {
  const status = cutter.status();
  if (status !== 'NoError') {
    cutter.delete();
    throw new Error(`Engraving cutter failed with Manifold status: ${status}`);
  }
  return cutter;
}

function offsetAndSimplify(
  baseSection: CrossSection,
  inset: number,
  segments: number,
): CrossSection {
  const offsetRaw = baseSection.offset(-inset, 'Round', 2, segments);
  try {
    return offsetRaw.simplify(SIMPLIFY_EPSILON_MM);
  } finally {
    offsetRaw.delete();
  }
}

function buildDraftedSlices(
  baseSection: CrossSection,
  depthMm: number,
  draftAngleDeg: number,
  quality: CurveQuality,
): Manifold[] {
  const sliceCount = DRAFT_SLICE_COUNTS[quality];
  const segments = OFFSET_SEGMENTS[quality];
  const sliceHeight = depthMm / sliceCount;
  const overlap = Math.min(SLICE_OVERLAP_MM, sliceHeight * 0.25);
  const tanDraft = Math.tan(draftAngleDeg * DEG_TO_RAD);
  const slices: Manifold[] = [];

  try {
    slices.push(extrudeSection(baseSection, sliceHeight + SURFACE_CLEARANCE_MM, -sliceHeight));
    for (let i = 1; i < sliceCount; i++) {
      const simplified = offsetAndSimplify(baseSection, i * sliceHeight * tanDraft, segments);
      try {
        if (simplified.isEmpty()) {
          break;
        }
        slices.push(extrudeSection(simplified, sliceHeight + overlap, -(i + 1) * sliceHeight));
      } finally {
        simplified.delete();
      }
    }
    return slices;
  } catch (err) {
    deleteAllManifolds(slices);
    throw err;
  }
}

function buildDraftedCutter(
  wasm: ManifoldToplevel,
  baseSection: CrossSection,
  depthMm: number,
  draftAngleDeg: number,
  quality: CurveQuality,
): Manifold {
  const slices = buildDraftedSlices(baseSection, depthMm, draftAngleDeg, quality);
  if (slices.length === 1) {
    return assertValidCutter(slices[0]!);
  }
  try {
    return assertValidCutter(wasm.Manifold.union(slices));
  } finally {
    deleteAllManifolds(slices);
  }
}

/**
 * Builds an oriented 3D engraving cutter extending from z = +0.05 down to z = -depthMm.
 * Positive draftAngleDeg tapers walls inward via stepped CrossSection offsets, preserving holes.
 */
export function buildEngravingCutter(
  wasm: ManifoldToplevel,
  artwork: VectorArtwork2D,
  depthMm: number,
  draftAngleDeg: number,
  quality: CurveQuality,
): Manifold | null {
  if (!Number.isFinite(depthMm)) {
    throw new Error(`depthMm must be finite, got ${depthMm}`);
  }
  if (!Number.isFinite(draftAngleDeg) || draftAngleDeg >= 89) {
    throw new Error(`draftAngleDeg must be finite and < 89, got ${draftAngleDeg}`);
  }
  if (artwork.polygons.length === 0 || depthMm <= 0) {
    return null;
  }

  // Positive fill rule keeps CCW outer glyph strokes solid and CW inner holes hollow.
  const baseSection = new wasm.CrossSection(artworkToContours(artwork), 'Positive');
  try {
    if (baseSection.isEmpty()) {
      return null;
    }
    if (draftAngleDeg <= 0) {
      return assertValidCutter(extrudeSection(baseSection, depthMm + SURFACE_CLEARANCE_MM, -depthMm));
    }
    return buildDraftedCutter(wasm, baseSection, depthMm, draftAngleDeg, quality);
  } finally {
    baseSection.delete();
  }
}
