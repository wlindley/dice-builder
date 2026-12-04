# `src/geometry`

Layer 2 module wrapping `manifold-3d` WASM to construct exact watertight polyhedral die bodies (sharp, chamfered, rounded, blank/inset, point-cut), tapered/straight glyph engraving cutters, SLA fin supports, and validated 3D triangle meshes (`IndexedMesh`).

## User / Consumer

Import all public APIs from `./geometry`:

- **WASM Loader (`manifoldLoader.ts`)**:
  - `loadManifold()` — lazily initializes and caches the singleton `ManifoldToplevel` WASM instance.
- **Body & Edge Builders (`bodyBuilder.ts`, `edgeProfile.ts`)**:
  - `buildPolyhedronBody(wasm, spec, pointCut?, edgeProfile?, insetMm?)` — builds the convex die body with optional edge profile (`'sharp'`, `'chamfer'`, `'round'`), blank wall inset (`insetMm`), and flat `PointCutConfig` (`all`, `acute-tips-only`, `by-angle`, `by-group`; skipped when `spec.allowPointCut === false`).
  - `buildHalfSpaceBody(wasm, halfSpaces, insetMm, boundExtentMm)` — intersects inward-offset half-space planes from a bounding cube.
  - `applyChamferEdges(wasm, body, spec, widthMm, insetMm)` — bevels shared polyhedron edges with flat chamfer planes.
  - `buildRoundedBody(wasm, spec, radiusMm, segments, insetMm)` — computes a Fibonacci-sphere Minkowski hull around an inset core polyhedron while preserving exact outer face-to-face dimensions.
- **Fin Supports (`finSupports.ts`, `supportAttachments.ts`)**:
  - `buildFinSupports(wasm, spec, config, minDieZ?)` — generates unioned SLA support fins beneath downward-facing `spec.finEdges` in `printOrientation`, an optional vertical tapered pin under the lowest tip (`bottomTipSupport: 'tapered-pin'`), and an optional chamfered build-plate raft pad (`baseRaftEnabled`), all terminating flat on `plateZ = lowestDieZ - max(0, finDepthMm)`.
- **Engraving Builder (`engravingBuilder.ts`)**:
  - `buildEngravingCutter(wasm, artwork, depthMm, draftAngleDeg, quality)` — extrudes 2D glyph artwork (`z in [-depthMm, +0.05]`), using stepped inward `CrossSection.offset` slices when `draftAngleDeg > 0`.
- **Die Builder & Validation (`dieBuilder.ts`, `meshValidation.ts`)**:
  - `buildDieMesh(wasm, project, dieId, resolveFont, options, registry?)` — end-to-end die build supporting `mode: 'master' | 'blank'`, `orientation: 'canonical' | 'print'` (snapped to `min.z === 0`), and `includeFinSupports`.
  - `validateManifold(manifold, mesh)` / `extractIndexedMesh(manifold)` — validates watertight status and packs typed-array mesh buffers.

## Developer / Maintainer

- **DAG Rule**: Layer 2 module — depends **only** on `src/math`, `src/shapes`, `src/vector`, `src/project`, and `manifold-3d`. Never import higher layers, React, Three.js, or I/O (`FontResolver` is dependency-injected).
- **WASM Memory Safety**: Every intermediate `Manifold` and `CrossSection` is `.delete()`d in `try/finally` blocks; returned `IndexedMesh` buffers are plain JS typed arrays decoupled from WASM memory.
- **Invariants**:
  - `Manifold.trimByPlane(n, d)` retains `n.dot(p) >= d`, so outward half-space planes (`p.normal.dot(p) <= p.distance - insetMm`) and outward bevel planes are negated when calling `trimByPlane`.
  - `buildRoundedBody` appends exact `spec.halfSpaces` face normals to the Fibonacci sphere samples so Minkowski dilation preserves face-to-face caliper size, and clamps `radiusMm` safely if `insetMm + radiusMm` would collapse the core (throwing when `insetMm` itself collapses the body).
  - `applyFlatPointCut` measures master vertex projection when `insetMm > 0` (`masterMaxDot - cutDepthMm - insetMm`) and skips tips already inset further than `targetMaxDot` so blank acute tips are never double-clipped.
- **Testing**: Run `npm run typecheck` and `npx vitest run src/geometry`.
