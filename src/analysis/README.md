# `src/analysis`

Layer 2 printability and resin-moldability analysis module computing 2D safe-margin boundaries, edge clearances, fragile silicone island checks, minimum stroke widths, thin-wall warnings, and insert-blank fit clearances without touching `manifold-3d` or UI code.

## User / Consumer

Import all public APIs from `./analysis`:

- **Types (`types.ts`)**: `IssueSeverity`, `IssueCode`, `PrintabilityIssue`, `FaceAnalysisSummary`, `DieAnalysisReport`, `AnalysisFontResolver`.
- **Safe-Margin Inset (`polygonInset.ts`)**:
  - `insetConvexPolygon2D(boundary2D, marginMm)` — shifts convex face edges inward by `marginMm`, returning `[]` if collapsed or `boundary2D` unchanged if `marginMm <= 0`.
- **Artwork Metrics (`artworkMetrics.ts`)**:
  - `transformArtworkToFace2D(artwork, slot, offsetXMm, offsetYMm, rotationDeg)` — places local artwork polygons into face 2D coordinates.
  - `computeMinEdgeDistanceMm(polygons, boundary2D)` — signed minimum distance from outer artwork vertices to face boundary edges (negative if outside).
  - `measureFragileIslands(polygons, depthMm, minFeatureWidthMm)` — detects narrow enclosed holes (`'width'`) or tall silicone pillars (`depthMm / diameter > 2.5`, `'aspect'`).
  - `measureMinStrokeWidthMm(polygons)` — estimates minimum stroke width along inward segment normals to opposing edges.
- **Die Analyzer (`analyzer.ts`)**:
  - `analyzeDiePrintability(project, dieId, resolveFont, registry?)` — produces `DieAnalysisReport` with per-face summaries, `maxEngravingDepthMm`, `blankClearanceMm`, `BLANK_FIT` checks, and aggregated error/warning counts.

## Developer / Maintainer

- **DAG Rule**: Layer 2 module — depends **only** on `src/math`, `src/shapes`, `src/vector`, and `src/project`. Zero DOM, React, Three.js, or `manifold-3d` imports.
- **Invariants**:
  - `insetConvexPolygon2D` verifies every vertex lies strictly inside `boundary2D` and preserves positive CCW edge orientation to reject inverted/collapsed offsets.
  - `measureMinStrokeWidthMm` restricts ray hits to opposing edges (`edge.inwardNormal.dot(rayDir) < 0`) so adjacent corner edges do not skew stroke estimates.
  - `analyzeDiePrintability` memoizes `resolveFont` per call and uses `'preview'` curve flattening for fast interactive diagnostics.
- **Testing**: Run `npx vitest run src/analysis` and `npm run typecheck`.
