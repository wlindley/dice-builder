# UI Module (`src/ui`)

## User / Consumer Overview

Provides the thin React 19 CAD-studio presentation layer for Dice Builder:
- **Toolbar (`Toolbar.tsx`)**: Project rename with unsaved indicator (`•`), templates (`7-Piece Set`, `Single d20`, `Single d6`), file open/save/save-as, Undo/Redo, and `Export 3D…`.
- **Dice & Face Navigator (`DiceNavigator.tsx`)**: Switch/add/remove dice in the active set and navigate face selections (`1..N`, `← Prev`, `Next →`, `Free Orbit`).
- **Cascading Inspector (`SetInspector.tsx`, `DieInspector.tsx`, `FaceInspector.tsx`)**: Edit Set defaults, Die geometry/style overrides (with inherited vs. overridden indicators and per-field `Reset`), and per-Face content/overrides.
- **3D Export Modal (`ExportDialog.tsx`)**: Native modal `<dialog>` exporting Binary STL or Wavefront OBJ for the active die or full set (`.zip`) in Canonical or Vertex-Down Print Pose after manifold verification.

## Developer / Maintainer Notes

- **Thin UI boundary**: All domain state, undo/redo (`ProjectHistory`), persistence (`ProjectSession`), geometry worker orchestration (`WorkerGeometryClient`), and mesh serialization (`src/export`) live in lower-level domain modules.
- **Line-count discipline**: UI components and hooks are decomposed into focused files (`<= 175` lines each) with reusable `FieldControls.tsx`, `faceSummary.ts`, `previewScheduler.ts`, `exportRunner.ts`, `useProjectController.ts`, and `useWorkspaceEffects.ts`.
- **Viewport boundary**: `App.tsx` integrates `./viewport` solely via the `DiceViewport` / `DiceViewportProps` contract.
- **Web platform conventions**: Uses native `<dialog>` via `showModal()`/`close()`, `color-scheme: dark light` with `light-dark()` + `prefers-color-scheme` fallback, and `accent-color` for native form inputs.
