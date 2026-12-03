# `src/shapes`

Layer 1 parametric polyhedral die geometry and face-layout specifications depending strictly on `src/math`.

## User / Consumer

Import all public types, shapes, and the registry from `./shapes`:

- **Registry (`registry.ts`)**: `defaultShapeRegistry` (`ShapeRegistry` with `all`, `ids`, `byId(id)`) provides the 7 standard polyhedral dice:
  - `'d4-tetra'` (`D4TetraShape`): 4-sided tetrahedron (`defaultSizeMm: 20` vertex-to-face height), `'top-read'` and `'bottom-read'` 3-slot presets.
  - `'d6-cube'` (`D6CubeShape`): 6-sided cube (`defaultSizeMm: 16` face-to-face), opposite faces sum to `7`.
  - `'d8-octa'` (`D8OctaShape`): 8-sided octahedron (`defaultSizeMm: 16` face-to-face), opposite faces sum to `9`.
  - `'d10-trap'` (`D10TrapShape`): 10-sided pentagonal trapezohedron (`defaultSizeMm: 16` face-to-face), odd `1..9` upper / even `0..8` lower, opposite faces sum to `9`, parametric `stretch` (`0.75..1.35`, default `1.0`).
  - `'d100-trap'` (`D100TrapShape`): 10-sided percentile die (`'00'..'90'`, opposite sum `90`) sharing exact trapezohedron geometry.
  - `'d12-dodeca'` (`D12DodecaShape`): 12-sided dodecahedron (`defaultSizeMm: 18` face-to-face), opposite faces sum to `13`.
  - `'d20-icosa'` (`D20IcosaShape`): 20-sided icosahedron (`defaultSizeMm: 20` face-to-face), `'standard'` (opposite sum `21`, `20` adjacent to `2, 8, 14`) and `'spindown'` (sequential edge-adjacent `20..1`).
- **Builder (`polyhedronBuilder.ts`)**: `buildPolyhedronSpec(input)` constructs a validated `PolyhedronSpec` (`halfSpaces`, `vertices`, `faces`, `bounds3D`, `printOrientation`, `finEdges`) from exact vertices and outward-CCW face vertex loops.
- **Contracts (`types.ts`)**: `DieShape`, `PolyhedronSpec`, `FaceSpec`, `FaceSlotSpec`, `VertexSpec`, `EdgeSegment`, `EdgeProfile`, `PointCutConfig`, `ShapeParameterSpec`, `NumberingPreset`, `ShapeId`.

## Developer / Maintainer

- **DAG Rule**: Layer 1 module — imports only from `../math`. Never import geometry/CSG (`manifold-3d`), font/vector, UI, React, or Three.js modules.
- **Invariants**:
  - `buildPolyhedronSpec` validates `sizeMm > 0`, enforces outward CCW face winding and coplanarity (`<= 1e-6 mm`), and derives `FaceFrame`, CCW `boundary2D`, `inscribedRadiusMm`, vertex `outwardNormal`, `minEdgeAngleDeg`, `isAcuteTip` (cone apex angle `< 90°`), canonical `printOrientation` (lowest acute tip or vertex 0 rotated to `-Z`), and downward `finEdges`.
  - `D10TrapShape` / `D100TrapShape` preserve exact kite planarity via `z_e / h = (1 - cos 36°) / (1 + cos 36°)` across all `stretch` values and anchor face frames at the mathematical kite incenter.
- **Testing**: Run `npm test` and `npm run typecheck`.
