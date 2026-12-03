# `src/ui/viewport`

Interactive 3D WebGL viewport & Face-Normal Inspector for Dice Builder.

## User / Consumer

Import all public symbols from `./ui/viewport`:

- **`DiceViewport`**: React component accepting `DiceViewportProps` (`buildResult`, `isBuilding`, `buildError`, `selectedFaceIndex`, `onSelectFace`, `orthographic`, `onToggleOrthographic`, `showGuides`, `onToggleGuides`).
- **Pure Camera & Picking Math (`cameraMath.ts`)**:
  - `computeFaceNormalPose(face, dieRadiusMm, distanceFactor?)` — computes a right-handed camera pose along `face.frame.normal` with `up = face.frame.vAxis`.
  - `matchPointToFaceIndex(spec, worldPoint, worldNormal?)` — maps a 3D surface hit point (and optional normal) to its `FaceSpec.faceIndex`.
  - `computeBoundingRadius(spec)` — computes the bounding sphere radius around `spec.bounds3D.center`.
- **Guide Geometry (`guideMesh.ts`)**:
  - `buildFaceGuideGroup(face)` / `disposeGuideGroup(group)` — builds and disposes face boundary, inscribed-circle, and crosshair overlay lines offset `+0.04 mm` along `face.frame.normal`.

## Developer / Maintainer

- **DAG Rule**: Presentation/viewport layer depending on `src/math`, `src/shapes`, `src/geometry` types, `three`, and `react`. Pure math in `cameraMath.ts` depends **only** on `src/math` and `src/shapes` (zero Three.js imports) so all face-normal math runs cleanly in Node Vitest.
- **Sharp Resin Normals**: `buildCrispBufferGeometry` converts indexed meshes via `toNonIndexed()` before `computeVertexNormals()` so sharp polyhedral edges and recessed engraving walls render without smooth-shading artifacts.
- **Resource Lifecycle**: `ViewportRuntime` owns the `WebGLRenderer`, `OrbitControls`, `ResizeObserver`, and `requestAnimationFrame` loop; old geometries and guide groups are explicitly disposed on updates and unmount.
- **Testing**: Run `npm run typecheck` and `npm test`.
