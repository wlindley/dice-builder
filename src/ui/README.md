# UI Module (`src/ui`)

## User / Consumer Overview

Provides the thin React 19 CAD-studio presentation layer for Dice Builder:
- **Toolbar (`Toolbar.tsx`)**: Project rename with unsaved indicator (`•`), templates (`7-Piece Set`, `Extended Master Set (10)`, `Single d20`, `Single d6`), file open/save/save-as, Undo/Redo, segmented workspace view mode (`Single Die` | `Set Platter` | `Contact Sheet`), and `Export 3D…`.
- **Workspace Views (`App.tsx`, `./viewport`, `./views`)**: Switches `.viewport-stage` between interactive 3D single-die inspection (`DiceViewport`), full-set 3D platter (`SetPlatterViewport`), and 2D per-face SVG contact sheet (`FaceContactSheet`).
- **Dice & Face Navigator (`DiceNavigator.tsx`)**: Switch/add/remove dice in the active set and navigate face selections (`1..N`, `← Prev`, `Next →`, `Free Orbit`).
- **Cascading Inspector (`SetInspector.tsx`, `DieInspector.tsx`, `DiePositionControls.tsx`, `FaceInspector.tsx`)**:
  - Set defaults with `.ttf`/`.otf`/`.woff` custom font upload (`FontUploadControl.tsx`) and `Uploaded Fonts` selection across Set, Die, and Face inspectors.
  - Per-face content switching between `Default Number`, `Custom Text`, `Built-in Symbol` (14 icons & pips), `SVG / Image` (`.svg` upload or `RasterImportDialog.tsx` PNG/JPG/WebP/GIF auto-tracing), and `Blank`.
- **3D Export Modal (`ExportDialog.tsx`)**: Native modal `<dialog>` exporting Binary STL or Wavefront OBJ for the active die or full set (`.zip`).

## Developer / Maintainer Notes

- **Thin UI boundary**: All domain state, undo/redo (`ProjectHistory`), persistence (`ProjectSession`), asset validation (`assetImporters.ts`), geometry worker orchestration (`WorkerGeometryClient`), and mesh serialization (`src/export`) live in lower-level domain modules.
- **Line-count discipline**: UI components and hooks are decomposed into focused files (`<= 175` lines each) with `FieldControls.tsx`, `FaceSvgControls.tsx`, `FontUploadControl.tsx`, `RasterImportDialog.tsx`, `assetImporters.ts`, `faceSummary.ts`, `previewScheduler.ts`, `exportRunner.ts`, `useProjectController.ts`, and `useWorkspaceEffects.ts`.
- **Web platform conventions**: Uses native `<dialog>` via `showModal()`/`close()` with `returnValue` reset, `color-scheme: dark light` with `light-dark()` + `prefers-color-scheme` fallback, `accent-color` for native form inputs, and `<img>` data-URL previews (never `dangerouslySetInnerHTML`).
