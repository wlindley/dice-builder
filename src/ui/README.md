# UI Module (`src/ui`)

## User / Consumer Overview

Provides the thin React 19 CAD-studio presentation layer for Dice Builder:
- **Toolbar (`Toolbar.tsx`)**: Project rename with unsaved indicator (`•`), templates (`7-Piece Set`, `Extended Master Set (10)`, `Single d20`, `Single d6`), file open/save/save-as, Undo/Redo, segmented workspace view mode (`Single Die` | `Set Platter` | `Contact Sheet`), and `Export 3D…`.
- **Workspace Views (`App.tsx`, `./viewport`, `./views`)**: Switches `.viewport-stage` between interactive 3D single-die inspection (`DiceViewport` with `Master` / `Blank` / `X-Ray` preview & Print Pose toggles), full-set 3D platter (`SetPlatterViewport`, defaulting to Print Pose with independent toggle), and 2D per-face SVG contact sheet (`FaceContactSheet`).
- **Dice & Face Navigator (`DiceNavigator.tsx`)**: Switch/add/remove dice in the active set and navigate face selections (`1..N`, `← Prev`, `Next →`, `Free Orbit`) with printability error/warning indicators on face chips.
- **Printability & Mold-Safety Analyzer (`useDieAnalysis.ts`, `PrintabilityPanel.tsx`)**: Debounced live printability report showing `Mold Safety: All Clear ✓` or categorized errors/warnings with one-click face jump buttons.
- **Cascading Inspector (`CollapsibleSection.tsx`, `SetInspector.tsx`, `DieInspector.tsx`, `BlankControls.tsx`, `PrintPrepControls.tsx`, `EdgeAndMasterControls.tsx`, `PointCutControls.tsx`, `DiePositionControls.tsx`, `FaceInspector.tsx`)**:
  - All inspector sections use native `<details>` / `<summary>` collapsibles (`CollapsibleSection.tsx`) with summary badges.
  - Set defaults and Die overrides for typography, engraving, 6/9 indicator, edge profile (`Sharp` / `Chamfer` / `Round`), point cutting (none or flat across `Sharpest Tips Only`, `By Max Angle (°)`, `By Vertex Group`, or `All Vertices` up to `6.0 mm` depth, automatically omitted on `d2-coin`), dedicated **Insert Blanks** (`BlankControls.tsx` with `Snug Fit (Auto)` vs `Custom Wall Thickness` and quick `X-Ray` / `Insert Blank` / `Back to Master` toggles), dedicated **Print Prep (Supports & Raft)** (`PrintPrepControls.tsx` with fin supports, `Bottom Tip Support` `Tapered Pin` vs `None`, and `Base Raft Pad`), and printability thresholds.
  - Per-face content switching between `Default Number`, `Custom Text`, `Built-in Symbol` (14 icons & pips), `SVG / Image` (`.svg` upload or `RasterImportDialog.tsx` PNG/JPG/WebP/GIF auto-tracing), and `Blank`.
- **3D Export Modal (`ExportDialog.tsx`, `exportRunner.ts`)**: Native modal `<dialog>` exporting Binary STL or Wavefront OBJ for the active die, full set ZIP (Masters, Blanks, or Masters + Blanks), or a combined build plate with configurable gap and optional bumper/fin supports.

## Developer / Maintainer Notes

- **Thin UI boundary**: All domain state, undo/redo (`ProjectHistory`), persistence (`ProjectSession`), printability analysis (`src/analysis`), asset validation (`assetImporters.ts`), geometry worker orchestration (`WorkerGeometryClient`), and mesh serialization/build-plate layout (`src/export`) live in lower-level domain modules.
- **Line-count discipline**: UI components and hooks are decomposed into focused files (`<= 175` lines each) with `CollapsibleSection.tsx`, `BlankControls.tsx`, `PrintPrepControls.tsx`, `FieldControls.tsx`, `EdgeAndMasterControls.tsx`, `PointCutControls.tsx`, `pointCutControlsLogic.ts`, `PrintabilityPanel.tsx`, `FaceSvgControls.tsx`, `FontUploadControl.tsx`, `RasterImportDialog.tsx`, `assetImporters.ts`, `blankClearance.ts`, `faceSummary.ts`, `previewScheduler.ts`, `exportRunner.ts`, `useDieAnalysis.ts`, `useProjectController.ts`, and `useWorkspaceEffects.ts`.
- **Web platform conventions**: Uses native `<dialog>` via `showModal()`/`close()` with `returnValue` reset, `color-scheme: dark light` with `light-dark()` + `prefers-color-scheme` fallback, `accent-color` for native form inputs, and `<img>` data-URL previews (never `dangerouslySetInnerHTML`).
