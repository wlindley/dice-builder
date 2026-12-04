# Views (`src/ui/views`)

## User / Consumer Documentation

Provides the Milestone 2 multi-die and multi-face workspace views:

- **`SetPlatterViewport`**: Interactive Three.js 3D platter rendering every die in `project.dice` side-by-side in centered XZ rows resting on `y = 0`, highlighting `activeDieId` with a cyan ground selection ring, supporting single-click die selection and double-click transition into single-die editing.
- **`FaceContactSheet`**: Responsive `.contact-sheet-grid` of interactive 2D SVG cards ordered numerically by face (`getDieFaceDescriptors`), showing face boundaries, optional dashed safe-margin overlays (`#16a34a` / `#dc2626`), inscribed circles, center crosshairs, real glyph/symbol/SVG slot artwork, error/warning count pills, and `*` override indicators. Single click selects a face; double-click inspects that face in 3D.
- **`computePlatterPositions`**: Pure layout function positioning bounding boxes in centered XZ rows (`gapMm = 8`, `maxPerRow = 5`) with `yOffset = -bounds.min.y`.
- **`loadPreviewFontsForDie`**: Browser font preload/cache wrapper reusing `FontCache` and `createFetchFontLoader` from `../../worker`.

## Developer / Maintainer Documentation

### Module Architecture

- `platterLayout.ts`: Pure math layout engine independent of Three.js/DOM (`platterLayout.test.ts` covers single die, 7-die 2-row centering, asymmetric bounds, non-overlapping XZ invariants, `rotateBoundsPrintToYUp`, `mapBuildPlateOffsetToYUp`, and validation).
- `setPlatterScene.ts`, `platterMeshes.ts`, & `setPlatterRuntime.ts`: Three.js scene rig (`PCFSoftShadowMap`, studio lighting, 1 mm `GridHelper`, shadow catcher, cyan `RingGeometry` marker) and imperative `OrbitControls`/raycast/resize lifecycle. In `showPrintPose`, uses `computeBuildPlateOffsets` from `../../export` mapped `(ox, oz, -oy)` under `-90°` X rotation for 1:1 WYSIWYG Combined Build Plate spacing and `y = 0` grounding; in `xray` mode, renders translucent master shells with solid amber-gold inner blanks.
- `SetPlatterViewport.tsx`: Thin React wrapper driving sequential `geometryClient.buildDie(..., { quality: 'preview', mode, orientation, includeFinSupports })` builds (building both `master` and `blank` in `xray` mode) with cancellation tokens, clearing stale meshes immediately on `projectRevision` changes, and exposing `Reset View`, `Master | Insert Blank | X-Ray`, and `Print Pose` HUD controls.
- `previewFontLoader.ts`: Reuses a module-level `FontCache` to resolve both bundled fonts (`import.meta.env.BASE_URL`) and base64-embedded project fonts.
- `faceSheetSvg.ts`: Pure SVG geometry/artwork serializer (`faceSheetSvg.test.ts`). Negates Y translation and rotation angle when converting Y-up `FaceFrame` slot transforms into Y-down SVG coordinates (`translate(tx, -ty) rotate(-deg)`).
- `FaceContactSheet.tsx`: Memoizes `buildFaceSheetCards` and refreshes async font resolution cleanly on `project`/`activeDieId` changes.

### Invariants

- Every source file in `src/ui/views/` is kept `<= 175` lines.
- Domain logic stays in lower layers (`../../project`, `../../shapes`, `../../vector`, `../../worker`, `../viewport/sceneBuilder`); view modules only orchestrate layout, 2D SVG formatting, and Three.js platter rendering.
