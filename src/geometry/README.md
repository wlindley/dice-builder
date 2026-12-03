# `src/geometry`

Layer 2 module wrapping `manifold-3d` WASM to construct exact watertight polyhedral die bodies, tapered/straight glyph engraving cutters, and validated 3D triangle meshes (`IndexedMesh`).

## User / Consumer

Import all public APIs from `./geometry`:

- **WASM Loader (`manifoldLoader.ts`)**:
  - `loadManifold()` — lazily initializes and caches the singleton `ManifoldToplevel` WASM instance.
- **Body Builder (`bodyBuilder.ts`)**:
  - `buildPolyhedronBody(wasm, spec, pointCut?)` — builds the exact convex polyhedron from `spec.vertices` via `Manifold.hull` and optionally truncates vertices with `PointCutConfig` (`trimByPlane`).
- **Engraving Builder (`engravingBuilder.ts`)**:
  - `buildEngravingCutter(wasm, artwork, depthMm, draftAngleDeg, quality)` — extrudes 2D glyph artwork (`z in [-depthMm, +0.05]`), using stepped inward `CrossSection.offset` slices when `draftAngleDeg > 0` to preserve hollow islands (`0`, `6`, `8`, `9`).
- **Die Builder & Validation (`dieBuilder.ts`, `meshValidation.ts`)**:
  - `buildDieMesh(wasm, project, dieId, resolveFont, options, registry?)` — end-to-end die build returning `{ dieId, mesh, spec, validation }`.
  - `validateManifold(manifold, mesh)` — verifies `statusCode === 0`, non-empty triangles, positive finite volume, finite coordinates, and non-degenerate triangles.
  - `extractIndexedMesh(manifold)` — packs `Float32Array` positions, `Uint32Array` indices, volume, and `BoundingBox3D`.

## Developer / Maintainer

- **DAG Rule**: Layer 2 module — depends **only** on `src/math`, `src/shapes`, `src/vector`, `src/project`, and `manifold-3d`. Never import higher layers, React, Three.js, or filesystem/network I/O (`FontResolver` is dependency-injected).
- **WASM Memory Safety**: Every temporary `Manifold` and `CrossSection` is explicitly `.delete()`d inside `try/finally` blocks; returned `IndexedMesh` buffers are plain JS typed arrays decoupled from WASM memory.
- **Invariants**:
  - `CrossSection` uses `'Positive'` fill rule so CCW outer contours stay solid and CW holes remain hollow.
  - Drafted cutters start at exact glyph width (`offset = 0`) across `z in [-sliceHeight, +0.05]` so surface dimensions at `z = 0` are exact and adjacent slices overlap by `<= 0.004 mm` to avoid coplanar union artifacts.
  - `pointCut` applies `trimByPlane(-outwardNormal, cutDepthMm - outwardNormal.dot(vertex.position))` to retain the interior half-space.
- **Testing**: Run `npm test` and `npm run typecheck`.
