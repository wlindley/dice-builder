# `src/ui/viewport`

Interactive 3D WebGL viewport & Face-Normal Inspector for Dice Builder.

## User / Consumer

Import all public symbols from `./ui/viewport`:

- **`DiceViewport`**: React component accepting `DiceViewportProps` (`buildResult`, `blankBuildResult`, `projectRevision`, `pointCut`, `analysisReport`, `previewMode`: `'master' | 'blank' | 'xray'`, `onSetPreviewMode`, `showPrintPose`, `onTogglePrintPose`, `isBuilding`, `buildError`, `selectedFaceIndex`, `selectedFaceLabel`, `onSelectFace`, `orthographic`, `onSetOrthographic`, `showGuides`, `onToggleGuides`).
- **X-Ray & Preview Mesh Sync (`previewMeshes.ts`, `sceneBuilder.ts`)**:
  - `ViewportSceneRig` owns `dieMesh` and `blankMesh` (`'blank-xray-mesh'`, amber-gold `0xeab308`, `roughness: 0.72`).
  - `updateXrayPreviewMeshes` renders `dieMesh` as a translucent shell (`opacity: 0.30`, `depthWrite: false`, `renderOrder: 2`) retaining cavity vertex colors in canonical mode, with `blankMesh` (`renderOrder: 1`) aligned inside.
- **Pure Camera & Picking Math (`cameraMath.ts`)**:
  - `computeFaceNormalPose(face, dieRadiusMm, distanceFactor?)` — computes a right-handed camera pose along `face.frame.normal` with `up = face.frame.vAxis`.
  - `matchPointToFaceIndex(spec, worldPoint, worldNormal?)` — maps a 3D surface hit point (and optional normal) to its `FaceSpec.faceIndex`.
  - `computeBoundingRadius(spec)` — computes the bounding sphere radius around `spec.bounds3D.center`.
- **Recessed-Cavity AO Shading (`cavityShading.ts`)**:
  - `classifyTriangleSurface(centroid, normal, spec, pointCut?)` — classifies a triangle as `'outer'`, `'engraving-wall'`, `'engraving-floor'`, or `'support-fin'` (protruding `> 0.04 mm` outside outer half-spaces).
  - `buildCavityVertexColors(positions, normals, spec, pointCut?)` — produces warm light resin linear-RGB vertex colors with subtle AO depth tinting across outer faces, drafted walls, floors, and cool support-blue (`[0.45, 0.74, 0.94]`) for sacrificial fins.
- **Guide Geometry (`guideMesh.ts`)**:
  - `buildFaceGuideGroup(face, safeMarginPolygon2D?, hasMarginIssue?)` / `disposeGuideGroup(group)` — builds and disposes face boundary, inscribed-circle, crosshair, and optional safe-margin (`#16a34a` / `#dc2626`) flat 3D ribbon strip meshes offset `+0.06 mm` along `face.frame.normal` with `depthTest: false` and `renderOrder = 10`.

## Developer / Maintainer

- **DAG Rule**: Presentation/viewport layer depending on `src/math`, `src/shapes`, `src/geometry` types, `three`, and `react`. Pure math in `cameraMath.ts` and `cavityShading.ts` depends **only** on `src/math` and `src/shapes` (zero Three.js imports) so all logic runs cleanly in Node Vitest.
- **Sharp Normals, Soft Shadows & Camera-Linked Lighting**: `buildCrispBufferGeometry` converts indexed meshes via `toNonIndexed()`, computes flat normals, and attaches cavity AO vertex colors. `ViewportRuntime.tick()` positions the shadow-casting `cameraKeyLight` at a raking angle relative to `activeCamera` so face-normal inspection reveals draft-angle wall shading and crisp cavity rim shadows.
- **Resource Lifecycle**: `ViewportRuntime` owns the `WebGLRenderer`, `OrbitControls`, `ResizeObserver`, and `requestAnimationFrame` loop; old geometries and guide groups are explicitly disposed on updates and unmount.
- **Testing**: Run `npx vitest run src/ui/viewport` and `npm run typecheck`.
